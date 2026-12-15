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
		--button_enabled_icon_color: var(--attention_red);
	}
</style>
