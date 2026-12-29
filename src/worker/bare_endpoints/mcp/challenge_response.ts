import { response } from '#lib/response_helpers.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'

type Challenge = {
	resource_metadata_url: string
	status: 401 | 403
	error: 'invalid_token' | 'insufficient_scope' | null
	scope: string
}

export default ({ resource_metadata_url, status, error, scope }: Challenge): Response => response({
	status,
	headers: {
		...oauth_cors_headers,
		'WWW-Authenticate': `Bearer ${error === null ? '' : `error="${error}", `}resource_metadata="${resource_metadata_url}", scope="${scope}"`,
	},
})
