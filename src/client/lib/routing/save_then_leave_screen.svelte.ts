import type { StatusBar } from '#lib/status_bar.svelte.ts'

export const create_save_then_leave_screen = (status_bar: Pick<StatusBar, 'show_error'>) => {
	let current_run = $state.raw<symbol | null>(null)
	let leaving = $state(false)

	const navigation_over = () => {
		current_run = null
		leaving = false
	}

	const navigation_started = () => {
		if (!leaving) {
			current_run = null
		}
	}

	const run = async (save: () => Promise<unknown>, leave: () => void): Promise<void> => {
		if (current_run !== null) {
			return
		}

		const this_run = Symbol()
		current_run = this_run
		try {
			await save()
			if (current_run === this_run) {
				leaving = true
				leave()
			}
		} catch (error) {
			if (current_run === this_run) {
				navigation_over()
			}
			status_bar.show_error(error)
		}
	}

	return {
		get running() { return current_run !== null },
		get leaving() { return leaving },
		run,
		navigation_started,
		navigation_over,
	}
}

export type SaveThenLeaveScreen = ReturnType<typeof create_save_then_leave_screen>
