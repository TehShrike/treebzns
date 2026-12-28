<script lang="ts">
	import type { StatusBar } from '#lib/status_bar.svelte.ts'

	const { status_bar }: { status_bar: StatusBar } = $props()
</script>

{#if status_bar.message !== null || status_bar.error_message !== null}
	<div class="status-bar">
		<p class="status-bar-field" role="status">{status_bar.message}</p>
		<p class="status-bar-field error" role="alert">{status_bar.error_message}</p>
	</div>
{/if}

<style>
	.status-bar {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
		margin: 0;
		padding: 1px;
		background: var(--surface);
	}

	.status-bar-field {
		white-space: normal;
		overflow: visible;
		overflow-wrap: anywhere;
	}

	.error {
		color: var(--attention_red);
	}
</style>
