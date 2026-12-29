# Cloudflare bot rules

As of 2026-12-29, every bot and WAF feature is off for turbocedar.com.

Claude and ChatGPT call the paths below from their own servers, not from a browser.
Those servers cannot solve a challenge.
A block or a challenge on any of these paths breaks the chatbot connector.

## Paths to exempt

| Path | Methods |
| --- | --- |
| `/mcp` | POST, OPTIONS |
| `/oauth/token` | POST, OPTIONS |
| `/oauth/revoke` | POST, OPTIONS |
| `/.well-known/oauth-authorization-server` | GET, OPTIONS |
| `/.well-known/oauth-protected-resource` | GET, OPTIONS |
| `/.well-known/oauth-protected-resource/mcp` | GET, OPTIONS |

`/oauth/authorize` needs no exemption.
The user's browser loads that page, and a browser can pass a challenge.

The paths come from `src/shared/mcp_path.ts` and `src/worker/bare_endpoints/oauth/oauth_paths.ts`.
Update this file when those change.

Rule expression that matches every path in the table:

```
http.request.uri.path in {"/mcp" "/oauth/token" "/oauth/revoke" "/.well-known/oauth-authorization-server" "/.well-known/oauth-protected-resource" "/.well-known/oauth-protected-resource/mcp"}
```

## How to exempt the paths from each feature

All of these are in the Cloudflare dashboard under the turbocedar.com domain.

- **Bot Fight Mode (Free plan).** No exemption is possible. A Skip rule has no effect on it. Keep it off, or use Super Bot Fight Mode on a paid plan.
- **Super Bot Fight Mode (Pro plan and up).** Create a custom rule with the expression above and the Skip action. Choose "All Super Bot Fight Mode rules".
- **Custom rules, rate limiting rules, and managed rules.** Use the same Skip rule. Choose "All remaining custom rules", "All rate limiting rules", and "All managed rules". Put the Skip rule first in the list.
- **Browser Integrity Check, Security Level, and User Agent Blocking.** These run outside the rules engine, so a phase skip does not cover them. Choose each one under "Skip products" in the same Skip rule.
- **AI Crawler and Agent access policies (the old "Block AI Bots").** The setting covers the whole domain, and the docs show no path exemption. Leave the "Agent" behavior on Allow. That behavior covers chat clients that act for a person. The docs do not name Claude or ChatGPT, so test both after any change.
- **AI Labyrinth.** No exemption is needed. It adds hidden links to HTML pages and does not block or challenge requests.

## Where to look

- **Security → Settings**, filter by "Bot traffic": Bot Fight Mode, Super Bot Fight Mode, AI Crawler and Agent access policies, AI Labyrinth.
- **Security → Security rules** (older dashboards: **Security → WAF**): custom rules, rate limiting rules, managed rules.
- **Security → Analytics → Events** (older dashboards: **Security → Events**): every request that Cloudflare blocked or challenged.

## How to check after a change

1. Connect once from Claude and once from ChatGPT.
2. Open the Events tab and filter by each path in the table.
3. No events means that Cloudflare let the requests through. An event names the service and the rule that stopped the request.

## Sources

- https://developers.cloudflare.com/bots/get-started/bot-fight-mode/
- https://developers.cloudflare.com/bots/get-started/super-bot-fight-mode/
- https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/
- https://developers.cloudflare.com/bots/additional-configurations/ai-labyrinth/
- https://developers.cloudflare.com/waf/custom-rules/skip/options/
