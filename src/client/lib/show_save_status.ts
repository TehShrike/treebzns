import { Temporal } from '@js-temporal/polyfill'
import type { StatusBar } from './status_bar.svelte.ts'

const saved_message = () => `Saved at ${ Temporal.Now.plainTimeISO().toString({ smallestUnit: `minute` }) }`

const show_save_status = (status_bar: Pick<StatusBar, 'show_promise'>) => (saved: Promise<unknown>): void => {
	status_bar.show_promise(saved.then(saved_message), `Saving…`)
}

export default show_save_status
