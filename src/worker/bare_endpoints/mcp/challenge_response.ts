import { response } from '#lib/response_helpers.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'
import { oauth_paths } from '#lib/mcp/oauth/oauth_config.ts'

type Challenge = {
	public_origin: string
	status: 401 | 403
	error: 'invalid_token' | 'insufficient_scope' | null
	scope: string
}

export default ({ public_origin, status, error, scope }: Challenge): Response => response({
	status,
	headers: {
		...oauth_cors_headers,
		'WWW-Authenticate': `Bearer ${error === null ? '' : `error="${error}", `}resource_metadata="${public_origin}${oauth_paths.mcp_protected_resource_metadata}", scope="${scope}"`,
	},
})
