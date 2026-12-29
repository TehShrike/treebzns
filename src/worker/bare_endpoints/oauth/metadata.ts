import { json_response } from '#lib/response_helpers.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'
import { SUPPORTED_SCOPES, mcp_resource_url, oauth_paths } from '#lib/mcp/oauth/oauth_config.ts'

export const protected_resource_metadata = (public_origin: string): Response => json_response({
	body: {
		resource: mcp_resource_url(public_origin),
		authorization_servers: [public_origin],
		scopes_supported: SUPPORTED_SCOPES,
		bearer_methods_supported: ['header'],
	},
	status: 200,
	headers: oauth_cors_headers,
})

export const authorization_server_metadata = (public_origin: string): Response => json_response({
	body: {
		issuer: public_origin,
		authorization_endpoint: `${public_origin}${oauth_paths.authorize}`,
		token_endpoint: `${public_origin}${oauth_paths.token}`,
		revocation_endpoint: `${public_origin}${oauth_paths.revoke}`,
		response_types_supported: ['code'],
		grant_types_supported: ['authorization_code', 'refresh_token'],
		token_endpoint_auth_methods_supported: ['none'],
		code_challenge_methods_supported: ['S256'],
		scopes_supported: SUPPORTED_SCOPES,
		client_id_metadata_document_supported: true,
		authorization_response_iss_parameter_supported: true,
	},
	status: 200,
	headers: oauth_cors_headers,
})
