import { some } from '#shared/array.ts'

const ALLOWED_REDIRECT_HOSTS: readonly string[] = ['claude.ai', 'claude.com', 'chatgpt.com']
const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]']

const is_loopback_url = (url: URL): boolean => url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname)

const is_allowed_https_url = (url: URL): boolean =>
	url.protocol === 'https:' && url.port === '' && ALLOWED_REDIRECT_HOSTS.includes(url.hostname)

export const is_allowed_redirect_uri = (uri: string): boolean => {
	if (!URL.canParse(uri) || uri.includes('#')) return false
	const url = new URL(uri)
	if (url.username !== '' || url.password !== '') return false
	return is_allowed_https_url(url) || is_loopback_url(url)
}

const loopback_uri_matches = (registered_url: URL, candidate_url: URL): boolean =>
	is_loopback_url(registered_url)
	&& registered_url.hostname === candidate_url.hostname
	&& registered_url.pathname === candidate_url.pathname
	&& registered_url.search === candidate_url.search

export const redirect_uri_matches = (registered_uris: readonly string[], candidate_uri: string): boolean => {
	if (!URL.canParse(candidate_uri)) return false
	const candidate_url = new URL(candidate_uri)

	return some(registered_uris, registered_uri =>
		registered_uri === candidate_uri
		|| (is_loopback_url(candidate_url) && URL.canParse(registered_uri) && loopback_uri_matches(new URL(registered_uri), candidate_url)))
}
