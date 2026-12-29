import oauth_paths from './oauth_paths.ts'

export type ProtectedResource = {
	path: string
	scope_descriptions: Record<string, string>
	default_scope: string
}

export const resource_url = (public_origin: string, { path }: ProtectedResource): string => `${public_origin}${path}`

export const resource_metadata_path = ({ path }: ProtectedResource): string => `${oauth_paths.protected_resource_metadata}${path}`
