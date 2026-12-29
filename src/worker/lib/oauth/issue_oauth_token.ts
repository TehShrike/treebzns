import { Temporal } from '@js-temporal/polyfill'
import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'
import make_write_helper from '#shared/mysql/write_helper.ts'
import { generate_random_token, sha256_hex } from './token_hash.ts'

const ACCESS_TOKEN_TTL_SECONDS = 3600
const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30

export type TokenResponse = {
	access_token: string
	token_type: 'Bearer'
	expires_in: number
	refresh_token: string
	scope: string
}

export type GrantResult = {
	granted: true
	token_response: TokenResponse
	company_id: bigint
} | {
	granted: false
	error_description: string
}

export const grant_denied = (error_description: string): GrantResult => ({ granted: false, error_description })

type Argument = Pick<DbOauthToken, 'company_id' | 'oauth_authorization_code_id' | 'oauth_client_id' | 'oauth_client_name' | 'employee_id' | 'scope' | 'resource'>

export default async ({ company_id, ...oauth_token }: Argument, mysql: MysqlHelpersObject): Promise<TokenResponse> => {
	const access_token = generate_random_token()
	const refresh_token = generate_random_token()
	const now = Temporal.Now.instant()

	await make_write_helper({ connection: mysql.connection, company_id }).insert('oauth_token', {
		...oauth_token,
		access_token_hash: sha256_hex(access_token),
		access_token_expires_at: now.add({ seconds: ACCESS_TOKEN_TTL_SECONDS }),
		refresh_token_hash: sha256_hex(refresh_token),
		refresh_token_expires_at: now.add({ seconds: REFRESH_TOKEN_TTL_SECONDS }),
		revoked: false,
	})

	return {
		access_token,
		token_type: 'Bearer',
		expires_in: ACCESS_TOKEN_TTL_SECONDS,
		refresh_token,
		scope: oauth_token.scope,
	}
}
