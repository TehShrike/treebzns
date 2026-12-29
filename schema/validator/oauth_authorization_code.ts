import jv, { type Validator } from '#shared/json_validator.ts'
import { omit } from '#shared/omit.ts'
import { is_temporal_instant } from '#shared/value_validators.ts'

export const validator_object = {
	oauth_authorization_code_id: jv.is_bigint,
	company_id: jv.is_bigint,
	code_hash: jv.is_string,
	oauth_client_id: jv.is_string,
	oauth_client_name: jv.is_string,
	employee_id: jv.is_bigint,
	redirect_uri: jv.is_string,
	code_challenge: jv.is_string,
	scope: jv.is_string,
	resource: jv.is_string,
	expires_at: is_temporal_instant,
	used_at: jv.nullable(is_temporal_instant),
	created_at: is_temporal_instant,
}

export const oauth_authorization_code_validator: Validator<DbOauthAuthorizationCode> = jv.object(validator_object)

export const insertable_oauth_authorization_code_validator: Validator<DbInsertableOauthAuthorizationCode> = jv.object(omit(validator_object, ['oauth_authorization_code_id', 'created_at']))
