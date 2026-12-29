import { Temporal } from '@js-temporal/polyfill'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import make_write_helper from '#shared/mysql/write_helper.ts'
import { generate_random_token, sha256_hex } from './token_hash.ts'

const AUTH_CODE_TTL_SECONDS = 300

type Argument = Pick<DbOauthAuthorizationCode, 'company_id' | 'oauth_client_id' | 'oauth_client_name' | 'employee_id' | 'redirect_uri' | 'code_challenge' | 'scope' | 'resource'>

export default async ({ company_id, ...oauth_authorization_code }: Argument, mysql: MysqlHelpersObject): Promise<string> => {
	const code = generate_random_token()

	await make_write_helper({ connection: mysql.connection, company_id }).insert('oauth_authorization_code', {
		...oauth_authorization_code,
		code_hash: sha256_hex(code),
		expires_at: Temporal.Now.instant().add({ seconds: AUTH_CODE_TTL_SECONDS }),
	})

	return code
}
