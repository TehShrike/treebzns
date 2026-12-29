import json_schema_to_validator, { type FromJsonSchema, type JsonSchema } from '#shared/json_schema_to_validator.ts'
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
	input_schema: JsonSchema
	annotations: {
		readOnlyHint: boolean
		destructiveHint: boolean
		idempotentHint: boolean
		openWorldHint: boolean
	}
	parse: (tool_arguments: unknown) => ToolArguments
	run: (tool_arguments: ToolArguments, tool_context: McpToolContext) => Promise<unknown>
}

export const parse_with_validator = <ToolArguments>(validator: Validator<ToolArguments>) => (tool_arguments: unknown): ToolArguments => {
	if (!validator.is_valid(tool_arguments)) {
		throw new Error(validator.get_messages(tool_arguments, 'arguments').join(', '))
	}

	return tool_arguments
}

export const mcp_tool = <const Schema extends JsonSchema, ToolArguments>(
	{ parse, ...tool }: Omit<McpTool<ToolArguments>, 'input_schema' | 'parse'> & {
		input_schema: Schema
		parse: (tool_arguments: FromJsonSchema<Schema>) => ToolArguments
	},
): McpTool<ToolArguments> => {
	const parse_input_schema = parse_with_validator(json_schema_to_validator(tool.input_schema))

	return { ...tool, parse: tool_arguments => parse(parse_input_schema(tool_arguments)) }
}

export const read_only_annotations: McpTool<unknown>['annotations'] = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
}
