import jv, { type Validator } from '#shared/json_validator.ts'
import { omit } from '#shared/omit.ts'
import { is_temporal_instant } from '#shared/value_validators.ts'

export const validator_object = {
	oauth_token_id: jv.is_bigint,
	company_id: jv.is_bigint,
	oauth_authorization_code_id: jv.is_bigint,
	oauth_client_id: jv.is_string,
	oauth_client_name: jv.is_string,
	employee_id: jv.is_bigint,
	scope: jv.is_string,
	resource: jv.is_string,
	access_token_hash: jv.is_string,
	access_token_expires_at: is_temporal_instant,
	refresh_token_hash: jv.is_string,
	refresh_token_expires_at: is_temporal_instant,
	rotated_at: jv.nullable(is_temporal_instant),
	revoked: jv.is_boolean,
	created_at: is_temporal_instant,
	updated_at: is_temporal_instant,
}

export const oauth_token_validator: Validator<DbOauthToken> = jv.object(validator_object)

export const insertable_oauth_token_validator: Validator<DbInsertableOauthToken> = jv.object(omit(validator_object, ['oauth_token_id', 'created_at', 'updated_at']))
