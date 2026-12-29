import type { AcceptedByJsonSchema } from '#shared/json_schema_to_validator.ts'
import { non_transactional_safe_select_query_validator } from '#shared/sql_request/query_requires_transaction.ts'
import type { SafeSelectQuery, SelectGrouping, SingleValue } from '#shared/sql_request/safe_select_query_validator.ts'
import { mcp_tool, parse_with_validator, read_only_annotations } from '#lib/mcp/mcp_tool.ts'
import format_query_result from './query_helper/format_query_result.ts'
import normalize_query, { query_defaults } from './query_helper/normalize_query.ts'

export const function_names = ['IS NOT NULL', 'IS NULL', 'COUNT', 'COUNT DISTINCT', 'MAX', 'MIN', 'SUM', 'AVG', 'IFNULL', 'GREATEST'] as const
export const comparators = ['=', '!=', '<', '<=', '>', '>=', '<=>'] as const
export const array_comparators = ['IN', 'NOT IN'] as const

const column_reference = {
	type: 'object',
	properties: {
		type: { const: 'column reference' },
		table_identifier: { type: 'string', description: 'The alias of a table in "from" or "joins".' },
		column: { type: 'string' },
	},
	required: ['type', 'table_identifier', 'column'],
} as const

const user_provided_value = {
	type: 'object',
	properties: {
		type: { const: 'user provided value' },
		value: { type: ['string', 'number', 'boolean', 'null'], description: 'Write a DATETIME as a UTC string: YYYY-MM-DD HH:MM:SS.' },
	},
	required: ['type', 'value'],
} as const

const function_expression = {
	type: 'object',
	properties: {
		type: { const: 'function' },
		function: { enum: function_names },
		arguments: {
			type: 'array',
			maxItems: 2,
			description: 'Each argument is a "column reference" or a "user provided value". COUNT with no arguments is COUNT(*).',
			items: { type: 'object' },
		},
	},
	required: ['type', 'function', 'arguments'],
} as const

const operand_description = 'A "column reference", a "user provided value", or a "function" without alias and table_identifier.'

const comparison = {
	type: 'object',
	properties: {
		type: { const: 'comparison' },
		left: { type: 'object', description: operand_description },
		comparator: { enum: [...comparators, ...array_comparators] },
		right: {
			type: 'object',
			description: `${operand_description} With IN and NOT IN, and only with them: { "type": "user provided value array", "values": [strings or integers] }.`,
		},
	},
	required: ['type', 'left', 'comparator', 'right'],
} as const

const grouping = (description: string) => ({
	type: 'object',
	description,
	properties: {
		type: { enum: ['and', 'or'] },
		expressions: { type: 'array', items: { type: 'object' } },
	},
	required: ['type', 'expressions'],
}) as const

const where_grouping_description = 'Each expression is a comparison (see "where"), or a nested grouping of the same shape.'

const table_source_properties = {
	table_name: { type: 'string', description: 'A table from get_schema. Use this or "subquery", not both.' },
	subquery: { type: 'object', description: 'A derived table: a query with the same shape as the arguments of this tool. Its select names are the columns of "alias".' },
	alias: { type: 'string', description: 'The table_identifier that column references use for this table.' },
} as const

