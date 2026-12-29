import { response } from '#lib/response_helpers.ts'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import { verify_employee_credentials } from '#lib/db/log_in.ts'
import validate_session from '#lib/db/validate_session.ts'
import type { Session } from '#lib/make_context.ts'
import create_authorization_code from '#lib/oauth/create_authorization_code.ts'
import parse_authorization_request, { type AuthorizationRequest } from '#lib/oauth/parse_authorization_request.ts'
import { authorize_error_page, authorize_page } from './authorize_page.ts'
import { resource_url, type ProtectedResource } from './protected_resource.ts'
import read_form_params from './read_form_params.ts'

type Argument = {
	request: Request
	mysql: MysqlHelpersObject
	public_origin: string
	fetch: typeof globalThis.fetch
	protected_resource: ProtectedResource
}

const parse_request = (params: URLSearchParams, { public_origin, fetch, protected_resource }: Argument) =>
	parse_authorization_request(params, {
		resource: resource_url(public_origin, protected_resource),
		scope: protected_resource.default_scope,
		fetch,
	})

const html_response = (html: string, status: number): Response => response({
	body: html,
	status,
	headers: {
		'Content-Type': 'text/html; charset=utf-8',
		'X-Frame-Options': 'DENY',
		'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'`,
		// With no-referrer, browsers send "Origin: null" on the form POST, and the Origin check below rejects it.
		'Referrer-Policy': 'same-origin',
		'Cache-Control': 'no-store',
	},
})

export const authorize_error_response = (message: string, status: number): Response =>
	html_response(authorize_error_page(message), status)

const redirect_to_client = (
	{ redirect_uri, state }: AuthorizationRequest,
	public_origin: string,
	[name, value]: ['code' | 'error', string],
): Response => {
	const url = new URL(redirect_uri)
	url.searchParams.set(name, value)
	url.searchParams.set('iss', public_origin)
	if (state !== null) url.searchParams.set('state', state)

	return response({ status: 302, headers: { Location: url.href, 'Cache-Control': 'no-store' } })
}

export const show_authorize_page = async (arg: Argument): Promise<Response> => {
	const { request, mysql, protected_resource } = arg
	const parsed = await parse_request(new URL(request.url).searchParams, arg)
	if (!parsed.ok) return authorize_error_response(parsed.message, 400)

	return html_response(authorize_page({
		oauth_client_name: parsed.client.oauth_client_name,
		authorization_request: parsed.authorization_request,
		scope_descriptions: protected_resource.scope_descriptions,
		session: await validate_session(request, mysql),
		error_message: null,
	}), 200)
}

type Approver = {
	employee: Pick<DbEmployee, 'employee_id' | 'company_id'>
} | {
	employee: null
	error_message: string
}

// The page showed who would approve: the signed-in employee, or the credential inputs.
// The approver must be that same employee, so a session that changed after the page loaded does not count.
const get_approver = async (params: URLSearchParams, session: Session | null, mysql: MysqlHelpersObject): Promise<Approver> => {
	if (session !== null && session.employee.employee_id.toString() === params.get('signed_in_employee_id')) {
		return { employee: session.employee }
	}

	const email_or_login_name = params.get('email_or_login_name') ?? ''
	if (email_or_login_name === '') {
		return { employee: null, error_message: 'Your sign-in changed. Review this request and approve it again.' }
	}

	const employee = await verify_employee_credentials({ email_or_login_name, password: params.get('password') ?? '' }, mysql)
	return employee === null
		? { employee: null, error_message: 'The email, login name, or password is not correct.' }
		: { employee }
}

export const submit_authorize_page = async (arg: Argument): Promise<Response> => {
	const { request, mysql, public_origin, protected_resource } = arg
	// wrangler dev rewrites the Origin header to the host in request.url, so PUBLIC_ORIGIN does not match it there.
	if (request.headers.get('Origin') !== new URL(request.url).origin) {
		return authorize_error_response('This form must be sent from the authorization page', 403)
	}

	const params = await read_form_params(request)
	if (params === null) return authorize_error_response('The request body must be application/x-www-form-urlencoded', 400)

	const parsed = await parse_request(params, arg)
	if (!parsed.ok) return authorize_error_response(parsed.message, 400)

	const { authorization_request, client } = parsed

	if (params.get('decision') !== 'approve') {
		return redirect_to_client(authorization_request, public_origin, ['error', 'access_denied'])
	}

	const session = await validate_session(request, mysql)
	const approver = await get_approver(params, session, mysql)

	if (approver.employee === null) {
		return html_response(authorize_page({
			oauth_client_name: client.oauth_client_name,
			authorization_request,
			scope_descriptions: protected_resource.scope_descriptions,
			session,
			error_message: approver.error_message,
		}), 401)
	}

	const { state, ...oauth_authorization_code } = authorization_request
	const code = await create_authorization_code({
		...oauth_authorization_code,
		oauth_client_name: client.oauth_client_name,
		employee_id: approver.employee.employee_id,
		company_id: approver.employee.company_id,
	}, mysql)

	return redirect_to_client(authorization_request, public_origin, ['code', code])
}
