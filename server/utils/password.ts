import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (err, key) => err ? reject(err) : resolve(key))
  })
}

export async function encodePassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  return ['scrypt-v1', salt, (await derive(password, salt)).toString('hex')].join('$')
}

export async function verifyPassword(password: string, hash?: string) {
  // Do the same work for a missing account.
  const [version, salt, hex] = hash?.split('$') ?? []
  const candidate = await derive(password, salt ?? '0'.repeat(32))
  const expected = Buffer.from(hex ?? '0'.repeat(128), 'hex')
  return version === 'scrypt-v1' && expected.length === candidate.length && timingSafeEqual(expected, candidate)
}
