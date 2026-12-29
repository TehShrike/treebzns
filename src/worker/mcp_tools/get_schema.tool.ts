import { filter, map } from '#shared/array.ts'
import from_entries from '#shared/from_entries.ts'
import jv from '#shared/json_validator.ts'
import object_keys from '#shared/object_keys.ts'
import safe_select_query_builder from '#shared/treebzns_db/safe_select_query_builder.ts'
import { blacklisted_tables, non_tenanted_table_names } from '#shared/treebzns_db/tenanted_query_builder.ts'
import { read_only_annotations, type McpTool } from '#lib/mcp/mcp_tool.ts'

const arguments_validator = jv.object({
	tables: jv.optional(jv.array(jv.is_string)),
})

const blacklisted_table_set = new Set<string>(blacklisted_tables)

export const get_schema = (tool_arguments: unknown) => {
	if (!arguments_validator.is_valid(tool_arguments)) {
		throw new Error(arguments_validator.get_messages(tool_arguments, 'arguments').join(', '))
	}

	const allowed_columns = safe_select_query_builder.get_allowed_columns()
	const readable_table_names = filter(object_keys(allowed_columns), table_name => !blacklisted_table_set.has(table_name))
	const requested_table_names = tool_arguments.tables ?? readable_table_names

	const unknown_table_names = filter(requested_table_names, table_name => !readable_table_names.includes(table_name))
	if (unknown_table_names.length > 0) {
		throw new Error(`Unknown tables: ${unknown_table_names.join(', ')}`)
	}

	return {
		tables: from_entries(map(requested_table_names, (table_name): [string, string[]] => [table_name, allowed_columns[table_name]!])),
		non_tenanted_tables: non_tenanted_table_names,
	}
}

const get_schema_tool: McpTool = {
	name: 'get_schema',
	title: 'Get database schema',
	description: 'Lists the tables and columns that the query tool can read. Pass "tables" to list only some tables. '
		+ 'Tables in "non_tenanted_tables" hold the same rows for every company. Every other table holds only the rows of your company.',
	required_scope: 'query:read',
	input_schema: {
		type: 'object',
		properties: {
			tables: {
				type: 'array',
				items: { type: 'string' },
				description: 'Table names to list. Leave out to list every table.',
			},
		},
		additionalProperties: false,
	},
	annotations: read_only_annotations,
	run: async tool_arguments => get_schema(tool_arguments),
}

export default get_schema_tool
