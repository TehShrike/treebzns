import type { SaveThenLeaveScreen } from './save_then_leave_screen.svelte.ts'
import type { FormQueueAutoSaver } from '#lib/form_queue_auto_saver.svelte.ts'

const can_leave_when_saved = ({ saver, save_then_leave_screen }: {
	saver: Pick<FormQueueAutoSaver, 'needs_to_be_saved' | 'save'>
	save_then_leave_screen: Pick<SaveThenLeaveScreen, 'leaving' | 'run'>
}) => (leave: () => void): boolean => {
	if (!saver.needs_to_be_saved || save_then_leave_screen.leaving) {
		return true
	}

	void save_then_leave_screen.run(saver.save, leave)
	return false
}

export default can_leave_when_saved
