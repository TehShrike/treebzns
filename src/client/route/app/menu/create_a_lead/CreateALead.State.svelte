<script module lang="ts">
	import { state_type, type StateResolve } from '#lib/routing/client_type.ts'
	import AppScreen from '#component/AppScreen.svelte'
	import ClientSelector from './ClientSelector.svelte'
	import AddressSelector from './AddressSelector.svelte'
	import BillingAddressSelector from './BillingAddressSelector.svelte'
	import ContactSelector from './ContactSelector.svelte'
	import ProjectSelector, { in_estimator_order } from './ProjectSelector.svelte'
	import make_lead_form from './lead_form.svelte.ts'
	import form_saver from '#lib/form_saver.svelte.ts'
	import show_save_status from '#lib/show_save_status.ts'
	import { select_tax_rates } from '#lib/generic_queries/tax_rate.ts'
	import { select_employees } from '#lib/generic_queries/employee.ts'
	import { select_lead_sources } from '#lib/generic_queries/lead_source.ts'
	import { untrack } from 'svelte'

	export const asr_state = state_type({
		name: `app.menu.create_a_lead`,
		route: `/create_a_lead`,
		resolve: async ({ client_cache, query, server, status_bar, save_then_leave_screen }) => {
			const [tax_rates, employees, lead_sources] = await Promise.all([
				select_tax_rates(query),
				select_employees(query),
				select_lead_sources(query),
				client_cache.been_fetched_at_least_once,
			])

			return {
				client_cache,
				server,
				status_bar,
				save_then_leave_screen,
				tax_rates,
				employees,
				lead_sources,
			}
		},
	})

	type Resolved = StateResolve<typeof asr_state>
</script>

<script lang="ts">
	const { client_cache, server, status_bar, save_then_leave_screen, tax_rates, employees, lead_sources, asr }: Resolved & { asr: StateAsr } = $props()

	const lead = make_lead_form(untrack(() => in_estimator_order(employees)[0]?.employee_id ?? null))

	const saver = untrack(() => form_saver({
		form: lead,
		send: async values => {
			const result = await server.create_lead(values)
			client_cache.refresh()
			return result
		},
		on_save: show_save_status(status_bar),
	}))

	const go_home = () => { asr.go(`app.menu.home`) }

	const on_submit = (event: SubmitEvent) => {
		event.preventDefault()
		void save_then_leave_screen.run(saver.save, go_home)
	}
</script>

<AppScreen>
	<h1>Create a lead</h1>

	<form onsubmit={on_submit}>
		<ClientSelector {client_cache} {tax_rates} {lead} />

		<AddressSelector
			client={lead.client}
			client_addresses={lead.selected_client?.client_addresses ?? []}
			address={lead.address}
			bind:billing_address={lead.billing_address}
		/>

		{#if lead.billing_address}
			<BillingAddressSelector bind:billing_address={lead.billing_address} />
		{/if}

		<ContactSelector
			client={lead.client}
			client_contacts={lead.selected_client?.client_contacts ?? []}
			contact={lead.contact}
		/>

		<ProjectSelector bind:project={lead.project} bind:availability={lead.availability} {lead_sources} {employees} />

		<div class="footer">
			<button type="button" onclick={go_home}>Cancel</button>
			<button type="submit" class="default">Create the lead</button>
		</div>
	</form>
</AppScreen>

<style>
	.footer {
		display: flex;
		justify-content: flex-end;
		gap: var(--gap_half);
	}
</style>
