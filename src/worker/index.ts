import { create_connection } from '#shared/mysql/connection.ts'
import make_mysql_helpers_object, { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import wrap_connection_with_query_logger from '#shared/mysql/query_logger.ts'
import { create_spaces_client } from '#shared/s3/spaces.ts'

import create_company from './bare_endpoints/create_company.ts'
import log_in from './bare_endpoints/log_in.ts'
import log_out from './bare_endpoints/log_out.ts'
import session from './bare_endpoints/session.ts'
import server_functions from './bare_endpoints/server_functions.ts'
import project_image_upload, { project_image_upload_route } from './bare_endpoints/project_image/project_image_upload.ts'
import project_image_file, { project_image_file_route } from './bare_endpoints/project_image/project_image_file.ts'
import make_oauth_routes from './bare_endpoints/oauth/oauth_routes.ts'
import mcp, { mcp_protected_resource } from './bare_endpoints/mcp.ts'
import mcp_path from '#shared/mcp_path.ts'
import type { WithMysql } from './lib/with_mysql.ts'
import { error_object_response } from './lib/response_helpers.ts'

const server_function_route_prefix = '/api/fn/'

const oauth_routes = make_oauth_routes(mcp_protected_resource)

const isolate_started_at = Date.now()
let isolate_request_count = 0

const run_with_connection = async <RESULT>(env: Env, fn: (connection: MysqlHelpersObject) => Promise<RESULT>): Promise<RESULT> => {
	const conn = await create_connection(env.HYPERDRIVE)
	try {
		const mysql = make_mysql_helpers_object(wrap_connection_with_query_logger(conn))
		return await fn(mysql)
	} finally {
		await conn.end()
	}
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const { pathname, method } = Object.assign(new URL(request.url), { method: request.method })
		isolate_request_count++
		console.log(`[isolate] request ${isolate_request_count}, isolate age ${Math.round((Date.now() - isolate_started_at) / 1000)}s, ${method} ${pathname}`)

		const with_mysql: WithMysql = fn => run_with_connection(env, fn)
		const public_origin = env.PUBLIC_ORIGIN

		const oauth_response = oauth_routes({ request, public_origin, with_mysql, fetch })
		if (oauth_response !== null) {
			return oauth_response
		} else if (pathname === mcp_path) {
			return mcp({ request, public_origin, with_mysql })
		}

		try {
			if (method === 'POST' && pathname === '/api/create_company') {
				return await run_with_connection(env, async mysql => create_company(request, mysql))
			} else if (method === 'POST' && pathname === '/api/log_in') {
				return await run_with_connection(env, async mysql => log_in(request, mysql))
			} else if (method === 'POST' && pathname === '/api/log_out') {
				return await run_with_connection(env, async mysql => log_out(request, mysql))
			} else if (method === 'GET' && pathname === '/api/session') {
				return await run_with_connection(env, async mysql => session(request, mysql))
			} else if (method === 'POST' && pathname.startsWith(server_function_route_prefix)) {
				return await run_with_connection(env, async mysql => server_functions(server_function_route_prefix, request, mysql))
			} else if (method === 'PUT' && project_image_upload_route.test(pathname)) {
				return await run_with_connection(env, async mysql => project_image_upload(request, mysql, create_spaces_client(env)))
			} else if (method === 'GET' && project_image_file_route.test(pathname)) {
				return await run_with_connection(env, async mysql => project_image_file(request, mysql, create_spaces_client(env)))
			}
		} catch (error) {
			console.error(error)
			return error_object_response({ error })
		}

		return env.ASSETS.fetch(request)
	},
} satisfies ExportedHandler<Env>
