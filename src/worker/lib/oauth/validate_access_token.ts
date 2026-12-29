import { Temporal } from '@js-temporal/polyfill'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import type { Schema } from '#schema/types.ts'
import query_builder from '#shared/sql_request/typed_query_builder.ts'
import safe_select_query_builder from '#shared/treebzns_db/safe_select_query_builder.ts'
import { session_select_columns } from '#lib/db/validate_session.ts'
import type { Session } from '#lib/make_context.ts'
import resource_matches from './resource_matches.ts'
import { sha256_hex } from './token_hash.ts'

const bearer_pattern = /^Bearer +([A-Za-z0-9\-._~+/]+=*)$/i

export const parse_bearer_token = (request: Request): string | null =>
	bearer_pattern.exec(request.headers.get('Authorization') ?? '')?.[1] ?? null

type Argument = {
	access_token: string
	resource: string
}

type ValidAccessToken = {
	session: Session
	scope: string
}

// Revocation takes effect on the next request only while Hyperdrive query caching stays disabled.
export default async ({ access_token, resource }: Argument, mysql: MysqlHelpersObject): Promise<ValidAccessToken | null> => {
	const token_query = query_builder<Schema>()
		.from('oauth_token')
		.join('employee', b => b.comparison('oauth_token.employee_id', '=', 'employee.employee_id'))
		.join('company', b => b.comparison('employee.company_id', '=', 'company.company_id'))
		.where(q => q.comparison('oauth_token.access_token_hash', '=', { value: sha256_hex(access_token) }))
		.select(() => [
			'oauth_token.scope',
			'oauth_token.resource',
			'oauth_token.access_token_expires_at',
			'oauth_token.revoked',
			...session_select_columns,
		])
		.build()

	const row = await mysql.query(safe_select_query_builder.to_sql(token_query.query)).get_first_row()
	if (row === null) return null

	const { oauth_token, employee, company } = token_query.positional_row_to_named(row)

	const valid = !oauth_token.revoked
		&& resource_matches(oauth_token.resource, resource)
		&& Temporal.Instant.compare(oauth_token.access_token_expires_at, Temporal.Now.instant()) > 0

	return valid ? { session: { employee, company }, scope: oauth_token.scope } : null
}
