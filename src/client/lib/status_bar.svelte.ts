import error_message from './error_message.ts'

export const create_status_bar = () => {
	let shown_message = $state<string | null>(null)
	let shown_error_message = $state<string | null>(null)

	const show_message = (text: string) => { shown_message = text }

	const show_error = (error: unknown) => { shown_error_message = error_message(error) }

	const show_promise = (promise: Promise<string>, pending_message?: string) => {
		if (pending_message !== undefined) {
			show_message(pending_message)
		}

		promise.then(
			text => {
				show_message(text)
				shown_error_message = null
			},
			(error: unknown) => {
				if (shown_message === pending_message) {
					shown_message = null
				}
				show_error(error)
			},
		)
	}

	const clear = () => {
		shown_message = null
		shown_error_message = null
	}

	return {
		get message() { return shown_message },
		get error_message() { return shown_error_message },
		show_message,
		show_error,
		show_promise,
		clear,
	}
}

export type StatusBar = ReturnType<typeof create_status_bar>
