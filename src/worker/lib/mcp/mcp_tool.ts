import type { TenantedSelectBuilder } from '#shared/treebzns_db/make_tenanted_select_builder.ts'

export type McpToolContext = {
	select_builder: TenantedSelectBuilder
	max_execution_time_ms: bigint
}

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
	run: (tool_arguments: unknown, tool_context: McpToolContext) => Promise<unknown>
}

export const read_only_annotations: McpTool['annotations'] = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
}
