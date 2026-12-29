import type { Validator } from '#shared/json_validator.ts'
import type { TenantedSelectBuilder } from '#shared/treebzns_db/make_tenanted_select_builder.ts'

export type McpToolContext = {
	select_builder: TenantedSelectBuilder
	max_execution_time_ms: bigint
}

export type McpTool<ToolArguments> = {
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
	parse: (tool_arguments: unknown) => ToolArguments
	run: (tool_arguments: ToolArguments, tool_context: McpToolContext) => Promise<unknown>
}

export const mcp_tool = <ToolArguments>(tool: McpTool<ToolArguments>) => tool

export const parse_with_validator = <ToolArguments>(validator: Validator<ToolArguments>) => (tool_arguments: unknown): ToolArguments => {
	if (!validator.is_valid(tool_arguments)) {
		throw new Error(validator.get_messages(tool_arguments, 'arguments').join(', '))
	}

	return tool_arguments
}

export const read_only_annotations: McpTool<unknown>['annotations'] = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
}
