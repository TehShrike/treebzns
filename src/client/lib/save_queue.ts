const ignore_rejection = () => {}

const make_save_queue = (run_save: () => Promise<void>) => {
	let save_in_flight = false
	let queued_save: Promise<void> | null = null
	let last_save: Promise<void> = Promise.resolve()

	const start_queued_save = () => {
		queued_save = null
		save_in_flight = true
		return run_save()
	}

	const finish_save = () => { save_in_flight = false }

	const save = () => {
		if (queued_save === null) {
			queued_save = last_save.then(start_queued_save, start_queued_save).finally(finish_save)
			last_save = queued_save
		}
		return queued_save
	}

	const save_if_not_already_saving = () => {
		if (!save_in_flight && queued_save === null) {
			save().catch(ignore_rejection)
		}
	}

	return { save, save_if_not_already_saving }
}

export type SaveQueue = ReturnType<typeof make_save_queue>

export default make_save_queue
