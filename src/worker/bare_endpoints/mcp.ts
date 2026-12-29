import { json_response, response } from '#lib/response_helpers.ts'
import type { WithMysql } from '#lib/with_mysql.ts'
import make_tenanted_select_builder from '#shared/treebzns_db/make_tenanted_select_builder.ts'
import handle_mcp_message, { SUPPORTED_PROTOCOL_VERSIONS, json_rpc_error_codes } from '#lib/mcp/handle_mcp_message.ts'
import mcp_tools from '../mcp_tools.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'
import { DEFAULT_SCOPE, mcp_resource_url } from '#lib/mcp/oauth/oauth_config.ts'
import validate_access_token, { parse_bearer_token } from '#lib/oauth/validate_access_token.ts'
import challenge_response from './mcp/challenge_response.ts'
import json_rpc_error_response from './mcp/json_rpc_error_response.ts'

const MAX_EXECUTION_TIME_MS = 5000n

const server_info = { name: 'turbocedar', version: '1.0.0' }

const instructions = [
	'Call get_schema first to learn the tables and columns.',
	'Every query reads only the rows of your company. The server adds the company_id filter, so leave it out.',
	'DATETIME values are UTC. Write them in the form YYYY-MM-DD HH:MM:SS.',
	'A function expression in select requires both "alias" and "table_identifier".',
	'The "type" names use spaces, such as "user provided value" and "column reference".',
].join(' ')

type Argument = {
	request: Request
	public_origin: string
	with_mysql: WithMysql
}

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
			tool_context: {
				select_builder: make_tenanted_select_builder({
					company_id: valid_access_token.session.company.company_id,
					mysql
				}),
				max_execution_time_ms: MAX_EXECUTION_TIME_MS,
			},
			server_info,
			instructions,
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
