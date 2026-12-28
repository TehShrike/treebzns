import make_state_router from 'abstract-state-router'
import { for_each } from '#shared/array.ts'
import make_svelte_state_renderer from 'svelte-state-renderer'

import make_context, { type Context } from './lib/client_context.ts'
import { asr_transition_state } from './lib/routing/asr_transition_state.svelte.ts'
import { create_asr_joinings_and_leavings, type AsrJoiningsAndLeavings } from './lib/routing/asr_joinings_and_leavings.ts'
import { create_asr_after_url_restore } from './asr_after_url_restore.ts'
import { create_router_error_display } from './router_error_display.ts'
import paths_and_states from './globbed_states.generated.ts'
import assert_child_states_are_below_parents from './assert_child_states_are_below_parents.ts'
import type { State } from './lib/routing/client_type.ts'
import type { Component } from 'svelte'

assert_child_states_are_below_parents(paths_and_states)

type GoodEnoughState = State<string, string, any, {}, {}>

const add_state = ({
	Component,
	name,
	route,
	default_child: defaultChild,
	data,
	resolve: bare_resolve,
	querystring_parameters: querystringParameters,
	default_parameters: defaultParameters,
	param_validator,
	...rest
}: GoodEnoughState & { Component: Component<any, any, any> }) => {
	const rest_keys = Object.keys(rest)
	if (rest_keys.length > 0) {
		console.error(`Found unexpected exports: "${ rest_keys.join(`, `) }" for state`, name)
	}

	const resolve = (param_validator && bare_resolve)
		? (data: Context, params: { [key: string]: string }) => {
			const validated_params = param_validator(params)
			return bare_resolve(data, validated_params)
		}
		: bare_resolve

	state_router.addState({
		template: Component,
		name,
		route,
		defaultChild,
		data: {
			...data,
			...context,
		},
		resolve,
		// activate: (context: ActivateArg<{ title?: string }, { title?: string }>) => {
		// 	update_title(context.content.title || context.data.title)
		// },
		querystringParameters,
		defaultParameters,
		canLeaveState: (component_exports, destination) => {
			const leave = () => after_url_restore(() => {
				state_router.go(destination.name, destination.parameters, { replace: true })
			})
			const can_leave = component_exports.can_leave_state?.(leave) ?? true
			if (can_leave) {
				context.states_being_left.add(name)
			}
			return can_leave
		},
	})
}

const state_router = make_state_router(
	make_svelte_state_renderer(),
	document.getElementById(`app-target`)
)

const state_joinings_and_leavings: AsrJoiningsAndLeavings<Context> = create_asr_joinings_and_leavings(state_router, () => context)
const after_url_restore = create_asr_after_url_restore(state_router)
const context = make_context(asr_transition_state(state_router), state_joinings_and_leavings)

let active_path: string | null = null

state_router.on(`stateChangeStart`, (state, parameters) => {
	if (state_router.makePath(state.name, parameters) !== active_path) {
		context.save_then_leave_screen.navigation_started()
	}
})

state_router.on(`stateChangeEnd`, (state, parameters) => {
	const path = state_router.makePath(state.name, parameters)
	if (path !== active_path) {
		context.status_bar.clear()
		context.save_then_leave_screen.navigation_over()
	}
	active_path = path
})

state_router.on(`stateChangeError`, context.save_then_leave_screen.navigation_over)
state_router.on(`stateChangeCancelled`, context.save_then_leave_screen.navigation_over)
state_router.on(`stateError`, context.save_then_leave_screen.navigation_over)

state_router.on(`stateChangePrevented`, context.states_being_left.clear)
state_router.on(`stateChangeEnd`, context.states_being_left.clear)
state_router.on(`stateChangeError`, context.states_being_left.clear)
state_router.on(`stateError`, context.states_being_left.clear)

const router_error_display = create_router_error_display(document.body)

state_router.on(`stateChangeError`, router_error_display.show)
state_router.on(`stateError`, router_error_display.show)
state_router.on(`stateChangeEnd`, router_error_display.clear)

for_each(paths_and_states, (globbed_state) => {
	add_state({ ...globbed_state.export.asr_state, Component: globbed_state.export.default })
})

state_router.evaluateCurrentRoute(`login`)

if (import.meta.env?.DEV) {
	void import(`./dev_claude_code_comment/index.ts`)
}
