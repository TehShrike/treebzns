const autosave_timer = ({ seconds, autosave }: {
	seconds: number
	autosave: () => void
}) => {
	$effect(() => {
		const interval = setInterval(autosave, seconds * 1000)
		return () => { clearInterval(interval) }
	})
}

export default autosave_timer
