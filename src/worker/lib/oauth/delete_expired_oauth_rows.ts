import { Temporal } from '@js-temporal/polyfill'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import type { Schema } from '#schema/types.ts'
import { map } from '#shared/array.ts'
import make_write_helper from '#shared/mysql/write_helper.ts'
import query_builder from '#shared/sql_request/typed_query_builder.ts'
import safe_select_query_builder from '#shared/treebzns_db/safe_select_query_builder.ts'
import type { GrantResult } from './issue_oauth_token.ts'

const MAX_ROWS_PER_TABLE = 100n
const USED_CODE_RETENTION_SECONDS = 600

const to_mysql_datetime = (instant: Temporal.Instant): string =>
	instant.toString({ smallestUnit: 'second' }).replace('T', ' ').replace('Z', '')

const delete_expired_oauth_rows = async (company_id: bigint, mysql: MysqlHelpersObject): Promise<void> => {
	const now = Temporal.Now.instant()
	const write_helper = make_write_helper({ connection: mysql.connection, company_id })

	const expired_code_query = query_builder<Schema>()
		.from('oauth_authorization_code')
		.where(q => q.and(
			q.comparison('oauth_authorization_code.company_id', '=', { value: company_id }),
			q.comparison(
				'oauth_authorization_code.expires_at',
				'<',
				{ value: to_mysql_datetime(now.subtract({ seconds: USED_CODE_RETENTION_SECONDS })) },
			),
		))
		.select(() => ['oauth_authorization_code.oauth_authorization_code_id'])
		.limit(MAX_ROWS_PER_TABLE)
		.build()

	const expired_code_rows = await mysql.query(safe_select_query_builder.to_sql(expired_code_query.query)).get_rows()

	await write_helper.delete({
		table_name: 'oauth_authorization_code',
		column: 'oauth_authorization_code_id',
		values: map(expired_code_rows, row => expired_code_query.positional_row_to_named(row).oauth_authorization_code.oauth_authorization_code_id),
		values_per_batch: Number(MAX_ROWS_PER_TABLE),
	})

	const expired_token_query = query_builder<Schema>()
		.from('oauth_token')
		.where(q => q.and(
			q.comparison('oauth_token.company_id', '=', { value: company_id }),
			q.comparison('oauth_token.refresh_token_expires_at', '<', { value: to_mysql_datetime(now) }),
		))
		.select(() => ['oauth_token.oauth_token_id'])
		.limit(MAX_ROWS_PER_TABLE)
		.build()

	const expired_token_rows = await mysql.query(safe_select_query_builder.to_sql(expired_token_query.query)).get_rows()

	await write_helper.delete({
		table_name: 'oauth_token',
		column: 'oauth_token_id',
		values: map(expired_token_rows, row => expired_token_query.positional_row_to_named(row).oauth_token.oauth_token_id),
		values_per_batch: Number(MAX_ROWS_PER_TABLE),
	})
}

// Runs after the grant commits, and only logs a failure, so that cleanup cannot fail a token request.
export const delete_expired_oauth_rows_after = async (grant_result: GrantResult, mysql: MysqlHelpersObject): Promise<GrantResult> => {
	if (grant_result.granted) {
		await delete_expired_oauth_rows(grant_result.company_id, mysql).catch(error => console.error(error))
	}
	return grant_result
}

export default delete_expired_oauth_rows
