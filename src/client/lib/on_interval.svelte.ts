const on_interval = (callback: () => void, interval_ms: number) => {
	$effect(() => {
		const interval = setInterval(callback, interval_ms)
		return () => { clearInterval(interval) }
	})
}

export default on_interval
