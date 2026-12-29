import { json_response } from '#lib/response_helpers.ts'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import exchange_authorization_code from '#lib/oauth/exchange_authorization_code.ts'
import type { GrantResult } from '#lib/oauth/issue_oauth_token.ts'
import oauth_cors_headers from '#lib/mcp/oauth/oauth_cors_headers.ts'
import refresh_oauth_token from '#lib/oauth/refresh_oauth_token.ts'
import oauth_error_response, { no_store_headers } from './oauth_error_response.ts'
import read_form_params from './read_form_params.ts'

const code_verifier_pattern = /^[A-Za-z0-9\-._~]{43,128}$/

type GrantOutcome = GrantResult | { invalid_request: string }

const authorization_code_grant = async (params: URLSearchParams, mysql: MysqlHelpersObject): Promise<GrantOutcome> => {
	const code = params.get('code')
	const oauth_client_id = params.get('client_id')
	const redirect_uri = params.get('redirect_uri')
	const code_verifier = params.get('code_verifier')

	if (code === null) return { invalid_request: 'code is required' }
	if (oauth_client_id === null) return { invalid_request: 'client_id is required' }
	if (redirect_uri === null) return { invalid_request: 'redirect_uri is required' }
	if (code_verifier === null || !code_verifier_pattern.test(code_verifier)) {
		return { invalid_request: 'code_verifier must be 43 to 128 unreserved characters' }
	}

	return exchange_authorization_code({ code, oauth_client_id, redirect_uri, code_verifier, resource: params.get('resource') }, mysql)
}

const refresh_token_grant = async (params: URLSearchParams, mysql: MysqlHelpersObject): Promise<GrantOutcome> => {
	const refresh_token = params.get('refresh_token')
	const oauth_client_id = params.get('client_id')

	if (refresh_token === null) return { invalid_request: 'refresh_token is required' }
	if (oauth_client_id === null) return { invalid_request: 'client_id is required' }

	return refresh_oauth_token({ refresh_token, oauth_client_id, resource: params.get('resource') }, mysql)
}

const grants = new Map<string, (params: URLSearchParams, mysql: MysqlHelpersObject) => Promise<GrantOutcome>>([
	['authorization_code', authorization_code_grant],
	['refresh_token', refresh_token_grant],
])

type Argument = {
	request: Request
	mysql: MysqlHelpersObject
}

export default async ({ request, mysql }: Argument): Promise<Response> => {
	const params = await read_form_params(request)
	if (params === null) {
		return oauth_error_response({ error: 'invalid_request', error_description: 'The request body must be application/x-www-form-urlencoded' })
	}

	const grant = grants.get(params.get('grant_type') ?? '')
	if (grant === undefined) {
		return oauth_error_response({ error: 'unsupported_grant_type', error_description: 'grant_type must be "authorization_code" or "refresh_token"' })
	}

	const outcome = await grant(params, mysql)

	if ('invalid_request' in outcome) {
		return oauth_error_response({ error: 'invalid_request', error_description: outcome.invalid_request })
	}
	if (!outcome.granted) {
		return oauth_error_response({ error: 'invalid_grant', error_description: outcome.error_description })
	}

	return json_response({
		body: outcome.token_response,
		status: 200,
		headers: { ...oauth_cors_headers, ...no_store_headers },
	})
}
