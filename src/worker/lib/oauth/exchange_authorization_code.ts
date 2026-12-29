import { Temporal } from '@js-temporal/polyfill'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import make_mysql_helpers_object from '#shared/mysql/mysql_helpers_object.ts'
import type { Schema } from '#schema/types.ts'
import { transaction } from '#shared/mysql/helpers.ts'
import make_write_helper from '#shared/mysql/write_helper.ts'
import { fns } from '#shared/sql_request/mysql_function.ts'
import query_builder from '#shared/sql_request/typed_query_builder.ts'
import safe_select_query_builder from '#shared/treebzns_db/safe_select_query_builder.ts'
import { delete_expired_oauth_rows_after } from './delete_expired_oauth_rows.ts'
import issue_oauth_token, { grant_denied, type GrantResult } from './issue_oauth_token.ts'
import resource_matches from './resource_matches.ts'
import { revoke_oauth_token_family } from './revoke_oauth_token.ts'
import { code_verifier_matches_challenge, sha256_hex } from './token_hash.ts'

type Argument = {
	code: string
	oauth_client_id: string
	redirect_uri: string
	code_verifier: string
	resource: string | null
}

// Every outcome returns a value. A thrown error would roll back the revocation that a replayed code triggers.
const exchange_in_transaction = ({ code, oauth_client_id, redirect_uri, code_verifier, resource }: Argument, mysql: MysqlHelpersObject): Promise<GrantResult> =>
	transaction(mysql.connection, async transaction_connection => {
		const transaction_mysql = make_mysql_helpers_object(transaction_connection)

		const code_query = query_builder<Schema>({ allow_transaction_required_queries: true })
			.from('oauth_authorization_code')
			.where(q => q.comparison('oauth_authorization_code.code_hash', '=', { value: sha256_hex(code) }))
			.select(() => [
				'oauth_authorization_code.oauth_authorization_code_id',
				'oauth_authorization_code.company_id',
				'oauth_authorization_code.oauth_client_id',
				'oauth_authorization_code.oauth_client_name',
				'oauth_authorization_code.employee_id',
				'oauth_authorization_code.redirect_uri',
				'oauth_authorization_code.code_challenge',
				'oauth_authorization_code.scope',
				'oauth_authorization_code.resource',
				'oauth_authorization_code.expires_at',
				'oauth_authorization_code.used_at',
			])
			.for_update()
			.build()

		const row = await transaction_mysql.query(safe_select_query_builder.to_sql(code_query.query)).get_first_row()
		if (row === null) return grant_denied('The authorization code is not valid')

		const { oauth_authorization_code } = code_query.positional_row_to_named(row)
		const { company_id } = oauth_authorization_code

		if (oauth_authorization_code.used_at !== null) {
			await revoke_oauth_token_family(oauth_authorization_code, transaction_mysql)
			return grant_denied('The authorization code was already used')
		}

		if (Temporal.Instant.compare(oauth_authorization_code.expires_at, Temporal.Now.instant()) <= 0) {
			return grant_denied('The authorization code is expired')
		}

		if (oauth_authorization_code.oauth_client_id !== oauth_client_id) {
			return grant_denied('The authorization code was issued to another client')
		}

		if (oauth_authorization_code.redirect_uri !== redirect_uri) {
			return grant_denied('redirect_uri does not match the authorization request')
		}

		if (resource !== null && !resource_matches(resource, oauth_authorization_code.resource)) {
			return grant_denied('resource does not match the authorization request')
		}

		if (!code_verifier_matches_challenge(code_verifier, oauth_authorization_code.code_challenge)) {
			return grant_denied('code_verifier does not match the code challenge')
		}

		await make_write_helper({ connection: transaction_connection, company_id }).update({
			table_name: 'oauth_authorization_code',
			column: 'oauth_authorization_code_id',
			value: oauth_authorization_code.oauth_authorization_code_id,
			set: { used_at: fns.utc_timestamp() },
		})

		const token_response = await issue_oauth_token({
			company_id,
			oauth_authorization_code_id: oauth_authorization_code.oauth_authorization_code_id,
			oauth_client_id: oauth_authorization_code.oauth_client_id,
			oauth_client_name: oauth_authorization_code.oauth_client_name,
			employee_id: oauth_authorization_code.employee_id,
			scope: oauth_authorization_code.scope,
			resource: oauth_authorization_code.resource,
		}, transaction_mysql)

		return { granted: true, token_response, company_id }
	})

export default async (arg: Argument, mysql: MysqlHelpersObject): Promise<GrantResult> =>
	delete_expired_oauth_rows_after(await exchange_in_transaction(arg, mysql), mysql)
