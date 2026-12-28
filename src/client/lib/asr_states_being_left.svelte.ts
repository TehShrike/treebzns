import { SvelteSet } from 'svelte/reactivity'
import { some } from '#shared/array.ts'

const is_child_of = (state_name: string, parent_state_name: string) => {
	const prefix = `${ parent_state_name }.`
	return state_name.startsWith(prefix) && !state_name.includes(`.`, prefix.length)
}

export const create_asr_states_being_left = () => {
	const state_names = new SvelteSet<string>()

	return {
		add: (state_name: string) => { state_names.add(state_name) },
		clear: () => { state_names.clear() },
		includes_child_of: (parent_state_name: string): boolean => some([...state_names], state_name => is_child_of(state_name, parent_state_name)),
	}
}
