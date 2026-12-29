import { test } from 'node:test'
import assert from 'node:assert/strict'
import parse_authorization_request from './parse_authorization_request.ts'

const resource = 'https://turbocedar.example/mcp'
const scope = 'query:read'
const client_id = 'https://claude.ai/oauth/claude-code-client-metadata'
const code_challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'

const fetch_client: typeof fetch = async () => new Response(JSON.stringify({
	client_id,
	client_name: 'Claude Code',
	redirect_uris: ['http://localhost/callback', 'https://claude.ai/api/mcp/auth_callback', 'https://evil.example/callback'],
}))

const fetch_never_called: typeof fetch = async () => {
	throw new Error('fetch must not be called')
}

const valid_params = {
	response_type: 'code',
	client_id,
	redirect_uri: 'http://localhost:53122/callback',
	code_challenge,
	code_challenge_method: 'S256',
}

const parse = (params: Record<string, string>, fetch: typeof globalThis.fetch = fetch_client) =>
	parse_authorization_request(new URLSearchParams(params), { resource, scope, fetch })

test('parse_authorization_request returns the request with the given scope and resource', async () => {
	const result = await parse({ ...valid_params, state: 'abc' })

	assert.ok(result.ok)
	assert.deepEqual(result.authorization_request, {
		oauth_client_id: client_id,
		redirect_uri: 'http://localhost:53122/callback',
		code_challenge,
		scope: 'query:read',
		resource: 'https://turbocedar.example/mcp',
		state: 'abc',
	})
	assert.equal(result.client.oauth_client_name, 'Claude Code')
})

test('parse_authorization_request grants the given scope whatever scopes the client asks for', async () => {
	const result = await parse({ ...valid_params, scope: 'openid offline_access admin' })

	assert.ok(result.ok)
	assert.equal(result.authorization_request.scope, 'query:read')
	assert.equal(result.authorization_request.state, null)
})

test('parse_authorization_request accepts the given resource and rejects any other', async () => {
	assert.equal((await parse({ ...valid_params, resource: 'https://turbocedar.example/mcp' })).ok, true)
	assert.equal((await parse({ ...valid_params, resource: 'https://turbocedar.example/mcp/' })).ok, true)
	assert.equal((await parse({ ...valid_params, resource: 'https://turbocedar.example/other' }, fetch_never_called)).ok, false)
	assert.equal((await parse({ ...valid_params, resource: 'https://evil.example/mcp' }, fetch_never_called)).ok, false)
})

test('parse_authorization_request rejects a request without S256 PKCE before it fetches the client', async () => {
	const { code_challenge: _, ...without_challenge } = valid_params
	assert.equal((await parse(without_challenge, fetch_never_called)).ok, false)
	assert.equal((await parse({ ...valid_params, code_challenge: 'short' }, fetch_never_called)).ok, false)
	assert.equal((await parse({ ...valid_params, code_challenge_method: 'plain' }, fetch_never_called)).ok, false)
	assert.equal((await parse({ ...valid_params, response_type: 'token' }, fetch_never_called)).ok, false)
})

test('parse_authorization_request rejects a redirect_uri the client did not register', async () => {
	assert.equal((await parse({ ...valid_params, redirect_uri: 'http://localhost:53122/other' })).ok, false)
	assert.equal((await parse({ ...valid_params, redirect_uri: 'https://claude.com/api/mcp/auth_callback' })).ok, false)
})

test('parse_authorization_request rejects a registered redirect_uri on a host that is not allowed', async () => {
	assert.equal((await parse({ ...valid_params, redirect_uri: 'https://evil.example/callback' })).ok, false)
})

test('parse_authorization_request passes on the client metadata failure', async () => {
	const result = await parse({ ...valid_params, client_id: 'https://evil.example/client' }, fetch_never_called)
	assert.equal(result.ok, false)
})
