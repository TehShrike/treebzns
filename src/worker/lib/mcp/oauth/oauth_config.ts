export const SUPPORTED_SCOPES = ['query:read'] as const
export const DEFAULT_SCOPE = 'query:read'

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
