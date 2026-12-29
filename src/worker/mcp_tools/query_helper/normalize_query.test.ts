import { test } from 'node:test'
import assert from 'node:assert/strict'
import { non_transactional_safe_select_query_validator } from '#shared/sql_request/query_requires_transaction.ts'
import normalize_query from './normalize_query.ts'

const select = [{ type: 'column reference', table_identifier: 'c', column: 'name' }]
const from = { table_name: 'client', alias: 'c' }

test('normalize_query fills in the keys a client may leave out', () => {
	const query = normalize_query({ select, from })

	assert.deepEqual(query, {
		select,
		from,
		joins: [],
		where: null,
		group_by: [],
		order_by: [],
		having: null,
		limit: null,
	})
	assert.equal(non_transactional_safe_select_query_validator.is_valid(query), true)
})

test('normalize_query keeps the keys a client sends', () => {
	const order_by = [{ expression: { type: 'column reference', table_identifier: 'c', column: 'name' }, direction: 'ASC' }]
	const query = normalize_query({ select, from, order_by })

	assert.deepEqual(query.order_by, order_by)
})

test('normalize_query turns an integer limit into a bigint', () => {
	const query = normalize_query({ select, from, limit: 25 })

	assert.equal(query.limit, 25n)
	assert.equal(non_transactional_safe_select_query_validator.is_valid(query), true)
})

test('normalize_query leaves a limit that is not an integer for the validator to reject', () => {
	const query = normalize_query({ select, from, limit: 1.5 })

	assert.equal(query.limit, 1.5)
	assert.equal(non_transactional_safe_select_query_validator.is_valid(query), false)
})

test('normalize_query turns integers in IN and NOT IN arrays into bigints', () => {
	const in_comparison = (comparator: string, values: unknown[]) => ({
		type: 'comparison',
		left: { type: 'column reference', table_identifier: 'c', column: 'client_id' },
		comparator,
		right: { type: 'user provided value array', values },
	})

	const query = normalize_query({
		select,
		from,
		joins: [{ table_name: 'project', alias: 'p', on_clause: [in_comparison('NOT IN', [7])] }],
		where: {
			type: 'and',
			expressions: [
				in_comparison('IN', [1, 2, 'three']),
				{ type: 'or', expressions: [in_comparison('IN', [4])] },
			],
		},
	}) as any

	assert.deepEqual(query.where.expressions[0].right.values, [1n, 2n, 'three'])
	assert.deepEqual(query.where.expressions[1].expressions[0].right.values, [4n])
	assert.deepEqual(query.joins[0].on_clause[0].right.values, [7n])
	assert.equal(non_transactional_safe_select_query_validator.is_valid(query), true)
})

test('normalize_query leaves a single user provided number as a number', () => {
	const query = normalize_query({
		select,
		from,
		where: {
			type: 'and',
			expressions: [{
				type: 'comparison',
				left: { type: 'column reference', table_identifier: 'c', column: 'client_id' },
				comparator: '=',
				right: { type: 'user provided value', value: 5 },
			}],
		},
	}) as any

	assert.equal(query.where.expressions[0].right.value, 5)
	assert.equal(non_transactional_safe_select_query_validator.is_valid(query), true)
})

test('normalize_query normalizes derived table subqueries in from and joins', () => {
	const subquery = { select, from, limit: 3 }
	const query = normalize_query({
		select: [{ type: 'column reference', table_identifier: 'd', column: 'name' }],
		from: { subquery, alias: 'd' },
		joins: [{ subquery: { select, from }, alias: 'j', on_clause: [] }],
	}) as any

	assert.equal(query.from.subquery.limit, 3n)
	assert.deepEqual(query.from.subquery.joins, [])
	assert.equal(query.from.subquery.where, null)
	assert.deepEqual(query.joins[0].subquery.group_by, [])
	assert.equal(query.joins[0].subquery.limit, null)
	assert.equal(non_transactional_safe_select_query_validator.is_valid(query), true)
})

test('normalize_query rejects for_update at the root and in a subquery', () => {
	assert.throws(() => normalize_query({ select, from, for_update: true }), /for_update is not allowed/)
	assert.throws(
		() => normalize_query({ select, from: { subquery: { select, from, for_update: true }, alias: 'd' } }),
		/for_update is not allowed/,
	)
})

test('normalize_query drops for_update: false', () => {
	const query = normalize_query({ select, from, for_update: false })

	assert.equal('for_update' in query, false)
})

test('normalize_query rejects an empty select', () => {
	assert.throws(() => normalize_query({ select: [], from }), /select must have at least one expression/)
})

test('normalize_query passes a subquery that is not an object through for the validator to reject', () => {
	assert.deepEqual(normalize_query({ select, from: { subquery: 'SELECT 1', alias: 'd' } }).from, { subquery: 'SELECT 1', alias: 'd' })
	assert.deepEqual(normalize_query({ select, from: { subquery: null, alias: 'd' } }).from, { subquery: null, alias: 'd' })
})
