import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Temporal } from '@js-temporal/polyfill'
import fnum from '#shared/fnum.ts'
import type { SafeSelectQuery } from '#shared/sql_request/safe_select_query.ts'
import format_query_result, { query_column_names, to_json_cell } from './format_query_result.ts'

const query_selecting = (select: SafeSelectQuery['select']): SafeSelectQuery => ({
	select,
	from: { table_name: 'client', alias: 'c' },
	joins: [],
	where: null,
	group_by: [],
	order_by: [],
	limit: null,
	having: null,
})

test('query_column_names uses the alias, or the column name when there is no alias', () => {
	assert.deepEqual(query_column_names(query_selecting([
		{ type: 'column reference', table_identifier: 'c', column: 'name' },
		{ type: 'column reference', table_identifier: 'c', column: 'notes', alias: 'client_notes' },
		{ type: 'function', function: 'COUNT', arguments: [], alias: 'total', table_identifier: 'c' },
		{ type: 'and', expressions: [], alias: 'both' },
	])), ['name', 'client_notes', 'total', 'both'])
})

test('query_column_names adds the table identifier to names that repeat', () => {
	assert.deepEqual(query_column_names(query_selecting([
		{ type: 'column reference', table_identifier: 'c', column: 'name' },
		{ type: 'column reference', table_identifier: 'p', column: 'name' },
		{ type: 'column reference', table_identifier: 'p', column: 'project_id' },
	])), ['c.name', 'p.name', 'project_id'])
})

test('to_json_cell turns a bigint into a number when it is safe and a string when it is not', () => {
	assert.equal(to_json_cell(42n), 42)
	assert.equal(to_json_cell(-42n), -42)
	assert.equal(to_json_cell(9007199254740991n), 9007199254740991)
	assert.equal(to_json_cell(9007199254740992n), '9007199254740992')
	assert.equal(to_json_cell(-9007199254740992n), '-9007199254740992')
})

test('to_json_cell turns a FinancialNumber into a string that keeps its precision', () => {
	assert.equal(to_json_cell(fnum('1234.50')), '1234.50')
	assert.equal(to_json_cell(fnum('0.10')), '0.10')
})

test('to_json_cell turns Temporal values into strings', () => {
	assert.equal(to_json_cell(Temporal.Instant.from('2026-03-04T05:06:07Z')), '2026-03-04T05:06:07Z')
	assert.equal(to_json_cell(Temporal.PlainDate.from('2026-03-04')), '2026-03-04')
	assert.equal(to_json_cell(Temporal.PlainTime.from('05:06:07')), '05:06:07')
})

test('to_json_cell turns bytes into base64', () => {
	assert.equal(to_json_cell(new Uint8Array([104, 105])), 'aGk=')
	assert.equal(to_json_cell(Buffer.from('hi')), 'aGk=')
})

test('to_json_cell leaves JSON values alone', () => {
	assert.equal(to_json_cell('text'), 'text')
	assert.equal(to_json_cell(1.5), 1.5)
	assert.equal(to_json_cell(true), true)
	assert.equal(to_json_cell(null), null)
	assert.deepEqual(to_json_cell({ a: [1] }), { a: [1] })
})

test('format_query_result returns columns and rows that JSON.stringify accepts', () => {
	const result = format_query_result(
		query_selecting([
			{ type: 'column reference', table_identifier: 'c', column: 'client_id' },
			{ type: 'column reference', table_identifier: 'c', column: 'created_at' },
		]),
		[[1n, Temporal.Instant.from('2026-03-04T05:06:07Z')], [2n, null]],
	)

	assert.equal(
		JSON.stringify(result),
		'{"columns":["client_id","created_at"],"rows":[[1,"2026-03-04T05:06:07Z"],[2,null]]}',
	)
})
