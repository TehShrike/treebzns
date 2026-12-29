import { json_response } from '#lib/response_helpers.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'

export const no_store_headers = {
	'Cache-Control': 'no-store',
	Pragma: 'no-cache',
} as const

type Argument = {
	error: 'invalid_request' | 'invalid_grant' | 'unsupported_grant_type' | 'server_error'
	error_description: string
	status?: number
}

export default ({ error, error_description, status = 400 }: Argument): Response => json_response({
	body: { error, error_description },
	status,
	headers: { ...oauth_cors_headers, ...no_store_headers },
})
