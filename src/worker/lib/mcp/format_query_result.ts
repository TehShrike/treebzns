import { Temporal } from '@js-temporal/polyfill'
import { filter, map } from '#shared/array.ts'
import is_financial_number from '#shared/is_financial_number.ts'
import type { SafeSelectQuery } from '#shared/sql_request/safe_select_query.ts'
import { uint8array_to_base64 } from '#shared/uint8array.ts'

type SelectItem = SafeSelectQuery['select'][number]

const select_item_name = (item: SelectItem, index: number): string => {
	if ('expressions' in item) return item.alias ?? `column_${index + 1}`
	return item.type === 'column reference' ? item.alias ?? item.column : item.alias
}

const select_item_table_identifier = (item: SelectItem): string | null =>
	'expressions' in item ? null : item.table_identifier

export const query_column_names = (query: SafeSelectQuery): string[] => {
	const names = map(query.select, select_item_name)

	return map(query.select, (item, index) => {
		const name = names[index]!
		const table_identifier = select_item_table_identifier(item)
		const is_duplicate = filter(names, other_name => other_name === name).length > 1
		return is_duplicate && table_identifier !== null ? `${table_identifier}.${name}` : name
	})
}

const is_temporal = (value: unknown): boolean =>
	value instanceof Temporal.Instant
	|| value instanceof Temporal.PlainDate
	|| value instanceof Temporal.PlainTime
	|| value instanceof Temporal.PlainDateTime

export const to_json_cell = (value: unknown): unknown => {
	if (typeof value === 'bigint') {
		return value >= Number.MIN_SAFE_INTEGER && value <= Number.MAX_SAFE_INTEGER ? Number(value) : value.toString()
	}
	if (value instanceof Uint8Array) return uint8array_to_base64(value)
	if (is_financial_number(value) || is_temporal(value)) return String(value)
	return value
}

export default (query: SafeSelectQuery, rows: unknown[][]): { columns: string[], rows: unknown[][] } => ({
	columns: query_column_names(query),
	rows: map(rows, row => map(row, to_json_cell)),
})