const input_schema = {
	type: 'object',
	properties: {
		select: {
			type: 'array',
			minItems: 1,
			items: {
				anyOf: [
					{
						...column_reference,
						properties: { ...column_reference.properties, alias: { type: 'string' } },
					},
					{
						...function_expression,
						description: 'In select, a function requires both "alias" and "table_identifier".',
						properties: { ...function_expression.properties, alias: { type: 'string' }, table_identifier: { type: 'string' } },
						required: [...function_expression.required, 'alias', 'table_identifier'],
					},
				],
			},
		},
		from: {
			type: 'object',
			properties: table_source_properties,
			required: ['alias'],
		},
		joins: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					table_name: { type: 'string' },
					subquery: { type: 'object' },
					alias: { type: 'string' },
					on_clause: {
						type: 'array',
						description: 'Conditions joined by AND. Each one is a comparison (see "where"), a "function", or an and/or grouping.',
						items: { type: 'object' },
					},
					left: { type: 'boolean', description: 'true for a LEFT JOIN.' },
				},
				required: ['alias', 'on_clause'],
			},
		},
		where: {
			type: 'object',
			properties: {
				type: { enum: ['and', 'or'] },
				expressions: {
					type: 'array',
					items: { anyOf: [comparison, grouping(where_grouping_description)] },
				},
			},
			required: ['type', 'expressions'],
		},
		group_by: {
			type: 'array',
			description: 'Each item is a "column reference", or a "function" with "alias" and "table_identifier" as in select.',
			items: { type: 'object' },
		},
		having: grouping('Comparisons on the grouped result. Each side of a comparison is { "type": "alias reference", "alias": a select name } or a "user provided value".'),
		order_by: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					expression: { type: 'object', description: 'A "column reference", a "function", or { "type": "alias reference", "alias": a select name }.' },
					direction: { enum: ['ASC', 'DESC'] },
				},
				required: ['expression', 'direction'],
			},
		},
		limit: { type: 'integer', minimum: 1 },
	},
	required: ['select', 'from'],
	additionalProperties: false,
} as const

type NotInJson = undefined | Exclude<SingleValue, string | number | bigint | boolean | null>
type NotInInputSchema = 'UUID_TO_BIN' | SelectGrouping

type JsonForm<Value> =
	Value extends NotInJson | NotInInputSchema ? never
	: Value extends bigint ? number
	: Value extends SafeSelectQuery ? QueryToolArguments
	: Value extends readonly (infer Item)[] ? JsonForm<Item>[]
	: Value extends object ? { [Key in keyof Value]: JsonForm<Value[Key]> }
	: Value

type QueryKey = Exclude<keyof SafeSelectQuery, 'for_update' | 'max_execution_time_ms'>
type DefaultedQueryKey = keyof typeof query_defaults

type QueryToolArguments = AcceptedByJsonSchema<typeof input_schema, {
	[Key in Exclude<QueryKey, DefaultedQueryKey>]: JsonForm<SafeSelectQuery[Key]>
} & {
	[Key in DefaultedQueryKey]?: JsonForm<NonNullable<SafeSelectQuery[Key]>>
}>

const example_query: QueryToolArguments = {
	select: [
		{ type: 'column reference', table_identifier: 'c', column: 'name' },
		{ type: 'function', function: 'COUNT', arguments: [], alias: 'project_count', table_identifier: 'p' },
	],
	from: { table_name: 'client', alias: 'c' },
	joins: [{
		table_name: 'project',
		alias: 'p',
		on_clause: [{
			type: 'comparison',
			left: { type: 'column reference', table_identifier: 'p', column: 'client_id' },
			comparator: '=',
			right: { type: 'column reference', table_identifier: 'c', column: 'client_id' },
		}],
	}],
	where: {
		type: 'and',
		expressions: [{
			type: 'comparison',
			left: { type: 'column reference', table_identifier: 'p', column: 'created_at' },
			comparator: '>=',
			right: { type: 'user provided value', value: '2026-01-01 00:00:00' },
		}],
	},
	group_by: [{ type: 'column reference', table_identifier: 'c', column: 'name' }],
	order_by: [{ expression: { type: 'alias reference', alias: 'project_count' }, direction: 'DESC' }],
	limit: 10,
}

const parse_query = parse_with_validator(non_transactional_safe_select_query_validator)

const query_tool = mcp_tool({
	name: 'query',
	title: 'Query company data',
	description: 'Runs one read-only SELECT, written as JSON, against the data of your company. '
		+ 'Call get_schema first to learn the table and column names. '
		+ 'The result is { columns, rows }. Each row is an array of values in the order of "columns". '
		+ `Example arguments: ${JSON.stringify(example_query)}`,
	required_scope: 'query:read',
	input_schema,
	annotations: read_only_annotations,
	parse: tool_arguments => parse_query(normalize_query(tool_arguments)),
	run: async (query, { select_builder, max_execution_time_ms }) => {
		const rows = await select_builder.get_raw_rows({ ...query, max_execution_time_ms })
		return format_query_result(query, rows)
	},
})

export default query_tool
