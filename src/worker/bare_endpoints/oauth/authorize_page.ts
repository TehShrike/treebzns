import { map } from '#shared/array.ts'
import object_to_entries from '#shared/object_to_entries.ts'
import type { Session } from '#lib/make_context.ts'
import type { AuthorizationRequest } from '#lib/mcp/oauth/parse_authorization_request.ts'
import { oauth_paths } from '#lib/mcp/oauth/oauth_config.ts'

const html_entities: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
}

const escape_html = (text: string): string => text.replace(/[&<>"']/g, character => html_entities[character] ?? character)

const scope_descriptions: Record<string, string> = {
	'query:read': 'Read company data via query',
}

const style = `
	:root { color-scheme: light dark; font-family: system-ui, sans-serif; line-height: 1.5; }
	body { margin: 0; padding: 2rem 1rem; display: flex; justify-content: center; }
	main { width: 100%; max-width: 26rem; display: flex; flex-direction: column; gap: 1rem; }
	h1 { margin: 0; font-size: 1.5rem; }
	p, ul { margin: 0; }
	form { display: flex; flex-direction: column; gap: 1rem; }
	label { display: flex; flex-direction: column; gap: 0.25rem; }
	input { font: inherit; padding: 0.5rem; }
	button { font: inherit; padding: 0.5rem 1.25rem; cursor: pointer; }
	[data-role="redirect-host"] { font-size: 1.25rem; font-weight: bold; overflow-wrap: anywhere; }
	[data-role="error"] { color: #c62828; }
	[data-role="actions"] { display: flex; flex-direction: row-reverse; justify-content: flex-start; gap: 0.75rem; }
`

const page = (title: string, body: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape_html(title)}</title>
<style>${style}</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`

const hidden_input = (name: string, value: string): string =>
	`<input type="hidden" name="${escape_html(name)}" value="${escape_html(value)}">`

const credential_inputs = `<label>Email or login name
<input type="text" name="email_or_login_name" autocomplete="username" autocapitalize="none" required>
</label>
<label>Password
<input type="password" name="password" autocomplete="current-password" required>
</label>`

const signed_in_text = ({ employee, company }: Session): string =>
	`<p>Signed in as <strong>${escape_html(employee.name)}</strong> at <strong>${escape_html(company.name)}</strong>.</p>`

type AuthorizePage = {
	oauth_client_name: string
	authorization_request: AuthorizationRequest
	session: Session | null
	error_message: string | null
}

export const authorize_page = ({ oauth_client_name, authorization_request, session, error_message }: AuthorizePage): string => {
	const { state } = authorization_request
	const hidden_fields: Record<string, string> = {
		response_type: 'code',
		code_challenge_method: 'S256',
		client_id: authorization_request.oauth_client_id,
		redirect_uri: authorization_request.redirect_uri,
		code_challenge: authorization_request.code_challenge,
		scope: authorization_request.scope,
		resource: authorization_request.resource,
		...(state === null ? {} : { state }),
		signed_in_employee_id: session === null ? '' : session.employee.employee_id.toString(),
	}
	const scopes = authorization_request.scope.split(' ')

	return page(`Connect ${oauth_client_name}`, `<h1>Connect ${escape_html(oauth_client_name)}?</h1>
<p>${escape_html(oauth_client_name)} asks for access to your account. If you approve, this page sends you to:</p>
<p data-role="redirect-host">${escape_html(new URL(authorization_request.redirect_uri).host)}</p>
<p>${escape_html(oauth_client_name)} will be able to:</p>
<ul>
${map(scopes, scope => `<li>${escape_html(scope_descriptions[scope] ?? scope)}</li>`).join('\n')}
</ul>
<form method="post" action="${oauth_paths.authorize}">
${map(object_to_entries(hidden_fields), ([name, value]) => hidden_input(name, value)).join('\n')}
${session === null ? credential_inputs : signed_in_text(session)}
${error_message === null ? '' : `<p data-role="error">${escape_html(error_message)}</p>`}
<div data-role="actions">
<button type="submit" name="decision" value="approve">Approve</button>
<button type="submit" name="decision" value="deny" formnovalidate>Deny</button>
</div>
</form>`)
}

export const authorize_error_page = (message: string): string => page('Connection request not valid', `<h1>This connection request is not valid</h1>
<p data-role="error">${escape_html(message)}</p>`)
