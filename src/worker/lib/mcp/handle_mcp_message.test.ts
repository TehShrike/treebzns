import { test } from 'node:test'
import assert from 'node:assert/strict'
import handle_mcp_message from './handle_mcp_message.ts'
import { read_only_annotations, type McpTool, type McpToolContext } from './mcp_tool.ts'

const tool_context = { max_execution_time_ms: 5000n } as McpToolContext

const server_info = { name: 'test server', version: '1.2.3' }
const instructions = 'Call echo first.'

const echo_tool: McpTool<unknown> = {
	name: 'echo',
	title: 'Echo',
	description: 'Returns its arguments and the max execution time',
	required_scope: 'query:read',
	input_schema: { type: 'object' },
	annotations: read_only_annotations,
	parse: tool_arguments => tool_arguments,
	run: async (tool_arguments, { max_execution_time_ms }) => ({ tool_arguments, max_execution_time_ms: Number(max_execution_time_ms) }),
}

const failing_tool: McpTool<unknown> = {
	...echo_tool,
	name: 'fail',
	run: async () => {
		throw new Error('Unknown column "nope"')
	},
}

const admin_tool: McpTool<unknown> = { ...echo_tool, name: 'admin', required_scope: 'admin:write' }

const unparseable_tool: McpTool<unknown> = {
	...echo_tool,
	name: 'unparseable',
	parse: () => {
		throw new Error('"arguments.a" is not a string')
	},
}

const handle = (message: unknown, scope = 'query:read') =>
	handle_mcp_message({ message, tools: [echo_tool, failing_tool, admin_tool, unparseable_tool], scope, tool_context, server_info, instructions })

const request = (method: string, params?: unknown) => ({ jsonrpc: '2.0', id: 1, method, ...(params === undefined ? {} : { params }) })

const error_code = async (message: unknown): Promise<number | undefined> => {
	const result = await handle(message)
	assert.equal(result.type, 'response')
	return result.type === 'response' && 'error' in result.response ? result.response.error.code : undefined
}

test('initialize echoes a supported protocol version and describes the server', async () => {
	const result = await handle(request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }))

	assert.equal(result.type, 'response')
	assert.ok(result.type === 'response' && 'result' in result.response)
	const initialize_result = result.response.result as Record<string, unknown>
	assert.equal(result.response.id, 1)
	assert.equal(initialize_result.protocolVersion, '2025-06-18')
	assert.deepEqual(initialize_result.capabilities, { tools: {} })
	assert.deepEqual(initialize_result.serverInfo, server_info)
	assert.equal(initialize_result.instructions, instructions)
})

test('initialize answers an unsupported protocol version with the latest one', async () => {
	const result = await handle(request('initialize', { protocolVersion: '2024-11-05' }))

	assert.ok(result.type === 'response' && 'result' in result.response)
	assert.equal((result.response.result as Record<string, unknown>).protocolVersion, '2025-11-25')
})

test('a notification and a client response are accepted with no body', async () => {
	assert.deepEqual(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), { type: 'accepted' })
	assert.deepEqual(await handle({ jsonrpc: '2.0', id: 4, result: {} }), { type: 'accepted' })
})

test('ping returns an empty result', async () => {
	assert.deepEqual(await handle(request('ping')), { type: 'response', response: { jsonrpc: '2.0', id: 1, result: {} } })
})

test('tools/list returns each tool with its input schema and annotations', async () => {
	const result = await handle(request('tools/list'))

	assert.ok(result.type === 'response' && 'result' in result.response)
	const { tools } = result.response.result as { tools: Record<string, unknown>[] }
	assert.equal(tools.length, 4)
	assert.deepEqual(tools[0], {
		name: 'echo',
		title: 'Echo',
		description: 'Returns its arguments and the max execution time',
		inputSchema: { type: 'object' },
		annotations: read_only_annotations,
	})
})

test('tools/call runs the tool with the tool context and returns its result as JSON text', async () => {
	const result = await handle({ jsonrpc: '2.0', id: 'abc', method: 'tools/call', params: { name: 'echo', arguments: { a: 1 } } })

	assert.deepEqual(result, {
		type: 'response',
		response: {
			jsonrpc: '2.0',
			id: 'abc',
			result: { content: [{ type: 'text', text: '{"tool_arguments":{"a":1},"max_execution_time_ms":5000}' }] },
		},
	})
})

test('tools/call passes an empty object when the client sends no arguments', async () => {
	const result = await handle(request('tools/call', { name: 'echo' }))

	assert.ok(result.type === 'response' && 'result' in result.response)
	assert.deepEqual(result.response.result, { content: [{ type: 'text', text: '{"tool_arguments":{},"max_execution_time_ms":5000}' }] })
})

test('tools/call returns a tool error as an isError result with the message and no stack', async () => {
	const result = await handle(request('tools/call', { name: 'fail' }))

	assert.ok(result.type === 'response' && 'result' in result.response)
	assert.deepEqual(result.response.result, { content: [{ type: 'text', text: 'Unknown column "nope"' }], isError: true })
})

test('tools/call returns a parse error as an isError result and does not run the tool', async () => {
	const result = await handle(request('tools/call', { name: 'unparseable', arguments: { a: 1 } }))

	assert.ok(result.type === 'response' && 'result' in result.response)
	assert.deepEqual(result.response.result, { content: [{ type: 'text', text: '"arguments.a" is not a string' }], isError: true })
})

test('tools/call with an unknown tool or no tool name is an invalid params error', async () => {
	assert.equal(await error_code(request('tools/call', { name: 'nope' })), -32602)
	assert.equal(await error_code(request('tools/call', {})), -32602)
	assert.equal(await error_code(request('tools/call')), -32602)
})

test('tools/call signals insufficient scope when the token lacks the scope the tool requires', async () => {
	assert.deepEqual(await handle(request('tools/call', { name: 'admin' })), { type: 'insufficient_scope', required_scope: 'admin:write' })
	assert.deepEqual(await handle(request('tools/call', { name: 'echo' }), ''), { type: 'insufficient_scope', required_scope: 'query:read' })
	assert.equal((await handle(request('tools/call', { name: 'admin' }), 'query:read admin:write')).type, 'response')
})

test('a batch array is an invalid request', async () => {
	assert.equal(await error_code([request('ping'), request('ping')]), -32600)
})

test('a message that is not JSON-RPC 2.0 is an invalid request', async () => {
	assert.equal(await error_code('ping'), -32600)
	assert.equal(await error_code(null), -32600)
	assert.equal(await error_code({ id: 1, method: 'ping' }), -32600)
	assert.equal(await error_code({ jsonrpc: '2.0', id: 1 }), -32600)
	assert.equal(await error_code({ jsonrpc: '2.0', id: null, method: 'ping' }), -32600)
})

test('an unknown method is a method not found error', async () => {
	assert.equal(await error_code(request('resources/list')), -32601)
})
