<script module lang="ts">
	import { state_type, type StateResolve } from '#lib/routing/client_type.ts'
	import { select_project } from '#lib/generic_queries/project.ts'
	import { validate_estimate_params } from './estimate_params.ts'

	export const asr_state = state_type({
		name: `app.estimate`,
		route: `/estimate/:project_id`,
		default_child: `overview`,
		param_validator: validate_estimate_params,
		resolve: async ({ query, photo_upload_queue, states_being_left }, { project_id }) => ({
			project: Object.freeze(await select_project(query, project_id)),
			photo_upload_queue,
			states_being_left,
		}),
	})
</script>

<script lang="ts">
	import { onDestroy } from 'svelte'

	const { photo_upload_queue, states_being_left }: StateResolve<typeof asr_state> = $props()

	onDestroy(() => {
		photo_upload_queue.clear_uploaded_etags()
	})
</script>

<div class="estimate">
	<uiView inert={states_being_left.includes_child_of(asr_state.name)}></uiView>
	<div class="upload_status" style="--progress: {photo_upload_queue.progress_percent}%">
		{#if photo_upload_queue.queued_count > 0}
			<span class="count">{photo_upload_queue.queued_count}</span>
		{/if}
	</div>
</div>

<style>
	.estimate {
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--status_bar_height));
	}

	uiView {
		display: flex;
		flex-direction: column;
		flex-grow: 1;
		min-height: 0;
	}

	.upload_status {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		flex-shrink: 0;
		height: 10px;
		padding: 0 3px;
		box-sizing: border-box;
		background: linear-gradient(to right, var(--primary_color_dark) var(--progress), var(--surface) var(--progress));
	}

	.count {
		font-size: 8px;
		line-height: 1;
		color: var(--white);
		mix-blend-mode: difference;
	}
</style>
