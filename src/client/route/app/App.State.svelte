<script module lang="ts">
	import { state_type, type StateResolve } from '#lib/routing/client_type.ts'
	import redirect_resolve_to from '#lib/routing/redirect_resolve_to.ts'

	export const asr_state = state_type({
		name: `app`,
		route: `/app`,
		default_child: 'menu',
		resolve: async ({ session, client_cache, status_bar, save_then_leave_screen, states_being_left }) => {
			const session_response = await session.get()

			if (!session_response.logged_in) {
				redirect_resolve_to({ name: 'login' })
			}

			client_cache.start()

			return {
				session: session_response,
				status_bar,
				save_then_leave_screen,
				states_being_left,
			}
		},
	})
</script>

<script lang="ts">
	import StatusBar from './StatusBar.svelte'
	import { hex_to_rgb, rgb_to_hex, contrast_color } from '#shared/color.ts'

	let { session, status_bar, save_then_leave_screen, states_being_left }: StateResolve<typeof asr_state> = $props()

	let status_bar_height = $state(0)

	const brand_color = $derived(session.company.brand_color)
	const brand_foreground_color = $derived(rgb_to_hex(contrast_color(hex_to_rgb(brand_color))))
</script>

<div class="app" style="--brand-color: {brand_color}; --brand_foreground_color: {brand_foreground_color}; --status_bar_height: {status_bar_height}px">
	<uiView inert={save_then_leave_screen.running || states_being_left.includes_child_of(asr_state.name)} data-dim={save_then_leave_screen.running}></uiView>
	<div class="status_bar" bind:clientHeight={status_bar_height}>
		<StatusBar {status_bar} />
	</div>
</div>

<style>
	.app {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		box-sizing: border-box;
		padding-bottom: var(--status_bar_height);
	}

	uiView {
		display: flex;
		flex-direction: column;
		flex-grow: 1;
	}

	uiView[data-dim="true"] {
		opacity: 0.5;
	}

	.status_bar {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
	}
</style>
