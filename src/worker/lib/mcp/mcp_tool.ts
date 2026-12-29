import type { Validator } from '#shared/json_validator.ts'
import type { Context } from '#lib/context.ts'

export type McpTool = {
	name: string
	title: string
	description: string
	required_scope: string
	input_schema: Record<string, unknown>
	annotations: {
		readOnlyHint: boolean
		destructiveHint: boolean
		idempotentHint: boolean
		openWorldHint: boolean
	}
	run: (tool_arguments: unknown, context: Context) => Promise<unknown>
}

export const read_only_annotations: McpTool['annotations'] = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
}

type ServerFunctionTool<Arg, Result> = Omit<McpTool, 'run'> & {
	server_function: {
		validator: Validator<Arg>
		fn: (arg: Arg, context: Context) => Promise<Result>
	}
	to_arg: (tool_arguments: unknown) => unknown
	from_result: (result: Result, arg: Arg) => unknown
}

export const server_function_tool = <Arg, Result>({
	server_function,
	to_arg,
	from_result,
	...tool
}: ServerFunctionTool<Arg, Result>): McpTool => ({
	...tool,
	run: async (tool_arguments, context) => {
		const arg = to_arg(tool_arguments)
		if (!server_function.validator.is_valid(arg)) {
			throw new Error(server_function.validator.get_messages(arg, tool.name).join(', '))
		}
		return from_result(await server_function.fn(arg, context), arg)
	},
})
