import crypto from 'node:crypto';

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 };
const KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, KEYLEN, SCRYPT_OPTS).toString('hex');
  return `scrypt$${SCRYPT_OPTS.N}$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, n, salt, hash] = stored.split('$');
    if (scheme !== 'scrypt') return false;
    const candidate = crypto.scryptSync(password, salt, KEYLEN, { ...SCRYPT_OPTS, N: Number(n) });
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}
