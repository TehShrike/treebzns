<script lang="ts">
	import error_message from '#lib/error_message.ts'

	const { error }: { error: unknown } = $props()

	const title_id = $props.id()
	const stack = $derived(error instanceof Error ? error.stack : undefined)
</script>

<dialog class="window" aria-labelledby={title_id} {@attach dialog => dialog.showModal()}>
	<div class="title-bar" id={title_id}>Error</div>
	<div class="window-body">
		<p>{error_message(error)}</p>
		{#if stack}
			<pre>{stack}</pre>
		{/if}
		<form method="dialog" class="flex_row">
			<button type="button" onclick={() => location.reload()}>Reload</button>
			<button>Close</button>
		</form>
	</div>
</dialog>

<style>
	dialog {
		border: none;
	}

	dialog[open] {
		display: flex;
		flex-direction: column;
	}

	.window-body {
		display: flex;
		flex-direction: column;
		gap: var(--gap_unit);
		min-height: 0;
		padding: var(--gap_unit);
	}

	p {
		overflow-wrap: anywhere;
	}

	pre {
		min-height: 0;
		overflow: auto;
	}
</style>
