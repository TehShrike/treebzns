import { test } from 'node:test'
import assert from 'node:assert/strict'
import { for_each } from '#shared/array.ts'
import get_schema_tool, { get_schema } from './get_schema.tool.ts'

test('get_schema lists readable tables with their columns', () => {
	const { tables, non_tenanted_tables } = get_schema({})

	assert.ok(tables.client?.includes('name'))
	assert.ok(tables.project?.includes('project_id'))
	assert.deepEqual(non_tenanted_tables, ['permission', 'project_document'])
})

test('get_schema leaves out the blacklisted tables', () => {
	const { tables } = get_schema({})

	for_each(['employee_session', 'migration', 'oauth_authorization_code', 'oauth_token'], table_name => {
		assert.equal(Object.hasOwn(tables, table_name), false, table_name)
	})
})

test('get_schema leaves out the employee password columns', () => {
	const { tables } = get_schema({})

	assert.ok(tables.employee?.includes('email'))
	assert.equal(tables.employee?.includes('password_hash'), false)
	assert.equal(tables.employee?.includes('number_of_password_hash_iterations'), false)
})

test('get_schema lists only the requested tables', () => {
	const { tables } = get_schema({ tables: ['client', 'project'] })

	assert.deepEqual(Object.keys(tables), ['client', 'project'])
})

test('get_schema rejects a blacklisted or unknown table and arguments of the wrong shape', () => {
	assert.throws(() => get_schema({ tables: ['oauth_token'] }), /Unknown tables: oauth_token/)
	assert.throws(() => get_schema({ tables: ['client', 'nope'] }), /Unknown tables: nope/)
	assert.throws(() => get_schema_tool.parse({ tables: 'client' }), /not an array/)
	assert.throws(() => get_schema_tool.parse({ table: ['client'] }), /should not have a property named "table"/)
})

test('the get_schema tool is read-only and needs the query:read scope', async () => {
	assert.equal(get_schema_tool.name, 'get_schema')
	assert.equal(get_schema_tool.required_scope, 'query:read')
	assert.deepEqual(get_schema_tool.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false })
})
