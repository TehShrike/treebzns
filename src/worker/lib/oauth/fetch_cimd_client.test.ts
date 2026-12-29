import { test } from 'node:test'
import assert from 'node:assert/strict'
import { for_each, for_each_async } from '#shared/array.ts'
import fetch_cimd_client, { is_valid_oauth_client_id } from './fetch_cimd_client.ts'

const claude_client_id = 'https://claude.ai/oauth/claude-code-client-metadata'
const chatgpt_client_id = 'https://chatgpt.com/oauth/client.json'

const fetch_never_called: typeof fetch = async () => {
	throw new Error('fetch must not be called')
}

const fetch_returning = (body: string, init: ResponseInit = {}): typeof fetch => async () => new Response(body, init)

const fetch_document = (document: unknown): typeof fetch => fetch_returning(JSON.stringify(document))

test('is_valid_oauth_client_id accepts https metadata document URLs on the allowed hosts', () => {
	assert.equal(is_valid_oauth_client_id(claude_client_id), true)
	assert.equal(is_valid_oauth_client_id(chatgpt_client_id), true)
})

test('is_valid_oauth_client_id rejects every other URL shape', () => {
	for_each([
		'not a url',
		'http://claude.ai/oauth/client',
		'https://evil.example/oauth/client',
		'https://claude.ai.evil.example/oauth/client',
		'https://sub.claude.ai/oauth/client',
		'https://claude.ai/',
		'https://claude.ai',
		'https://claude.ai:8443/oauth/client',
		'https://user:pass@claude.ai/oauth/client',
		'https://claude.ai@evil.example/oauth/client',
		'https://claude.ai/oauth/client#fragment',
		'https://claude.ai/oauth/../client',
		'https://claude.ai/oauth/./client',
		'https://claude.ai/oauth/%2e%2e/client',
		`https://claude.ai/${'a'.repeat(500)}`,
	], client_id => {
		assert.equal(is_valid_oauth_client_id(client_id), false, client_id)
	})
})

test('fetch_cimd_client does not fetch a client_id that is not valid', async () => {
	const result = await fetch_cimd_client('https://evil.example/oauth/client', fetch_never_called)
	assert.equal(result.ok, false)
})

test('fetch_cimd_client requests the document without following redirects', async () => {
	const requests: { url: unknown, init: RequestInit | undefined }[] = []
	const fetch_recording: typeof fetch = async (url, init) => {
		requests.push({ url, init })
		return new Response(JSON.stringify({ client_id: claude_client_id, redirect_uris: ['http://localhost/callback'] }))
	}

	await fetch_cimd_client(claude_client_id, fetch_recording)

	assert.equal(requests.length, 1)
	assert.equal(requests[0]!.url, claude_client_id)
	assert.equal(requests[0]!.init?.redirect, 'manual')
	assert.ok(requests[0]!.init?.signal instanceof AbortSignal)
})

test('fetch_cimd_client returns the client and ignores unknown fields and grant types', async () => {
	const result = await fetch_cimd_client(claude_client_id, fetch_document({
		client_id: claude_client_id,
		client_name: 'Claude Code',
		redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
		grant_types: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:device_code'],
		token_endpoint_auth_method: 'none',
		some_future_field: { nested: true },
	}))

	assert.deepEqual(result, {
		ok: true,
		client: {
			oauth_client_id: claude_client_id,
			oauth_client_name: 'Claude Code',
			redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
		},
	})
})

test('fetch_cimd_client accepts a client that lists "none" among several token endpoint auth methods', async () => {
	const result = await fetch_cimd_client(chatgpt_client_id, fetch_document({
		client_id: chatgpt_client_id,
		client_name: 'ChatGPT',
		redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
		token_endpoint_auth_method: 'private_key_jwt',
		token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'],
	}))

	assert.equal(result.ok, true)
})

test('fetch_cimd_client rejects a confidential client', async () => {
	const result = await fetch_cimd_client(chatgpt_client_id, fetch_document({
		client_id: chatgpt_client_id,
		redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
		token_endpoint_auth_method: 'private_key_jwt',
	}))

	assert.equal(result.ok, false)
})

test('fetch_cimd_client names the client after its host when the document has no client_name', async () => {
	const result = await fetch_cimd_client(claude_client_id, fetch_document({
		client_id: claude_client_id,
		redirect_uris: ['http://localhost/callback'],
	}))

	assert.ok(result.ok)
	assert.equal(result.client.oauth_client_name, 'claude.ai')
})

test('fetch_cimd_client cuts a long client_name to the column length', async () => {
	const result = await fetch_cimd_client(claude_client_id, fetch_document({
		client_id: claude_client_id,
		client_name: 'n'.repeat(300),
		redirect_uris: ['http://localhost/callback'],
	}))

	assert.ok(result.ok)
	assert.equal(result.client.oauth_client_name.length, 200)
})

test('fetch_cimd_client rejects a document whose client_id differs from the requested one', async () => {
	const result = await fetch_cimd_client(claude_client_id, fetch_document({
		client_id: 'https://claude.ai/oauth/another-client',
		redirect_uris: ['http://localhost/callback'],
	}))

	assert.equal(result.ok, false)
})

test('fetch_cimd_client rejects missing, empty, and non-string redirect_uris', async () => {
	await for_each_async([undefined, [], 'http://localhost/callback', [1, 2]], async redirect_uris => {
		const result = await fetch_cimd_client(claude_client_id, fetch_document({ client_id: claude_client_id, redirect_uris }))
		assert.equal(result.ok, false)
	})
})

test('fetch_cimd_client rejects redirects, error statuses, bad JSON, and thrown fetch errors', async () => {
	const redirect = await fetch_cimd_client(claude_client_id, fetch_returning('', { status: 302, headers: { Location: 'https://evil.example/' } }))
	assert.equal(redirect.ok, false)

	const not_found = await fetch_cimd_client(claude_client_id, fetch_returning('{}', { status: 404 }))
	assert.equal(not_found.ok, false)

	const bad_json = await fetch_cimd_client(claude_client_id, fetch_returning('<html>'))
	assert.equal(bad_json.ok, false)

	const json_array = await fetch_cimd_client(claude_client_id, fetch_returning('[]'))
	assert.equal(json_array.ok, false)

	const thrown = await fetch_cimd_client(claude_client_id, async () => {
		throw new Error('network down')
	})
	assert.equal(thrown.ok, false)
})

test('fetch_cimd_client rejects a document over 64 KB', async () => {
	const result = await fetch_cimd_client(claude_client_id, fetch_document({
		client_id: claude_client_id,
		redirect_uris: ['http://localhost/callback'],
		padding: 'x'.repeat(64 * 1024),
	}))

	assert.equal(result.ok, false)
})
