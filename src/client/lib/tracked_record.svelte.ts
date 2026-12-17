import { untrack } from 'svelte'
import { every, filter, filter_map, for_each, some } from '#shared/array.ts'
import assert from '#shared/assert.ts'
import type { EqualityCheck } from '#shared/equality_check.ts'
import { object_filter, with_key } from '#shared/object.ts'
import object_keys from '#shared/object_keys.ts'
import { pick } from '#shared/pick.ts'
import type { PendingAdd, PendingChange } from './pending_save.ts'

type CalculatedProperty<VALUES extends object, K extends keyof VALUES> = (form_values: Readonly<VALUES>) => VALUES[K]

export type DbValues<VALUES, ID_KEY extends string> = VALUES & { [K in ID_KEY]: bigint }

export type AddedValues<VALUES, ID_KEY extends string> = { [K in ID_KEY]: null } & VALUES

export type SavedValues<VALUES, ID_KEY extends string> = { [K in ID_KEY]: bigint } & Partial<VALUES>

let record_count = 0

const strictly_equal = <T>(a: T, b: T) => a === b

const make_calculated_property = <VALUE>({ values_equal, calculate }: {
	values_equal: EqualityCheck<VALUE>
	calculate: () => VALUE
}) => {
	let manual = $state.raw<{ value: VALUE } | null>(null)
	const calculated_value = $derived(calculate())
	const current = $derived(manual === null ? calculated_value : manual.value)

	return {
		get: () => current,
		set: (value: VALUE) => {
			if (!values_equal(value, untrack(() => current))) {
				manual = { value }
			}
		},
		reset: (value: VALUE) => {
			manual = values_equal(value, untrack(() => calculated_value)) ? null : { value }
		},
	}
}

const start_add = <VALUES extends object, ID_KEY extends string>({
	id_key,
	form_values,
	commit,
	discard,
}: {
	id_key: ID_KEY
	form_values: VALUES
	commit: (values_in_db: DbValues<VALUES, ID_KEY>) => void
	discard: () => void
}): PendingAdd<AddedValues<VALUES, ID_KEY>> => {
	const snapshot: VALUES = { ...form_values }
	return {
		adding: true,
		values: with_key(snapshot, id_key, null),
		commit: (db_id: bigint) => { commit(with_key(snapshot, id_key, db_id)) },
		discard,
	}
}

const start_change = <VALUES extends object, ID_KEY extends string>({
	id_key,
	current,
	form_values,
	values_equal,
	commit,
	discard,
}: {
	id_key: ID_KEY
	current: DbValues<VALUES, ID_KEY>
	form_values: VALUES
	values_equal: <K extends keyof VALUES>(key: K, a: VALUES[K], b: VALUES[K]) => boolean
	commit: (values_in_db: DbValues<VALUES, ID_KEY>) => void
	discard: () => void
}): PendingChange<SavedValues<VALUES, ID_KEY>> => {
	const changed = object_filter(form_values, (key, value) => !values_equal(key, value, current[key]))
	const values = with_key(changed, id_key, current[id_key])
	return {
		adding: false,
		values,
		commit: () => { commit({ ...current, ...values }) },
		discard,
	}
}

