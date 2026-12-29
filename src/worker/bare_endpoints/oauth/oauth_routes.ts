import { response } from '#lib/response_helpers.ts'
import type { WithMysql } from '#lib/with_mysql.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'
import { authorize_error_response, show_authorize_page, submit_authorize_page } from './authorize.ts'
import { authorization_server_metadata, protected_resource_metadata } from './metadata.ts'
import oauth_error_response from './oauth_error_response.ts'
import oauth_paths from './oauth_paths.ts'
import { resource_metadata_path, type ProtectedResource } from './protected_resource.ts'
import revoke from './revoke.ts'
import token from './token.ts'

type Argument = {
	request: Request
	public_origin: string
	with_mysql: WithMysql
	fetch: typeof globalThis.fetch
}

type Handler = (arg: Argument) => Response | Promise<Response>

type Route = {
	methods: Record<string, Handler>
	server_error_response: () => Response
}

const cors_route = (methods: Record<string, Handler>): Route => ({
	methods: {
		...methods,
		OPTIONS: () => response({ status: 204, headers: oauth_cors_headers }),
	},
	server_error_response: () => oauth_error_response({ error: 'server_error', error_description: 'Internal server error', status: 500 }),
})

const make_routes = (protected_resource: ProtectedResource) => {
	const resource_metadata_route = cors_route({ GET: ({ public_origin }) => protected_resource_metadata(public_origin, protected_resource) })

	return new Map<string, Route>([
		[oauth_paths.protected_resource_metadata, resource_metadata_route],
		[resource_metadata_path(protected_resource), resource_metadata_route],
		[oauth_paths.authorization_server_metadata, cors_route({ GET: ({ public_origin }) => authorization_server_metadata(public_origin, protected_resource) })],
		[oauth_paths.token, cors_route({ POST: ({ request, with_mysql }) => with_mysql(mysql => token({ request, mysql })) })],
		[oauth_paths.revoke, cors_route({ POST: ({ request, with_mysql }) => with_mysql(mysql => revoke({ request, mysql })) })],
		[oauth_paths.authorize, {
			methods: {
				GET: ({ with_mysql, ...arg }) => with_mysql(mysql => show_authorize_page({ ...arg, mysql, protected_resource })),
				POST: ({ with_mysql, ...arg }) => with_mysql(mysql => submit_authorize_page({ ...arg, mysql, protected_resource })),
			},
			server_error_response: () => authorize_error_response('Internal server error', 500),
		}],
	])
}

const respond = async ({ methods, server_error_response }: Route, arg: Argument): Promise<Response> => {
	const handler = Object.hasOwn(methods, arg.request.method) ? methods[arg.request.method] : undefined
	if (handler === undefined) {
		return response({ status: 405, headers: { Allow: Object.keys(methods).join(', ') } })
	}

	try {
		return await handler(arg)
	} catch (error) {
		console.error(error)
		return server_error_response()
	}
}

export default (protected_resource: ProtectedResource) => {
	const routes = make_routes(protected_resource)

	return (arg: Argument): Promise<Response> | null => {
		const route = routes.get(new URL(arg.request.url).pathname)
		return route === undefined ? null : respond(route, arg)
	}
}
