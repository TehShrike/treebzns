import { test } from 'node:test'
import assert from 'node:assert/strict'
import { code_verifier_matches_challenge, generate_random_token, sha256_base64url, sha256_hex } from './token_hash.ts'

const rfc_7636_code_verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
const rfc_7636_code_challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'

test('sha256_base64url produces the RFC 7636 S256 challenge', () => {
	assert.equal(sha256_base64url(rfc_7636_code_verifier), rfc_7636_code_challenge)
})

test('sha256_hex produces 64 lowercase hex characters', () => {
	assert.equal(sha256_hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
})

test('code_verifier_matches_challenge accepts only the verifier that made the challenge', () => {
	assert.equal(code_verifier_matches_challenge(rfc_7636_code_verifier, rfc_7636_code_challenge), true)
	assert.equal(code_verifier_matches_challenge(`${rfc_7636_code_verifier}x`, rfc_7636_code_challenge), false)
	assert.equal(code_verifier_matches_challenge(rfc_7636_code_verifier, 'short'), false)
})

test('generate_random_token returns 43 base64url characters and does not repeat', () => {
	const token = generate_random_token()
	assert.match(token, /^[A-Za-z0-9_-]{43}$/)
	assert.notEqual(token, generate_random_token())
})
