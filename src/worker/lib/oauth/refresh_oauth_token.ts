import { Temporal } from '@js-temporal/polyfill'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import make_mysql_helpers_object from '#shared/mysql/mysql_helpers_object.ts'
import type { Schema } from '#schema/types.ts'
import { transaction } from '#shared/mysql/helpers.ts'
import make_write_helper from '#shared/mysql/write_helper.ts'
import query_builder from '#shared/sql_request/typed_query_builder.ts'
import safe_select_query_builder from '#shared/treebzns_db/safe_select_query_builder.ts'
import { delete_expired_oauth_rows_after } from './delete_expired_oauth_rows.ts'
import issue_oauth_token, { grant_denied, type GrantResult } from './issue_oauth_token.ts'
import resource_matches from './resource_matches.ts'
import { revoke_oauth_token_family } from './revoke_oauth_token.ts'
import { sha256_hex } from './token_hash.ts'

const REFRESH_GRACE_WINDOW_SECONDS = 60

type Argument = {
	refresh_token: string
	oauth_client_id: string
	resource: string | null
}

// Every outcome returns a value. A thrown error would roll back the revocation that a reused refresh token triggers.
const refresh_in_transaction = ({ refresh_token, oauth_client_id, resource }: Argument, mysql: MysqlHelpersObject): Promise<GrantResult> =>
	transaction(mysql.connection, async transaction_connection => {
		const transaction_mysql = make_mysql_helpers_object(transaction_connection)

		const token_query = query_builder<Schema>({ allow_transaction_required_queries: true })
			.from('oauth_token')
			.where(q => q.comparison('oauth_token.refresh_token_hash', '=', { value: sha256_hex(refresh_token) }))
			.select(() => [
				'oauth_token.oauth_token_id',
				'oauth_token.company_id',
				'oauth_token.oauth_authorization_code_id',
				'oauth_token.oauth_client_id',
				'oauth_token.oauth_client_name',
				'oauth_token.employee_id',
				'oauth_token.scope',
				'oauth_token.resource',
				'oauth_token.refresh_token_expires_at',
				'oauth_token.rotated_at',
				'oauth_token.revoked',
			])
			.for_update()
			.build()

		const row = await transaction_mysql.query(safe_select_query_builder.to_sql(token_query.query)).get_first_row()
		if (row === null) return grant_denied('The refresh token is not valid')

		const { oauth_token } = token_query.positional_row_to_named(row)
		const { company_id } = oauth_token
		const now = Temporal.Now.instant()

		if (oauth_token.oauth_client_id !== oauth_client_id) {
			return grant_denied('The refresh token was issued to another client')
		}

		if (oauth_token.revoked) {
			return grant_denied('The refresh token is revoked')
		}

		if (Temporal.Instant.compare(oauth_token.refresh_token_expires_at, now) <= 0) {
			return grant_denied('The refresh token is expired')
		}

		if (resource !== null && !resource_matches(resource, oauth_token.resource)) {
			return grant_denied('resource does not match the authorization request')
		}

		if (oauth_token.rotated_at === null) {
			await make_write_helper({ connection: transaction_connection, company_id }).update({
				table_name: 'oauth_token',
				column: 'oauth_token_id',
				value: oauth_token.oauth_token_id,
				set: { rotated_at: now },
			})
		} else {
			const grace_window_end = oauth_token.rotated_at.add({ seconds: REFRESH_GRACE_WINDOW_SECONDS })
			if (Temporal.Instant.compare(now, grace_window_end) > 0) {
				await revoke_oauth_token_family(oauth_token, transaction_mysql)
				return grant_denied('The refresh token was already used')
			}
		}

		const token_response = await issue_oauth_token({
			company_id,
			oauth_authorization_code_id: oauth_token.oauth_authorization_code_id,
			oauth_client_id: oauth_token.oauth_client_id,
			oauth_client_name: oauth_token.oauth_client_name,
			employee_id: oauth_token.employee_id,
			scope: oauth_token.scope,
			resource: oauth_token.resource,
		}, transaction_mysql)

		return { granted: true, token_response, company_id }
	})

export default async (arg: Argument, mysql: MysqlHelpersObject): Promise<GrantResult> =>
	delete_expired_oauth_rows_after(await refresh_in_transaction(arg, mysql), mysql)
