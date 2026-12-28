<script module lang="ts">
	import { state_type, type StateResolve } from '#lib/routing/client_type.ts'
	import AppScreen from '#component/AppScreen.svelte'

	export const asr_state = state_type({
		name: `app.menu.projects`,
		route: `/projects`,
		default_child: `lead`,
		resolve: async ({ states_being_left }) => ({ states_being_left }),
	})

	const tabs = [
		{ state_name: `app.menu.projects.lead`, label: `Lead` },
		{ state_name: `app.menu.projects.proposal`, label: `Proposal` },
	] as const
</script>

<script lang="ts">
	const { states_being_left, asr }: StateResolve<typeof asr_state> & { asr: StateAsr } = $props()
</script>

<AppScreen>
	<h1>Projects</h1>

	<div class="tab_control">
		<menu role="tablist">
			{#each tabs as tab (tab.state_name)}
				<li role="tab" aria-selected={asr.stateIsActive(tab.state_name)}>
					<a href={asr.makePath(tab.state_name)}>{tab.label}</a>
				</li>
			{/each}
		</menu>
		<div class="window" role="tabpanel">
			<div class="window-body">
				<uiView inert={states_being_left.includes_child_of(asr_state.name)}></uiView>
			</div>
		</div>
	</div>
</AppScreen>

<style>
	.tab_control {
		display: flex;
		flex-direction: column;
	}
</style>
