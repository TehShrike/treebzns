import form_saver, { type FormSaverOptions } from '#lib/form_saver.svelte.ts'
import make_save_queue from '#lib/save_queue.ts'
import on_interval from '#lib/on_interval.svelte.ts'
import { AUTOSAVE_MS } from '#lib/constants.ts'

const form_queue_auto_saver = <VALUES, RESULT>({ form, send, interval_ms = AUTOSAVE_MS }: FormSaverOptions<VALUES, RESULT> & {
	interval_ms?: number
}) => {
	const saver = form_saver({ form, send })
	const save_queue = make_save_queue(saver.save)

	on_interval(save_queue.save_if_not_already_saving, interval_ms)

	const on_submit = (event: SubmitEvent) => {
		event.preventDefault()
		void save_queue.save()
	}

	return {
		get error_message() { return saver.error_message },
		get saving() { return saver.saving },
		save: save_queue.save,
		save_if_not_already_saving: save_queue.save_if_not_already_saving,
		on_submit,
	}
}

export type FormQueueAutoSaver = ReturnType<typeof form_queue_auto_saver>

export default form_queue_auto_saver
