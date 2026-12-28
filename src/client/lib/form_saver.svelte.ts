export type FormSaverOptions<VALUES, RESULT> = {
	form: { start_save: () => { values: VALUES, commit: (result: RESULT) => void, discard: () => void }, needs_to_be_saved: boolean }
	send: (values: VALUES) => Promise<RESULT>
	on_save: (saved: Promise<unknown>) => void
}

const form_saver = <VALUES, RESULT>({ form, send, on_save }: FormSaverOptions<VALUES, RESULT>) => {
	let saving = $state(false)

	const run_save = async () => {
		saving = true
		try {
			const pending = form.start_save()
			const result = await send(pending.values).catch((err: unknown) => {
				pending.discard()
				throw err
			})
			pending.commit(result)
		} finally {
			saving = false
		}
	}

	const save = (): Promise<void> => {
		if (!form.needs_to_be_saved) {
			return Promise.resolve()
		}

		const saved = run_save()
		on_save(saved)
		return saved
	}

	const on_submit = (event: SubmitEvent) => {
		event.preventDefault()
		save().catch(() => {})
	}

	return {
		get saving() { return saving },
		save,
		on_submit,
	}
}

export type FormSaver = ReturnType<typeof form_saver>

export default form_saver
