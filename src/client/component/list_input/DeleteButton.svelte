<script lang="ts">
	import TrashCanIcon from '#component/icon/TrashCanIcon.svelte'

	const { onclick, disabled = false, label = `Delete`, title }: {
		onclick: () => void
		disabled?: boolean
		label?: string
		title?: string | undefined
	} = $props()
</script>

<button type="button" aria-label={label} {title} {onclick} {disabled}><TrashCanIcon /></button>

<style>
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		min-height: 0;
		border: none;
		box-shadow: none;
		background: transparent;
		color: inherit;
		text-shadow: none;
		font-size: 1.25em;
		line-height: inherit;
		cursor: pointer;
	}

	button:disabled {
		opacity: 0.3;
		cursor: default;
	}

	button:not(:disabled):is(:hover, :focus) {
		background: var(--surface);
		box-shadow: var(--border-raised-outer), var(--border-raised-inner);
	}
</style>
