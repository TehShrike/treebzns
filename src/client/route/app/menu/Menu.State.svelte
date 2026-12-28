<script module lang="ts">
	import { state_type, type StateResolve } from '#lib/routing/client_type.ts'

	export const asr_state = state_type({
		name: `app.menu`,
		route: ``,
		default_child: 'home',
		resolve: async ({ states_being_left }) => ({ states_being_left }),
	})
</script>

<script lang="ts">
	import AppMenu from './AppMenu.svelte'

	let { states_being_left, asr }: StateResolve<typeof asr_state> & { asr: StateAsr } = $props()
</script>

<div class="menu-layout">
	<AppMenu {asr} />
	<uiView inert={states_being_left.includes_child_of(asr_state.name)}></uiView>
</div>

<style>
	.menu-layout {
		display: flex;
		flex-direction: row;
		flex-grow: 1;
	}

	uiView {
		flex-grow: 1;
	}

	@media (max-width: 800px) {
		.menu-layout {
			flex-direction: column;
		}
	}
</style>
