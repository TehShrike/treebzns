<script lang="ts">
	import type { Snippet } from 'svelte'
	import WindowCard from '#component/WindowCard.svelte'
	import WorkItem from './WorkItem.svelte'
	import type { LineItemForm } from '../line_item_form.svelte.ts'
	import type { WorkItemForm } from '../work_item_form.svelte.ts'
	import type { WorkTypeRow } from '#lib/generic_queries/work_type.ts'
	import type { EquipmentRow } from '#lib/generic_queries/equipment.ts'

	const { line_item, first_time_estimating, work_types, equipment, work_item_ids_in_use, open_line_item, photos }: {
		line_item: LineItemForm
		first_time_estimating: boolean
		work_types: readonly WorkTypeRow[]
		equipment: readonly EquipmentRow[]
		work_item_ids_in_use: ReadonlySet<bigint>
		open_line_item?: () => void
		photos?: Snippet
	} = $props()

	let added_work_item = $state.raw<WorkItemForm | null>(null)

	const add_work_item = (event: Event & { currentTarget: HTMLSelectElement }) => {
		const select = event.currentTarget
		added_work_item = line_item.add_work_item(BigInt(select.value))
		select.value = ``
	}
</script>

<WindowCard title={line_item.record.form_values.title} on_title_click={open_line_item}>
	<div class="body">
		<div class="wrap_row">
			<label class="size_wide">
				Title
				<input
					type="text"
					maxlength="200"
					autocomplete="off"
					data-1p-ignore
					data-style-as-unsaved={first_time_estimating || line_item.record.value_needs_to_be_saved(`title`)}
					bind:value={line_item.record.form_values.title}
				>
			</label>
			<label class="optional">
				<input
					type="checkbox"
					data-style-as-unsaved={first_time_estimating || line_item.record.value_needs_to_be_saved(`client_optional`)}
					bind:checked={line_item.record.form_values.client_optional}
				>
				Optional
			</label>
		</div>

		{@render photos?.()}

		<div class="work_items">
			{#each line_item.work_items as work_item (work_item.stable_record_identifier)}
				<WorkItem
					{work_item}
					{first_time_estimating}
					{work_types}
					{equipment}
					is_in_use={work_item.db_id !== null && work_item_ids_in_use.has(work_item.db_id)}
					autofocus={work_item === added_work_item}
					remove={() => line_item.remove_work_item(work_item)}
				/>
				<hr>
			{/each}
			<div class="wrap_row">
				<label>
					Type
					<select aria-label="New work item" onchange={add_work_item}>
						<option value="" disabled hidden selected>New work item</option>
						{#each work_types as { work_type_id, name } (work_type_id)}
							<option value={work_type_id.toString()}>{name}</option>
						{/each}
					</select>
				</label>
			</div>
		</div>

		<div class="price">Line item price ${line_item.price.toString()}</div>
	</div>
</WindowCard>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--gap_unit);
	}

	.optional {
		display: flex;
		align-items: center;
		gap: var(--gap_half);
		min-height: var(--input-height);
	}

	.work_items {
		display: flex;
		flex-direction: column;
		gap: var(--gap_unit);
		width: 100%;
	}

	.price {
		font-weight: bold;
		font-variant-numeric: tabular-nums;
	}
</style>
