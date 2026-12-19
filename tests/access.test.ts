import { randomUUID } from 'node:crypto'
import { afterEach, expect, test, vi } from 'vitest'
import { encodePassword, verifyPassword } from '../server/utils/password'
import { address, appOrigin, digest, secret } from '../server/domain/access'

afterEach(() => vi.unstubAllEnvs())

test('normalizes the sign-in address', () => {
  expect(address.parse('  CONTACT@example.org ')).toBe('contact@example.org')
})

test('accepts a single configured origin, with HTTP only on loopback', () => {
  for (const origin of ['http://127.0.0.1:3030', 'https://desk.example.org']) {
    vi.stubEnv('APP_ORIGIN', origin)
    expect(appOrigin()).toBe(origin)
  }
  for (const origin of ['http://example.org','https://example.org/path','', 'https://user@example.org']) {
    vi.stubEnv('APP_ORIGIN', origin)
    expect(() => appOrigin()).toThrow()
  }
})

test('each password has a unique salt and cannot be verified against an absent account', async () => {
  const password = randomUUID()
  const first = await encodePassword(password)
  expect(first).not.toContain(password)
  expect(await encodePassword(password)).not.toBe(first)
  expect(await verifyPassword(password, first)).toBe(true)
  expect(await verifyPassword(randomUUID(), first)).toBe(false)
  expect(await verifyPassword(password)).toBe(false)
})

test('opaque codes are distinct and URL-safe', () => {
  const first = secret()
  expect(first).toMatch(/^[a-zA-Z0-9_-]{43}$/)
  expect(digest(first)).toHaveLength(64)
  expect(digest(first)).not.toBe(digest(secret()))
})
