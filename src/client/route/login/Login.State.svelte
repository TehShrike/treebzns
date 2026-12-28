<script module lang="ts">
	import { state_type, type StateResolve } from '#lib/routing/client_type.ts'
	import redirect_resolve_to from '#lib/routing/redirect_resolve_to.ts'

	const redirect_to_state = 'app'

	export const asr_state = state_type({
		name: `login`,
		route: `/login`,
		async resolve({ session }) {
			const session_response = await session.get()

			if (session_response.logged_in) {
				redirect_resolve_to({ name: redirect_to_state })
			}

			return { session }
		}
	})
</script>

<script lang="ts">
	import f3tch from '#shared/f3tch.ts'

	let {
		asr,
		session,
	}: StateResolve<typeof asr_state> & {
		asr: StateAsr
	} = $props()

	let email_or_login_name = $state(``)
	let password = $state(``)
	let result = $state<{ type: 'success' | 'error'; text: string } | null>(null)

	const submit = async (e: SubmitEvent) => {
		e.preventDefault()
		try {
			await f3tch(`/api/log_in`, {
				method: `POST`,
				body: { email_or_login_name, password },
			})
			result = { type: `success`, text: `Logged in!` }
			session.clear()
			asr.go(redirect_to_state)
		} catch (err: any) {
			const message = err?.body?.message ?? err?.message ?? `Something went wrong`
			result = { type: `error`, text: `Error: ${message}` }
		}
	}
</script>

<div class="login">
	<h1>Log in</h1>
	<form onsubmit={submit}>
		<label>Email/login name
			<input type="text" bind:value={email_or_login_name} required>
		</label>
		<label>Password
			<input type="password" bind:value={password} required>
		</label>
		<button type="submit">Log in</button>
	</form>
	{#if result}
		<div class="result {result.type}">{result.text}</div>
	{/if}
</div>

<style>
	.login {
		display: flex;
		flex-direction: column;
		gap: var(--gap_unit);
		max-width: 480px;
		margin: 4rem auto;
		padding: 0 1rem;
	}

	.result {
		padding: 0.75rem;
		border-radius: 4px;
	}

	.result.success {
		background: #d4edda;
		color: #155724;
	}

	.result.error {
		background: #f8d7da;
		color: #721c24;
	}
</style>
