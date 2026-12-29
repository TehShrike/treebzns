import { every } from '#shared/array.ts'

const ALLOWED_CIMD_HOSTS: readonly string[] = ['claude.ai', 'chatgpt.com']
const MAX_CLIENT_ID_LENGTH = 500
const MAX_CLIENT_NAME_LENGTH = 200
const MAX_DOCUMENT_BYTES = 64 * 1024
const FETCH_TIMEOUT_MS = 5000

export type CimdClient = {
	oauth_client_id: string
	oauth_client_name: string
	redirect_uris: string[]
}

export type CimdClientResult = {
	ok: true
	client: CimdClient
} | {
	ok: false
	message: string
}

const failure = (message: string): CimdClientResult => ({ ok: false, message })

export const is_valid_oauth_client_id = (oauth_client_id: string): boolean => {
	if (oauth_client_id.length > MAX_CLIENT_ID_LENGTH || !URL.canParse(oauth_client_id)) return false
	const url = new URL(oauth_client_id)
	return url.protocol === 'https:'
		&& ALLOWED_CIMD_HOSTS.includes(url.hostname)
		&& url.port === ''
		&& url.username === ''
		&& url.password === ''
		&& url.pathname !== '/'
		&& !oauth_client_id.includes('#')
		// The URL parser resolves dot-segments, so an oauth_client_id that contains any no longer equals its parsed form.
		&& url.href === oauth_client_id
}

const read_text_up_to = async (response: Response, max_bytes: number): Promise<string | null> => {
	if (response.body === null) return ''
	const reader = response.body.getReader()
	const decoder = new TextDecoder()
	let text = ''
	let bytes_read = 0

	while (true) {
		const { done, value } = await reader.read()
		if (done) return text + decoder.decode()
		bytes_read += value.byteLength
		if (bytes_read > max_bytes) {
			await reader.cancel()
			return null
		}
		text += decoder.decode(value, { stream: true })
	}
}

const parse_json_object = (text: string): Record<string, unknown> | null => {
	try {
		const parsed: unknown = JSON.parse(text)
		return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
			? parsed as Record<string, unknown>
			: null
	} catch {
		return null
	}
}

const is_string = (value: unknown): value is string => typeof value === 'string'

const is_public_client = (document: Record<string, unknown>): boolean => {
	const supported_methods = document.token_endpoint_auth_methods_supported
	if (Array.isArray(supported_methods) && supported_methods.includes('none')) return true
	return document.token_endpoint_auth_method === undefined || document.token_endpoint_auth_method === 'none'
}

export default async (oauth_client_id: string, fetch: typeof globalThis.fetch): Promise<CimdClientResult> => {
	if (!is_valid_oauth_client_id(oauth_client_id)) {
		return failure(`client_id must be an https URL of a client metadata document on one of these hosts: ${ALLOWED_CIMD_HOSTS.join(', ')}`)
	}

	let response: Response
	try {
		response = await fetch(oauth_client_id, {
			headers: { Accept: 'application/json' },
			redirect: 'manual',
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		})
	} catch {
		return failure('The client metadata document could not be fetched')
	}

	if (response.status !== 200) {
		return failure(`The client metadata document request returned status ${response.status}`)
	}

	const text = await read_text_up_to(response, MAX_DOCUMENT_BYTES).catch(() => null)
	if (text === null) return failure('The client metadata document could not be read or is too large')

	const document = parse_json_object(text)
	if (document === null) return failure('The client metadata document is not a JSON object')

	if (document.client_id !== oauth_client_id) {
		return failure('The client_id in the client metadata document does not match the requested client_id')
	}

	const { redirect_uris } = document
	if (!Array.isArray(redirect_uris) || redirect_uris.length === 0 || !every(redirect_uris, is_string)) {
		return failure('The client metadata document must list at least one redirect URI')
	}

	if (!is_public_client(document)) {
		return failure('The client must support the "none" token endpoint auth method')
	}

	return {
		ok: true,
		client: {
			oauth_client_id,
			oauth_client_name: is_string(document.client_name) && document.client_name !== ''
				? document.client_name.slice(0, MAX_CLIENT_NAME_LENGTH)
				: new URL(oauth_client_id).hostname,
			redirect_uris,
		},
	}
}
