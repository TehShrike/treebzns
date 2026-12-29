import { test } from 'node:test'
import assert from 'node:assert/strict'
import json_schema_to_validator, { type AcceptedByJsonSchema, type FromJsonSchema, type JsonSchema } from './json_schema_to_validator.ts'

const messages = (schema: JsonSchema, input: unknown) => json_schema_to_validator(schema).get_messages(input, 'arg')

const person_schema = {
	type: 'object',
	properties: {
		name: { type: 'string', description: 'The full name.' },
		age: { type: 'integer', minimum: 0 },
		role: { enum: ['admin', 'crew'] },
		kind: { const: 'person' },
		nickname: { type: ['string', 'null'] },
		tags: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 2 },
		contact: {
			anyOf: [
				{ type: 'object', properties: { email: { type: 'string' } }, required: ['email'] },
				{ type: 'object', properties: { phone: { type: 'string' } }, required: ['phone'] },
			],
		},
		notes: { type: 'object' },
	},
	required: ['name', 'kind'],
	additionalProperties: false,
} as const

test('json_schema_to_validator accepts a value that follows the schema and narrows its type', () => {
	const validator = json_schema_to_validator(person_schema)
	const input: unknown = {
		name: 'Ada',
		age: 36,
		role: 'admin',
		kind: 'person',
		nickname: null,
		tags: ['a', 'b'],
		contact: { email: 'ada@example.com', extra: true },
		notes: { anything: [1, 2] },
	}

	assert.equal(validator.is_valid(input), true)
	assert.deepEqual(validator.get_messages(input, 'arg'), [])
	assert.equal(validator.is_valid({ name: 'Ada', kind: 'person' }), true)

	const person: FromJsonSchema<typeof person_schema> = { name: 'Ada', kind: 'person', role: 'crew', tags: ['a'], contact: { phone: '555' } }
	const expected: { name: string, kind: 'person', age?: number, role?: 'admin' | 'crew', nickname?: string | null, tags?: string[] } = person
	assert.equal(validator.is_valid(expected), true)

	// @ts-expect-error name is required
	const without_name: FromJsonSchema<typeof person_schema> = { kind: 'person' }
	// @ts-expect-error role is one of the enum members
	const with_unknown_role: FromJsonSchema<typeof person_schema> = { name: 'Ada', kind: 'person', role: 'owner' }
	assert.equal(validator.is_valid(without_name), false)
	assert.equal(validator.is_valid(with_unknown_role), false)
})

test('json_schema_to_validator reports each rule that a value breaks', () => {
	assert.deepEqual(messages(person_schema, []), ['"arg" is not an object'])
	assert.deepEqual(messages(person_schema, null), ['"arg" is not an object'])
	assert.deepEqual(messages(person_schema, { kind: 'person', nmae: 'Ada' }), [
		'"arg" should not have a property named "nmae"',
		'"arg.name" is required',
	])
	assert.deepEqual(messages(person_schema, { name: 1, kind: 'pet', age: 1.5, role: 'owner', nickname: 2, tags: 'a', notes: [] }), [
		'"arg.name" is not a string',
		'"arg.age" is not an integer',
		'"arg.role" should be one of "admin", "crew"',
		'"arg.kind" should be "person"',
		'"arg.nickname" is not a string, or "arg.nickname" should be null',
		'"arg.tags" is not an array',
		'"arg.notes" is not an object',
	])
	assert.deepEqual(messages(person_schema, { name: 'Ada', kind: 'person', age: -1, tags: [] }), [
		'"arg.age" should be 0 or more',
		'"arg.tags" should have 1 or more items',
	])
	assert.deepEqual(messages(person_schema, { name: 'Ada', kind: 'person', tags: ['a', 2, 'c'] }), [
		'"arg.tags" should have no more than 2 items',
		'"arg.tags[1]" is not a string',
	])
	assert.deepEqual(messages(person_schema, { name: 'Ada', kind: 'person', contact: {} }), [
		'"arg.contact.email" is required, or "arg.contact.phone" is required',
	])
})

test('json_schema_to_validator accepts a property named like a member of Object.prototype only when the schema declares it', () => {
	assert.deepEqual(messages(person_schema, { name: 'Ada', kind: 'person', toString: 'x' }), ['"arg" should not have a property named "toString"'])
	assert.deepEqual(messages({ type: 'object', required: ['constructor'] }, {}), ['"arg.constructor" is required'])
})

test('json_schema_to_validator accepts anything for a schema with no rules', () => {
	assert.deepEqual(messages({ description: 'Anything.' }, 5), [])
	assert.deepEqual(messages({ type: 'array' }, [1, 'a', null]), [])
})

test('json_schema_to_validator rejects a schema with a keyword it does not check', () => {
	assert.throws(() => json_schema_to_validator({ type: 'string', pattern: '^a' } as JsonSchema), /supports the schema keyword "pattern"/)
	assert.throws(() => json_schema_to_validator({ type: 'object', properties: { a: { type: 'string', maxLength: 2 } as JsonSchema } }), /"maxLength"/)
})

test('json_schema_to_validator rejects a keyword on a schema whose type the keyword does not apply to', () => {
	assert.throws(() => json_schema_to_validator({ properties: { a: { type: 'string' } } }), /a schema with "properties" has only the type "object"/)
	assert.throws(() => json_schema_to_validator({ type: ['array', 'null'], items: { type: 'string' } }), /a schema with "items" has only the type "array"/)
	assert.throws(() => json_schema_to_validator({ type: 'string', minimum: 1 }), /a schema with "minimum" has only the type "number" or "integer"/)
})

test('AcceptedByJsonSchema is a type error for a value the schema rejects or does not describe', () => {
	type Person = AcceptedByJsonSchema<typeof person_schema, { name: string, kind: 'person', age?: number }>
	// @ts-expect-error owner is not a role in the schema
	type PersonWithUnknownRole = AcceptedByJsonSchema<typeof person_schema, { name: string, kind: 'person', role: 'admin' | 'owner' }>
	// @ts-expect-error the schema has no email property
	type PersonWithEmail = AcceptedByJsonSchema<typeof person_schema, { name: string, kind: 'person', email: string }>

	const person: Person = { name: 'Ada', kind: 'person' }
	assert.equal(json_schema_to_validator(person_schema).is_valid(person), true)
})