const tracked_record = <VALUES extends object, ID_KEY extends string>({
	default_values,
	id_key,
	values_in_db: initial_values_in_db = null,
	equality_checks = {},
	calculated = {},
}: {
	default_values: VALUES
	id_key: ID_KEY
	values_in_db?: DbValues<VALUES, ID_KEY> | null
	equality_checks?: { [K in keyof VALUES]?: EqualityCheck<VALUES[K]> }
	calculated?: { [K in keyof VALUES]?: CalculatedProperty<VALUES, K> }
}) => {
	const keys: (keyof VALUES)[] = object_keys(default_values)
	const copy_values = (source: VALUES): VALUES => pick(source, keys)

	const values_equal = <K extends keyof VALUES>(key: K, a: VALUES[K], b: VALUES[K]) => (equality_checks[key] ?? strictly_equal)(a, b)
	const value_is_default = <K extends keyof VALUES>(key: K, value: VALUES[K]) => values_equal(key, value, default_values[key])

	const saved_in_database = (values: DbValues<VALUES, ID_KEY> | null): values is DbValues<VALUES, ID_KEY> => values !== null

	const identifier = `record_${record_count++}`

	let values_in_db = $state.raw<DbValues<VALUES, ID_KEY> | null>(initial_values_in_db)
	const initial_form_values = copy_values(initial_values_in_db ?? default_values)
	const non_calculated_keys = filter(keys, key => calculated[key] === undefined)
	const non_calculated_values = $state(pick(initial_form_values, non_calculated_keys))

	const form_values = copy_values(initial_form_values)
	for_each(non_calculated_keys, key => {
		Object.defineProperty(form_values, key, {
			enumerable: true,
			get: () => non_calculated_values[key],
			set: (value: VALUES[typeof key]) => { non_calculated_values[key] = value },
		})
	})

	const calculated_properties = filter_map(keys, key => {
		const calculate = calculated[key]
		return calculate === undefined
			? null
			: {
				key,
				property: make_calculated_property({
					values_equal: (a, b) => values_equal(key, a, b),
					calculate: () => calculate(form_values),
				}),
			}
	})
	for_each(calculated_properties, ({ key, property }) => {
		Object.defineProperty(form_values, key, {
			enumerable: true,
			get: property.get,
			set: property.set,
		})
	})

	const reset_calculated_properties = (source: VALUES) => {
		for_each(calculated_properties, ({ key, property }) => { property.reset(source[key]) })
	}
	reset_calculated_properties(initial_form_values)

	let saving = false

	const db_id = $derived(saved_in_database(values_in_db) ? values_in_db[id_key] : null)

	const value_needs_to_be_saved = (key: keyof VALUES) => !saved_in_database(values_in_db) || !values_equal(key, form_values[key], values_in_db[key])

	const needs_to_be_saved = $derived(!saved_in_database(values_in_db) || some(keys, value_needs_to_be_saved))

	const is_empty = $derived(!saved_in_database(values_in_db) && every(keys, key => value_is_default(key, form_values[key])))

	const commit = (next: DbValues<VALUES, ID_KEY>) => {
		values_in_db = next
		saving = false
	}
	const discard = () => { saving = false }

	const start_save = () => {
		assert(!saving, `a record has at most one save running`)
		saving = true
		return saved_in_database(values_in_db)
			? start_change({ id_key, current: values_in_db, form_values, values_equal, commit, discard })
			: start_add({ id_key, form_values, commit, discard })
	}

	const assign_form_values = (source: VALUES) => {
		for_each(non_calculated_keys, key => { non_calculated_values[key] = source[key] })
		reset_calculated_properties(source)
	}

	const clear = () => {
		assert(!saving, `a record is cleared only while no save is running`)
		values_in_db = null
		assign_form_values(default_values)
	}

	return {
		stable_record_identifier: identifier,
		get form_values() { return form_values },
		get values_in_db() { return values_in_db },
		get db_id() { return db_id },
		get needs_to_be_saved() { return needs_to_be_saved },
		get is_empty() { return is_empty },
		get saved_in_database() { return saved_in_database(values_in_db) },
		value_needs_to_be_saved,
		start_save,
		set_values: (values: DbValues<VALUES, ID_KEY>) => {
			assert(!saving, `a record takes new values only while no save is running`)
			values_in_db = values
			assign_form_values(values)
		},
		clear,
		revert: () => {
			assert(!saving, `a record reverts only while no save is running`)
			if (saved_in_database(values_in_db)) {
				assign_form_values(values_in_db)
			} else {
				clear()
			}
		},
	}
}

export type TrackedRecord<VALUES extends object, ID_KEY extends string> = ReturnType<typeof tracked_record<VALUES, ID_KEY>>

export default tracked_record
