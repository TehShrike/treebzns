import { mount, unmount } from 'svelte'
import RouterError from '../RouterError.svelte'

export const create_router_error_display = (target: Element) => {
	let router_error: ReturnType<typeof mount> | null = null

	const clear = () => {
		if (router_error !== null) {
			void unmount(router_error)
			router_error = null
		}
	}

	const show = (error: unknown) => {
		clear()
		router_error = mount(RouterError, { target, props: { error } })
	}

	return { show, clear }
}
