export default {
	authorize: '/oauth/authorize',
	token: '/oauth/token',
	revoke: '/oauth/revoke',
	authorization_server_metadata: '/.well-known/oauth-authorization-server',
	protected_resource_metadata: '/.well-known/oauth-protected-resource',
} as const
