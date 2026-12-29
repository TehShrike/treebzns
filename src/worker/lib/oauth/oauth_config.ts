export const SUPPORTED_SCOPES = ['query:read'] as const
export const DEFAULT_SCOPE = 'query:read'

export const AUTH_CODE_TTL_SECONDS = 300
export const ACCESS_TOKEN_TTL_SECONDS = 3600
export const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30
export const REFRESH_GRACE_WINDOW_SECONDS = 60

export const ALLOWED_CIMD_HOSTS: readonly string[] = ['claude.ai', 'chatgpt.com']
export const ALLOWED_REDIRECT_HOSTS: readonly string[] = ['claude.ai', 'claude.com', 'chatgpt.com']
export const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]']

export const mcp_path = '/mcp'

export const oauth_paths = {
	authorize: '/oauth/authorize',
	token: '/oauth/token',
	revoke: '/oauth/revoke',
	authorization_server_metadata: '/.well-known/oauth-authorization-server',
	protected_resource_metadata: '/.well-known/oauth-protected-resource',
	mcp_protected_resource_metadata: `/.well-known/oauth-protected-resource${mcp_path}`,
} as const

export const mcp_resource_url = (public_origin: string): string => `${public_origin}${mcp_path}`

const without_trailing_slash = (pathname: string): string => pathname.replace(/\/+$/, '')

export const resource_matches = (candidate: string, expected: string): boolean => {
	if (!URL.canParse(candidate) || !URL.canParse(expected)) return false
	const candidate_url = new URL(candidate)
	const expected_url = new URL(expected)
	return candidate_url.origin === expected_url.origin
		&& without_trailing_slash(candidate_url.pathname) === without_trailing_slash(expected_url.pathname)
		&& candidate_url.search === expected_url.search
		&& candidate_url.hash === ''
}
