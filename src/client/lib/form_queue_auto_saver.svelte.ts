import form_saver, { type FormSaverOptions } from './form_saver.svelte.ts'
import make_save_queue from './save_queue.ts'
import on_interval from './on_interval.svelte.ts'
import { AUTOSAVE_MS } from './constants.ts'

const form_queue_auto_saver = <VALUES, RESULT>({ form, send, on_save, interval_ms = AUTOSAVE_MS }: FormSaverOptions<VALUES, RESULT> & {
	interval_ms?: number
}) => {
	const saver = form_saver({ form, send, on_save })
	const save_queue = make_save_queue(saver.save)

	on_interval(save_queue.save_if_not_already_saving, interval_ms)

	const on_submit = (event: SubmitEvent) => {
		event.preventDefault()
		save_queue.save().catch(() => {})
	}

	return {
		get saving() { return saver.saving },
		get needs_to_be_saved() { return form.needs_to_be_saved },
		save: save_queue.save,
		save_if_not_already_saving: save_queue.save_if_not_already_saving,
		on_submit,
	}
}

export type FormQueueAutoSaver = ReturnType<typeof form_queue_auto_saver>

export default form_queue_auto_saver
