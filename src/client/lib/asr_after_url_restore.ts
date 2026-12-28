// This module can be removed after the fix in https://github.com/TehShrike/abstract-state-router/issues/176

type StateRouterEvents = {
	on(event: 'stateChangePrevented', callback: () => void): void
	on(event: 'stateChangeEnd', callback: () => void): void
}

export const create_asr_after_url_restore = (state_router: StateRouterEvents) => {
	let restoring_url = false
	let waiting_callback: (() => void) | null = null

	state_router.on(`stateChangePrevented`, () => { restoring_url = true })

	state_router.on(`stateChangeEnd`, () => {
		const callback = waiting_callback
		restoring_url = false
		waiting_callback = null
		callback?.()
	})

	return (callback: () => void) => {
		if (restoring_url) {
			waiting_callback = callback
		} else {
			callback()
		}
	}
}
