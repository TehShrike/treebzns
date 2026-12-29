import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import type { Schema } from '#schema/types.ts'
import make_write_helper from '#shared/mysql/write_helper.ts'
import query_builder from '#shared/sql_request/typed_query_builder.ts'
import safe_select_query_builder from '#shared/treebzns_db/safe_select_query_builder.ts'
import { sha256_hex } from './token_hash.ts'

export const revoke_oauth_token_family = async (
	{ company_id, oauth_authorization_code_id }: Pick<DbOauthToken, 'company_id' | 'oauth_authorization_code_id'>,
	mysql: MysqlHelpersObject,
): Promise<void> => {
	await make_write_helper({ connection: mysql.connection, company_id }).update({
		table_name: 'oauth_token',
		column: 'oauth_authorization_code_id',
		value: oauth_authorization_code_id,
		set: { revoked: true },
	})
}

type Argument = {
	token: string
	oauth_client_id: string | null
}

export default async ({ token, oauth_client_id }: Argument, mysql: MysqlHelpersObject): Promise<void> => {
	const token_hash = sha256_hex(token)

	const token_query = query_builder<Schema>()
		.from('oauth_token')
		.where(q => q.or(
			q.comparison('oauth_token.access_token_hash', '=', { value: token_hash }),
			q.comparison('oauth_token.refresh_token_hash', '=', { value: token_hash }),
		))
		.select(() => [
			'oauth_token.oauth_token_id',
			'oauth_token.company_id',
			'oauth_token.oauth_authorization_code_id',
			'oauth_token.oauth_client_id',
			'oauth_token.refresh_token_hash',
		])
		.build()

	const row = await mysql.query(safe_select_query_builder.to_sql(token_query.query)).get_first_row()
	if (row === null) return

	const { oauth_token } = token_query.positional_row_to_named(row)
	if (oauth_client_id !== null && oauth_client_id !== oauth_token.oauth_client_id) return

	if (oauth_token.refresh_token_hash === token_hash) {
		await revoke_oauth_token_family(oauth_token, mysql)
	} else {
		await make_write_helper({ connection: mysql.connection, company_id: oauth_token.company_id }).update({
			table_name: 'oauth_token',
			column: 'oauth_token_id',
			value: oauth_token.oauth_token_id,
			set: { revoked: true },
		})
	}
}
