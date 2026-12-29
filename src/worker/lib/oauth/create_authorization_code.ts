import { Temporal } from '@js-temporal/polyfill'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import make_write_helper from '#shared/mysql/write_helper.ts'
import { AUTH_CODE_TTL_SECONDS } from './oauth_config.ts'
import { generate_random_token, sha256_hex } from './token_hash.ts'

type Argument = Pick<DbOauthAuthorizationCode, 'oauth_client_id' | 'oauth_client_name' | 'employee_id' | 'redirect_uri' | 'code_challenge' | 'scope' | 'resource'>

export default async (oauth_authorization_code: Argument, mysql: MysqlHelpersObject): Promise<string> => {
	const code = generate_random_token()

	await make_write_helper({ connection: mysql.connection, company_id: null }).insert('oauth_authorization_code', {
		...oauth_authorization_code,
		code_hash: sha256_hex(code),
		expires_at: Temporal.Now.instant().add({ seconds: AUTH_CODE_TTL_SECONDS }),
	})

	return code
}
