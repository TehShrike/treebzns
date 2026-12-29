import { json_response, response } from '#lib/response_helpers.ts'
import type { WithMysql } from '#lib/with_mysql.ts'
import make_context from '#lib/make_context.ts'
import handle_mcp_message, { SUPPORTED_PROTOCOL_VERSIONS, json_rpc_error, json_rpc_error_codes } from '#lib/mcp/handle_mcp_message.ts'
import mcp_tools from '#lib/mcp/mcp_tools.ts'
import oauth_cors_headers from '#lib/oauth/oauth_cors_headers.ts'
import { DEFAULT_SCOPE, mcp_resource_url, oauth_paths } from '#lib/oauth/oauth_config.ts'
import validate_access_token, { parse_bearer_token } from '#lib/oauth/validate_access_token.ts'

const MAX_EXECUTION_TIME_MS = 5000n

type Argument = {
	request: Request
	public_origin: string
	with_mysql: WithMysql
}

const json_rpc_error_response = (code: number, message: string, status: number): Response => json_response({
	body: json_rpc_error(null, code, message),
	status,
	headers: oauth_cors_headers,
})

type Challenge = {
	public_origin: string
	status: 401 | 403
	error: 'invalid_token' | 'insufficient_scope' | null
	scope: string
}

const challenge_response = ({ public_origin, status, error, scope }: Challenge): Response => response({
	status,
	headers: {
		...oauth_cors_headers,
		'WWW-Authenticate': `Bearer ${error === null ? '' : `error="${error}", `}resource_metadata="${public_origin}${oauth_paths.mcp_protected_resource_metadata}", scope="${scope}"`,
	},
})

const post = async ({ request, public_origin, with_mysql }: Argument): Promise<Response> => {
	const protocol_version = request.headers.get('MCP-Protocol-Version')
	if (protocol_version !== null && !SUPPORTED_PROTOCOL_VERSIONS.includes(protocol_version)) {
		return json_rpc_error_response(json_rpc_error_codes.invalid_request, `Unsupported MCP-Protocol-Version: ${protocol_version}`, 400)
	}

	const access_token = parse_bearer_token(request)
	if (access_token === null) {
		return challenge_response({ public_origin, status: 401, error: null, scope: DEFAULT_SCOPE })
	}

	return with_mysql(async mysql => {
		const valid_access_token = await validate_access_token({ access_token, resource: mcp_resource_url(public_origin) }, mysql)
		if (valid_access_token === null) {
			return challenge_response({ public_origin, status: 401, error: 'invalid_token', scope: DEFAULT_SCOPE })
		}

		let message: unknown
		try {
			message = await request.json()
		} catch {
			return json_rpc_error_response(json_rpc_error_codes.parse_error, 'The request body must be JSON', 400)
		}

		const result = await handle_mcp_message({
			message,
			tools: mcp_tools,
			scope: valid_access_token.scope,
			context: make_context({ session: valid_access_token.session, mysql, max_execution_time_ms: MAX_EXECUTION_TIME_MS }),
		})

		if (result.type === 'accepted') {
			return response({ status: 202, headers: oauth_cors_headers })
		}
		if (result.type === 'insufficient_scope') {
			return challenge_response({ public_origin, status: 403, error: 'insufficient_scope', scope: result.required_scope })
		}
		return json_response({ body: result.response, status: 200, headers: oauth_cors_headers })
	})
}

export default async (arg: Argument): Promise<Response> => {
	if (arg.request.method === 'OPTIONS') {
		return response({ status: 204, headers: oauth_cors_headers })
	}
	if (arg.request.method !== 'POST') {
		return response({ status: 405, headers: { ...oauth_cors_headers, Allow: 'POST, OPTIONS' } })
	}

	try {
		return await post(arg)
	} catch (error) {
		console.error(error)
		return json_rpc_error_response(json_rpc_error_codes.internal_error, 'Internal server error', 500)
	}
}
