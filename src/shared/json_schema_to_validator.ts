import assert from '#shared/assert.ts'
import { every, filter, flat_map, for_each, map } from '#shared/array.ts'
import jv, { type Validator } from '#shared/json_validator.ts'
import object_keys from '#shared/object_keys.ts'
import object_to_entries from '#shared/object_to_entries.ts'
import { double_quote } from '#shared/quote_string.ts'

type TypeByName = {
	string: string
	number: number
	integer: number
	boolean: boolean
	null: null
	object: { [key: string]: unknown }
	array: unknown[]
}

type TypeName = keyof TypeByName

type JsonPrimitive = string | number | boolean | null

export type JsonSchema = {
	readonly type?: TypeName | readonly TypeName[]
	readonly const?: JsonPrimitive
	readonly enum?: readonly JsonPrimitive[]
	readonly anyOf?: readonly JsonSchema[]
	readonly properties?: { readonly [key: string]: JsonSchema }
	readonly required?: readonly string[]
	readonly additionalProperties?: boolean
	readonly items?: JsonSchema
	readonly minItems?: number
	readonly maxItems?: number
	readonly minimum?: number
	readonly title?: string
	readonly description?: string
}

type FromProperties<Properties, RequiredKey> = {
	-readonly [Key in keyof Properties as Key extends RequiredKey ? Key : never]: FromJsonSchema<Properties[Key]>
} & {
	-readonly [Key in keyof Properties as Key extends RequiredKey ? never : Key]?: FromJsonSchema<Properties[Key]>
}

export type FromJsonSchema<Schema> =
	Schema extends { readonly const: infer Const } ? Const
	: Schema extends { readonly enum: readonly (infer Member)[] } ? Member
	: Schema extends { readonly anyOf: readonly (infer Member)[] } ? FromJsonSchema<Member>
	: Schema extends { readonly properties: infer Properties }
		? FromProperties<Properties, Schema extends { readonly required: readonly (infer RequiredKey)[] } ? RequiredKey : never>
	: Schema extends { readonly items: infer Items } ? FromJsonSchema<Items>[]
	: Schema extends { readonly type: infer Name } ? TypeByName[(Name extends readonly (infer Member)[] ? Member : Name) & TypeName]
	: unknown

export type AcceptedByJsonSchema<
	Schema,
	Value extends FromJsonSchema<Schema> & { [Key in Exclude<keyof Value, keyof FromJsonSchema<Schema>>]: never },
> = Value

type GetMessages = Validator<unknown>['get_messages']

const validator_with_messages = (get_messages: GetMessages): Validator<unknown> => ({
	is_valid: (input): input is unknown => get_messages(input, '').length === 0,
	get_messages,
})

const all_of = (validators: Validator<unknown>[]) =>
	validator_with_messages((input, name) => flat_map(validators, validator => validator.get_messages(input, name)))

const is_plain_object = (input: unknown): input is { [key: string]: unknown } =>
	typeof input === 'object' && input !== null && !Array.isArray(input)

const enum_validator = (members: readonly JsonPrimitive[]) => {
	const member_list = map(members, member => JSON.stringify(member)).join(', ')

	return validator_with_messages((input, name) =>
		members.includes(input as JsonPrimitive) ? [] : [`${double_quote(name)} should be one of ${member_list}`])
}

const number_validator = (type_validator: Validator<number>, { minimum }: JsonSchema) =>
	validator_with_messages((input, name) => {
		if (!type_validator.is_valid(input)) return type_validator.get_messages(input, name)

		return minimum !== undefined && input < minimum ? [`${double_quote(name)} should be ${minimum} or more`] : []
	})

const array_validator = ({ items, minItems, maxItems }: JsonSchema) => {
	const item_validator = to_validator(items ?? {})

	return validator_with_messages((input, name) => {
		if (!Array.isArray(input)) return [`${double_quote(name)} is not an array`]

		return [
			...(minItems !== undefined && input.length < minItems ? [`${double_quote(name)} should have ${minItems} or more items`] : []),
			...(maxItems !== undefined && input.length > maxItems ? [`${double_quote(name)} should have no more than ${maxItems} items`] : []),
			...flat_map(input, (item, index) => item_validator.get_messages(item, `${name}[${index}]`)),
		]
	})
}

const object_validator = ({ properties = {}, required = [], additionalProperties = true }: JsonSchema) => {
	const property_validators = map(object_to_entries(properties), ([key, schema]): [string, Validator<unknown>] => [key, to_validator(schema)])

	return validator_with_messages((input, name) => {
		if (!is_plain_object(input)) return [`${double_quote(name)} is not an object`]

		const additional_keys = additionalProperties ? [] : filter(object_keys(input), key => !Object.hasOwn(properties, key))
		const missing_keys = filter(required, key => !Object.hasOwn(input, key))

		return [
			...map(additional_keys, key => `${double_quote(name)} should not have a property named ${double_quote(key)}`),
			...map(missing_keys, key => `${double_quote(`${name}.${key}`)} is required`),
			...flat_map(property_validators, ([key, validator]) => Object.hasOwn(input, key) ? validator.get_messages(input[key], `${name}.${key}`) : []),
		]
	})
}

const validator_for_type = (type_name: TypeName, schema: JsonSchema): Validator<unknown> => {
	if (type_name === 'object') return object_validator(schema)
	if (type_name === 'array') return array_validator(schema)
	if (type_name === 'number') return number_validator(jv.is_number, schema)
	if (type_name === 'integer') return number_validator(jv.is_integer, schema)
	if (type_name === 'string') return jv.is_string
	if (type_name === 'boolean') return jv.is_boolean
	return jv.is_null
}

const keyword_type_names: { [Keyword in keyof JsonSchema]?: readonly TypeName[] } = {
	properties: ['object'],
	required: ['object'],
	additionalProperties: ['object'],
	items: ['array'],
	minItems: ['array'],
	maxItems: ['array'],
	minimum: ['number', 'integer'],
}

const supported_keywords = new Set<string>([
	'type', 'const', 'enum', 'anyOf', 'title', 'description',
	...object_keys(keyword_type_names),
])

const to_validator = (schema: JsonSchema): Validator<unknown> => {
	const type_names: readonly TypeName[] = typeof schema.type === 'string' ? [schema.type] : schema.type ?? []
	const type_validators = map(type_names, type_name => validator_for_type(type_name, schema))

	for_each(object_keys(schema), keyword => {
		assert(supported_keywords.has(keyword), `json_schema_to_validator supports the schema keyword ${double_quote(keyword)}`)

		const required_type_names = keyword_type_names[keyword]
		assert(
			required_type_names === undefined || (type_names.length > 0 && every(type_names, type_name => required_type_names.includes(type_name))),
			`a schema with ${double_quote(keyword)} has only the type ${map(required_type_names ?? [], double_quote).join(' or ')}`,
		)
	})

	return all_of([
		...(schema.const === undefined ? [] : [jv.exact(schema.const)]),
		...(schema.enum === undefined ? [] : [enum_validator(schema.enum)]),
		...(schema.anyOf === undefined ? [] : [jv.one_of(...map(schema.anyOf, to_validator))]),
		...(type_validators.length > 1 ? [jv.one_of(...type_validators)] : type_validators),
	])
}

const json_schema_to_validator = <const Schema extends JsonSchema>(schema: Schema) =>
	to_validator(schema) as Validator<FromJsonSchema<Schema>>

export default json_schema_to_validator
