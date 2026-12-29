import fetch_cimd_client, { type CimdClient } from '#lib/oauth/fetch_cimd_client.ts'
import { is_allowed_redirect_uri, redirect_uri_matches } from '#lib/oauth/redirect_uri.ts'
import resource_matches from '#lib/oauth/resource_matches.ts'
import { DEFAULT_SCOPE, mcp_resource_url } from './oauth_config.ts'

const MAX_REDIRECT_URI_LENGTH = 2000
const code_challenge_pattern = /^[A-Za-z0-9\-._~]{43,128}$/

export type AuthorizationRequest = Pick<DbOauthAuthorizationCode, 'oauth_client_id' | 'redirect_uri' | 'code_challenge' | 'scope' | 'resource'> & {
	state: string | null
}

export type AuthorizationRequestResult = {
	ok: true
	authorization_request: AuthorizationRequest
	client: CimdClient
} | {
	ok: false
	message: string
}

const failure = (message: string): AuthorizationRequestResult => ({ ok: false, message })

type Dependencies = {
	public_origin: string
	fetch: typeof globalThis.fetch
}

export default async (params: URLSearchParams, { public_origin, fetch }: Dependencies): Promise<AuthorizationRequestResult> => {
	const oauth_client_id = params.get('client_id')
	const redirect_uri = params.get('redirect_uri')
	const code_challenge = params.get('code_challenge')
	const requested_resource = params.get('resource')
	const resource = mcp_resource_url(public_origin)

	if (params.get('response_type') !== 'code') return failure('response_type must be "code"')
	if (oauth_client_id === null) return failure('client_id is required')
	if (redirect_uri === null) return failure('redirect_uri is required')
	if (redirect_uri.length > MAX_REDIRECT_URI_LENGTH) return failure('redirect_uri is too long')
	if (params.get('code_challenge_method') !== 'S256') return failure('code_challenge_method must be "S256"')
	if (code_challenge === null || !code_challenge_pattern.test(code_challenge)) {
		return failure('code_challenge must be 43 to 128 unreserved characters')
	}
	if (requested_resource !== null && !resource_matches(requested_resource, resource)) {
		return failure(`resource must be ${resource}`)
	}

	const client_result = await fetch_cimd_client(oauth_client_id, fetch)
	if (!client_result.ok) return client_result

	if (!is_allowed_redirect_uri(redirect_uri) || !redirect_uri_matches(client_result.client.redirect_uris, redirect_uri)) {
		return failure('redirect_uri is not registered for this client')
	}

	return {
		ok: true,
		authorization_request: {
			oauth_client_id,
			redirect_uri,
			code_challenge,
			scope: DEFAULT_SCOPE,
			resource,
			state: params.get('state'),
		},
		client: client_result.client,
	}
}
