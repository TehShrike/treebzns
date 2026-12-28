import type { Context } from '#lib/client_context.ts'
import assert from '#shared/assert.ts'

export type StateParams = {
	[key: string]: string | { toString: () => string }
}

type StringParameters<KEYS extends string> = {
	[key in KEYS]?: string
}

type DefaultParameters<PARAMS> = {
	[key in keyof PARAMS]: PARAMS[key] | (() => PARAMS[key])
}

type ParamValidator<T> = (query_params: { [key: string]: string | string[] }) => T

export type State<
	NAME extends string,
	QUERYSTRING_PARAM_KEYS extends string,
	ALL_PARAMS,
	DATA extends object,
	RESOLVE extends object
> = {
	name: NAME
	route: string
	default_child?: string
	data?: DATA
	resolve?: (data: Context & DATA, params: ALL_PARAMS) => Promise<RESOLVE>
	querystring_parameters?: QUERYSTRING_PARAM_KEYS[]
	default_parameters?: DefaultParameters<ALL_PARAMS>
	param_validator?: ParamValidator<ALL_PARAMS>
}

export type StateResolve<STATE> = STATE extends State<string, string, any, object, infer RESOLVE> ? RESOLVE : never

export const state_type = <
	NAME extends string,
	QUERYSTRING_PARAM_KEYS extends string,
	ALL_PARAMS = StringParameters<QUERYSTRING_PARAM_KEYS>,
	DATA extends object = {},
	RESOLVE extends object = {}
>(endpoint: State<NAME, QUERYSTRING_PARAM_KEYS, ALL_PARAMS, DATA, RESOLVE>) => {
	if (endpoint.querystring_parameters || endpoint.default_parameters) {
		assert(endpoint.param_validator !== undefined)
	}
	return endpoint
}
