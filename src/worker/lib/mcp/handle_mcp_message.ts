import { find, map } from '#shared/array.ts'
import type { Context } from '#lib/context.ts'
import type { McpTool } from './mcp_tool.ts'

export const SUPPORTED_PROTOCOL_VERSIONS: readonly string[] = ['2025-11-25', '2025-06-18']
const LATEST_PROTOCOL_VERSION = '2025-11-25'

export const json_rpc_error_codes = {
	parse_error: -32700,
	invalid_request: -32600,
	method_not_found: -32601,
	invalid_params: -32602,
	internal_error: -32603,
} as const

type JsonRpcId = string | number

export type JsonRpcResponse = {
	jsonrpc: '2.0'
	id: JsonRpcId
	result: unknown
} | {
	jsonrpc: '2.0'
	id: JsonRpcId | null
	error: { code: number, message: string }
}

export type McpMessageResult = {
	type: 'response'
	response: JsonRpcResponse
} | {
	type: 'accepted'
} | {
	type: 'insufficient_scope'
	required_scope: string
}

export const json_rpc_error = (id: JsonRpcId | null, code: number, message: string): JsonRpcResponse =>
	({ jsonrpc: '2.0', id, error: { code, message } })

const error_result = (id: JsonRpcId | null, code: number, message: string): McpMessageResult =>
	({ type: 'response', response: json_rpc_error(id, code, message) })

const success_result = (id: JsonRpcId, result: unknown): McpMessageResult =>
	({ type: 'response', response: { jsonrpc: '2.0', id, result } })

const instructions = [
	'Call get_schema first to learn the tables and columns.',
	'Every query reads only the rows of your company. The server adds the company_id filter, so leave it out.',
	'DATETIME values are UTC. Write them in the form YYYY-MM-DD HH:MM:SS.',
	'A function expression in select requires both "alias" and "table_identifier".',
	'The "type" names use spaces, such as "user provided value" and "column reference".',
].join(' ')

type JsonObject = Record<string, unknown>

const is_json_object = (value: unknown): value is JsonObject =>
	typeof value === 'object' && value !== null && !Array.isArray(value)

const text_content = (text: string) => [{ type: 'text', text }]

const error_message = (error: unknown): string => error instanceof Error ? error.message : String(error)

type Argument = {
	message: unknown
	tools: readonly McpTool[]
	scope: string
	context: Context
}

const call_tool = async (id: JsonRpcId, params: unknown, { tools, scope, context }: Omit<Argument, 'message'>): Promise<McpMessageResult> => {
	if (!is_json_object(params) || typeof params.name !== 'string') {
		return error_result(id, json_rpc_error_codes.invalid_params, 'params.name must be a string')
	}

	const tool = find(tools, ({ name }) => name === params.name)
	if (tool === undefined) {
		return error_result(id, json_rpc_error_codes.invalid_params, `Unknown tool: ${params.name}`)
	}

	if (!scope.split(' ').includes(tool.required_scope)) {
		return { type: 'insufficient_scope', required_scope: tool.required_scope }
	}

	try {
		const result = await tool.run(params.arguments ?? {}, context)
		return success_result(id, { content: text_content(JSON.stringify(result)) })
	} catch (error) {
		return success_result(id, { content: text_content(error_message(error)), isError: true })
	}
}

export default async ({ message, ...tool_arg }: Argument): Promise<McpMessageResult> => {
	if (Array.isArray(message)) {
		return error_result(null, json_rpc_error_codes.invalid_request, 'Batch requests are not supported')
	}
	if (!is_json_object(message) || message.jsonrpc !== '2.0') {
		return error_result(null, json_rpc_error_codes.invalid_request, 'The message must be a JSON-RPC 2.0 object')
	}

	const { id, method, params } = message

	if (typeof method !== 'string') {
		return 'result' in message || 'error' in message
			? { type: 'accepted' }
			: error_result(null, json_rpc_error_codes.invalid_request, 'method must be a string')
	}
	if (id === undefined) return { type: 'accepted' }
	if (typeof id !== 'string' && typeof id !== 'number') {
		return error_result(null, json_rpc_error_codes.invalid_request, 'id must be a string or a number')
	}

	if (method === 'initialize') {
		const requested_version = is_json_object(params) ? params.protocolVersion : undefined
		return success_result(id, {
			protocolVersion: typeof requested_version === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requested_version)
				? requested_version
				: LATEST_PROTOCOL_VERSION,
			capabilities: { tools: {} },
			serverInfo: { name: 'turbocedar', version: '1.0.0' },
			instructions,
		})
	}

	if (method === 'ping') return success_result(id, {})

	if (method === 'tools/list') {
		return success_result(id, {
			tools: map(tool_arg.tools, ({ name, title, description, input_schema, annotations }) => ({
				name,
				title,
				description,
				inputSchema: input_schema,
				annotations,
			})),
		})
	}

	if (method === 'tools/call') return call_tool(id, params, tool_arg)

	return error_result(id, json_rpc_error_codes.method_not_found, `Unknown method: ${method}`)
}
