import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export const generate_random_token = (): string => randomBytes(32).toString('base64url')

export const sha256_hex = (value: string): string => createHash('sha256').update(value).digest('hex')

export const sha256_base64url = (value: string): string => createHash('sha256').update(value).digest('base64url')

export const code_verifier_matches_challenge = (code_verifier: string, code_challenge: string): boolean => {
	const expected_challenge = Buffer.from(sha256_base64url(code_verifier))
	const challenge = Buffer.from(code_challenge)
	return expected_challenge.length === challenge.length && timingSafeEqual(expected_challenge, challenge)
}
