import { test } from 'node:test'
import assert from 'node:assert/strict'
import { is_allowed_redirect_uri, redirect_uri_matches } from './redirect_uri.ts'

test('is_allowed_redirect_uri accepts https on the allowed hosts', () => {
	assert.equal(is_allowed_redirect_uri('https://claude.ai/api/mcp/auth_callback'), true)
	assert.equal(is_allowed_redirect_uri('https://claude.com/api/mcp/auth_callback'), true)
	assert.equal(is_allowed_redirect_uri('https://chatgpt.com/connector_platform_oauth_redirect'), true)
})

test('is_allowed_redirect_uri accepts http loopback on any port', () => {
	assert.equal(is_allowed_redirect_uri('http://localhost/callback'), true)
	assert.equal(is_allowed_redirect_uri('http://localhost:53122/callback'), true)
	assert.equal(is_allowed_redirect_uri('http://127.0.0.1:8080/callback'), true)
	assert.equal(is_allowed_redirect_uri('http://[::1]:8080/callback'), true)
})

test('is_allowed_redirect_uri rejects other hosts, schemes, fragments, and credentials', () => {
	assert.equal(is_allowed_redirect_uri('https://evil.example/callback'), false)
	assert.equal(is_allowed_redirect_uri('https://claude.ai.evil.example/callback'), false)
	assert.equal(is_allowed_redirect_uri('https://sub.claude.ai/callback'), false)
	assert.equal(is_allowed_redirect_uri('https://claude.ai:8443/callback'), false)
	assert.equal(is_allowed_redirect_uri('http://claude.ai/callback'), false)
	assert.equal(is_allowed_redirect_uri('https://localhost/callback'), false)
	assert.equal(is_allowed_redirect_uri('http://localhost.evil.example/callback'), false)
	assert.equal(is_allowed_redirect_uri('myapp://callback'), false)
	assert.equal(is_allowed_redirect_uri('javascript:alert(1)'), false)
	assert.equal(is_allowed_redirect_uri('https://claude.ai/callback#fragment'), false)
	assert.equal(is_allowed_redirect_uri('https://claude.ai/callback#'), false)
	assert.equal(is_allowed_redirect_uri('https://user:pass@claude.ai/callback'), false)
	assert.equal(is_allowed_redirect_uri('https://claude.ai@evil.example/callback'), false)
	assert.equal(is_allowed_redirect_uri('not a url'), false)
})

test('redirect_uri_matches requires an exact match for https', () => {
	const registered_uris = ['https://claude.ai/api/mcp/auth_callback']
	assert.equal(redirect_uri_matches(registered_uris, 'https://claude.ai/api/mcp/auth_callback'), true)
	assert.equal(redirect_uri_matches(registered_uris, 'https://claude.ai/api/mcp/auth_callback/'), false)
	assert.equal(redirect_uri_matches(registered_uris, 'https://claude.ai/api/mcp/auth_callback?extra=1'), false)
	assert.equal(redirect_uri_matches(registered_uris, 'https://claude.ai/other'), false)
	assert.equal(redirect_uri_matches(registered_uris, 'https://claude.ai:444/api/mcp/auth_callback'), false)
})

test('redirect_uri_matches lets a loopback redirect use any port', () => {
	const registered_uris = ['http://localhost/callback', 'http://127.0.0.1/callback']
	assert.equal(redirect_uri_matches(registered_uris, 'http://localhost:53122/callback'), true)
	assert.equal(redirect_uri_matches(registered_uris, 'http://127.0.0.1:9/callback'), true)
	assert.equal(redirect_uri_matches(registered_uris, 'http://localhost/callback'), true)
})

test('redirect_uri_matches still compares the loopback scheme, host, and path', () => {
	const registered_uris = ['http://localhost/callback']
	assert.equal(redirect_uri_matches(registered_uris, 'http://localhost:53122/other'), false)
	assert.equal(redirect_uri_matches(registered_uris, 'http://127.0.0.1:53122/callback'), false)
	assert.equal(redirect_uri_matches(registered_uris, 'https://localhost:53122/callback'), false)
	assert.equal(redirect_uri_matches(registered_uris, 'http://localhost:53122/callback?extra=1'), false)
	assert.equal(redirect_uri_matches(registered_uris, 'http://evil.example:53122/callback'), false)
})

test('redirect_uri_matches does not let a registered https uri match another port', () => {
	assert.equal(redirect_uri_matches(['https://localhost/callback'], 'http://localhost:53122/callback'), false)
})
