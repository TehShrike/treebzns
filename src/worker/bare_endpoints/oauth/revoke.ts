import { response } from '#lib/response_helpers.ts'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'
import revoke_oauth_token from '#lib/oauth/revoke_oauth_token.ts'
import { no_store_headers } from './oauth_error_response.ts'
import read_form_params from './read_form_params.ts'

type Argument = {
	request: Request
	mysql: MysqlHelpersObject
}

export default async ({ request, mysql }: Argument): Promise<Response> => {
	const params = await read_form_params(request)
	const token = params?.get('token') ?? null

	if (params !== null && token !== null) {
		await revoke_oauth_token({ token, oauth_client_id: params.get('client_id') }, mysql)
	}

	return response({ status: 200, headers: { ...oauth_cors_headers, ...no_store_headers } })
}
