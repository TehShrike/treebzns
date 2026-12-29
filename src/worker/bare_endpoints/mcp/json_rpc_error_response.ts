import { json_response } from '#lib/response_helpers.ts'
import { json_rpc_error } from '#lib/mcp/handle_mcp_message.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'

export default (code: number, message: string, status: number): Response => json_response({
	body: json_rpc_error(null, code, message),
	status,
	headers: oauth_cors_headers,
})
