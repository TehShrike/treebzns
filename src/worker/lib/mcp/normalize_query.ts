import { map } from '#shared/array.ts'
import from_entries from '#shared/from_entries.ts'
import object_to_entries from '#shared/object_to_entries.ts'

type JsonObject = Record<string, unknown>

const is_json_object = (value: unknown): value is JsonObject =>
	typeof value === 'object' && value !== null && !Array.isArray(value)

const integer_to_bigint = (value: unknown): unknown => Number.isSafeInteger(value) ? BigInt(value as number) : value

const query_defaults = {
	joins: [],
	where: null,
	group_by: [],
	order_by: [],
	having: null,
	limit: null,
}

const normalize_node = (node: unknown): unknown => {
	if (Array.isArray(node)) return map(node, normalize_node)
	if (!is_json_object(node)) return node

	if (node.type === 'user provided value array' && Array.isArray(node.values)) {
		return { ...node, values: map(node.values, integer_to_bigint) }
	}

	return from_entries(map(
		object_to_entries(node),
		([key, value]): [string, unknown] => [key, key === 'subquery' ? normalize_query(value) : normalize_node(value)],
	))
}

// The SafeSelectQuery validator runs on the result, so anything malformed passes through for it to reject.
const normalize_query = (query: unknown): unknown => {
	if (!is_json_object(query)) return query

	if (query.for_update !== undefined && query.for_update !== false) {
		throw new Error('for_update is not allowed')
	}
	if (Array.isArray(query.select) && query.select.length === 0) {
		throw new Error('select must have at least one expression')
	}

	const { for_update, ...normalized }: JsonObject = { ...query_defaults, ...normalize_node(query) as JsonObject }

	return { ...normalized, limit: integer_to_bigint(normalized.limit) }
}

export default normalize_query
