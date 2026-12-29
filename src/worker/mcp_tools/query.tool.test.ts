import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Temporal } from '@js-temporal/polyfill'
import { for_each } from '#shared/array.ts'
import type { McpToolContext } from '#lib/mcp/mcp_tool.ts'
import type { SafeSelectQuery } from '#shared/sql_request/safe_select_query.ts'
import {
	array_comparator_validator,
	comparator_validator,
	function_name_validator,
} from '#shared/sql_request/safe_select_query_validator.ts'
import query_tool, { array_comparators, comparators, function_names } from './query.tool.ts'

const tool_context_returning = (rows: unknown[][]) => {
	const queries: SafeSelectQuery[] = []
	const tool_context = {
		select_builder: {
			get_raw_rows: async (query: SafeSelectQuery) => {
				queries.push(query)
				return rows
			},
		},
		max_execution_time_ms: 5000n,
	} as unknown as McpToolContext

	return { tool_context, queries }
}

const run_query = async (tool_arguments: unknown, tool_context: McpToolContext) =>
	query_tool.run(query_tool.parse(tool_arguments), tool_context)

const select = [
	{ type: 'column reference', table_identifier: 'c', column: 'client_id' },
	{ type: 'column reference', table_identifier: 'c', column: 'created_at' },
]
const from = { table_name: 'client', alias: 'c' }

test('the query tool is read-only and needs the query:read scope', () => {
	assert.equal(query_tool.name, 'query')
	assert.equal(query_tool.required_scope, 'query:read')
	assert.deepEqual(query_tool.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false })
	assert.deepEqual(query_tool.input_schema.required, ['select', 'from'])
})

test('the query tool runs a normalized query with the max execution time and formats its rows', async () => {
	const { tool_context, queries } = tool_context_returning([[1n, Temporal.Instant.from('2026-03-04T05:06:07Z')]])

	const result = await run_query({ select, from, limit: 5 }, tool_context)

	assert.deepEqual(queries, [{
		select,
		from,
		joins: [],
		where: null,
		group_by: [],
		order_by: [],
		having: null,
		limit: 5n,
		max_execution_time_ms: 5000n,
	}])
	assert.deepEqual(result, { columns: ['client_id', 'created_at'], rows: [[1, '2026-03-04T05:06:07Z']] })
})

test('the query tool rejects a max execution time from the client', async () => {
	const { tool_context, queries } = tool_context_returning([])

	await assert.rejects(run_query({ select, from, max_execution_time_ms: 999999 }, tool_context), /max_execution_time_ms/)
	assert.deepEqual(queries, [])
})

test('the query tool reports what the validator rejects and does not run the query', async () => {
	const { tool_context, queries } = tool_context_returning([])

	await assert.rejects(run_query({ select, from: { table_name: 'client' } }, tool_context), /arguments\.from/)
	await assert.rejects(run_query({ select, from, limit: -1 }, tool_context), /"arguments\.limit" should be 1 or more/)
	await assert.rejects(run_query({ select, from, for_update: true }, tool_context), /should not have a property named "for_update"/)
	await assert.rejects(run_query(undefined, tool_context), /not an object/)
	assert.deepEqual(queries, [])
})

test('every function name and comparator in the input schema is one the validator accepts', () => {
	for_each(function_names, function_name => assert.equal(function_name_validator.is_valid(function_name), true, function_name))
	for_each(comparators, comparator => assert.equal(comparator_validator.is_valid(comparator), true, comparator))
	for_each(array_comparators, comparator => assert.equal(array_comparator_validator.is_valid(comparator), true, comparator))
})

test('the example in the description is a query the tool accepts', async () => {
	const { tool_context, queries } = tool_context_returning([])
	const example = JSON.parse(query_tool.description.slice(query_tool.description.indexOf('{"select"')))

	await run_query(example, tool_context)

	assert.equal(queries.length, 1)
})

test('the query tool accepts a function in group_by when it has alias and table_identifier, as the input schema says', async () => {
	const { tool_context, queries } = tool_context_returning([])
	const count = { type: 'function', function: 'COUNT', arguments: [], alias: 'total', table_identifier: 'c' }
	const is_null = { type: 'function', function: 'IS NULL', arguments: [{ type: 'column reference', table_identifier: 'c', column: 'notes' }] }

	await run_query({ select: [count], from, group_by: [{ ...is_null, alias: 'has_no_notes', table_identifier: 'c' }] }, tool_context)
	assert.equal(queries.length, 1)

	await assert.rejects(run_query({ select: [count], from, group_by: [is_null] }, tool_context), /arguments\.group_by/)
	assert.match(JSON.stringify(query_tool.input_schema), /a \\"function\\" with \\"alias\\" and \\"table_identifier\\" as in select/)
})
