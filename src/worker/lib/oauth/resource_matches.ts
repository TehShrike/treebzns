const without_trailing_slash = (pathname: string): string => pathname.replace(/\/+$/, '')

export default (candidate: string, expected: string): boolean => {
	if (!URL.canParse(candidate) || !URL.canParse(expected)) return false
	const candidate_url = new URL(candidate)
	const expected_url = new URL(expected)
	return candidate_url.origin === expected_url.origin
		&& without_trailing_slash(candidate_url.pathname) === without_trailing_slash(expected_url.pathname)
		&& candidate_url.search === expected_url.search
		&& candidate_url.hash === ''
}
