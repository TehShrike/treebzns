import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Temporal } from '@js-temporal/polyfill'
import { for_each } from '#shared/array.ts'
import type { Context } from '#lib/context.ts'
import type { SafeSelectQuery } from '#shared/sql_request/safe_select_query.ts'
import {
	array_comparator_validator,
	comparator_validator,
	function_name_validator,
} from '#shared/sql_request/safe_select_query_validator.ts'
import query_tool, { array_comparators, comparators, function_names } from './query_tool.ts'

const context_returning = (rows: unknown[][]) => {
	const queries: SafeSelectQuery[] = []
	const context = {
		select_builder: {
			get_raw_rows: async (query: SafeSelectQuery) => {
				queries.push(query)
				return rows
			},
		},
	} as unknown as Context

	return { context, queries }
}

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

test('the query tool passes a normalized query to the query server function and formats its rows', async () => {
	const { context, queries } = context_returning([[1n, Temporal.Instant.from('2026-03-04T05:06:07Z')]])

	const result = await query_tool.run({ select, from, limit: 5 }, context)

	assert.deepEqual(queries, [{
		select,
		from,
		joins: [],
		where: null,
		group_by: [],
		order_by: [],
		having: null,
		limit: 5n,
	}])
	assert.deepEqual(result, { columns: ['client_id', 'created_at'], rows: [[1, '2026-03-04T05:06:07Z']] })
})

test('the query tool reports what the validator rejects and does not run the query', async () => {
	const { context, queries } = context_returning([])

	await assert.rejects(query_tool.run({ select, from: { table_name: 'client' } }, context), /query\.from/)
	await assert.rejects(query_tool.run({ select, from, limit: -1 }, context), /positive bigint/)
	await assert.rejects(query_tool.run({ select, from, for_update: true }, context), /for_update is not allowed/)
	await assert.rejects(query_tool.run(undefined, context), /not an object/)
	assert.deepEqual(queries, [])
})

test('every function name and comparator in the input schema is one the validator accepts', () => {
	for_each(function_names, function_name => assert.equal(function_name_validator.is_valid(function_name), true, function_name))
	for_each(comparators, comparator => assert.equal(comparator_validator.is_valid(comparator), true, comparator))
	for_each(array_comparators, comparator => assert.equal(array_comparator_validator.is_valid(comparator), true, comparator))
})

test('the example in the description is a query the tool accepts', async () => {
	const { context, queries } = context_returning([])
	const example = JSON.parse(query_tool.description.slice(query_tool.description.indexOf('{"select"')))

	await query_tool.run(example, context)

	assert.equal(queries.length, 1)
})
