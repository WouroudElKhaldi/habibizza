import { argon2, createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, randomBytes, sign, timingSafeEqual, verify, type KeyObject } from 'node:crypto'
import { promisify } from 'node:util'

export type Keys = { jwt: { id: string; privateKey: KeyObject; old?: { id: string; publicKey: KeyObject } }; codes: Buffer; tickets: Buffer; data: Buffer; issuer: string }
/** Hands the keys to the modules; a class, because that is what the modules ask for. */
export class KeyRing { readonly keys: Keys; constructor(keys: Keys) { this.keys = keys } }
/** For local work every key comes from one text, so nobody has to fill in anything. `readSettings` refuses that in production. */
export const localKey = (text: string, use: string) => createHash('sha256').update(`local ${use} ${text}`).digest()
export const ed25519From = (seed: Buffer) => createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' })

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')
export const hmac = (key: Buffer, text: string) => createHmac('sha256', key).update(text).digest()
export const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)
export const newToken = () => randomBytes(32).toString('base64url')
const json = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')
const read = (text: string): unknown => { try { return JSON.parse(Buffer.from(text, 'base64url').toString()) } catch { return undefined } }

// Passwords and PINs: Argon2id with the smallest values that OWASP allows. They stand in the hash, so they can grow later.
const cost = { memory: 19_456, passes: 2, parallelism: 1 }
const derive = promisify(argon2)
const b64 = (b: Buffer) => b.toString('base64').replace(/=+$/, '')
export async function hashPassword(password: string) {
  const nonce = randomBytes(16), out = await derive('argon2id', { message: password.normalize('NFKC'), nonce, tagLength: 32, ...cost })
  return `$argon2id$v=19$m=${cost.memory},t=${cost.passes},p=${cost.parallelism}$${b64(nonce)}$${b64(out)}`
}
let nobody: Promise<string> | undefined
/** Takes the same time when there is no such person or no password. `old` is true when the hash should be made again with today's values. */
export async function checkPassword(password: string, stored: string | null | undefined) {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(stored ?? await (nobody ??= hashPassword(newToken())))
  if (!m) throw new Error('A password hash of an unknown kind')
  const [memory, passes, parallelism] = [Number(m[1]), Number(m[2]), Number(m[3])], right = Buffer.from(m[5] ?? '', 'base64')
  const out = await derive('argon2id', { message: password.normalize('NFKC'), nonce: Buffer.from(m[4] ?? '', 'base64'), tagLength: right.length, memory, passes, parallelism })
  return { ok: same(out, right) && Boolean(stored), old: memory !== cost.memory || passes !== cost.passes || parallelism !== cost.parallelism }
}
const common = /^(.)\1+$|^(?:0?123456789\d*|9876543210*|qwerty.*|azerty.*|password.*|iloveyou.*|letmein.*|welcome.*|admin.*|abcdefgh.*|(.{1,5})\2+)$/
/** Only what everybody tries first. It is not the public list of leaked passwords. */
export const isObvious = (password: string, about: (string | null | undefined)[]) => {
  const p = password.toLowerCase().replace(/[\s._-]/g, '')
  return common.test(p) || about.some((a) => { const word = a?.toLowerCase().split('@')[0]?.replace(/[\s._+-]/g, '') ?? ''; return word.length >= 4 && p.replace(/[\d!?*#]+$/, '') === word })
}

/** Access token of a customer: 15 minutes, and nothing in it that is personal. */
export const ACCESS_SECONDS = 900
type Claims = { sub: string; sid: string; kind: 'CUSTOMER'; iat: number; exp: number; iss: string; aud: string }
export function makeAccess(keys: Keys, userId: string, sessionId: string, now = Date.now()) {
  const iat = Math.floor(now / 1_000), claims: Claims = { sub: userId, sid: sessionId, kind: 'CUSTOMER', iat, exp: iat + ACCESS_SECONDS, iss: keys.issuer, aud: 'customer' }
  const text = `${json({ alg: 'EdDSA', typ: 'JWT', kid: keys.jwt.id })}.${json(claims)}`
  return `${text}.${sign(null, Buffer.from(text), keys.jwt.privateKey).toString('base64url')}`
}
/** The kind of signature is fixed here and never taken from the token. */
export function readAccess(keys: Keys, token: string, now = Date.now()): { userId: string; sessionId: string } | 'late' | undefined {
  const [head = '', body = '', mark = '', more] = token.split('.'), h = read(head) as { alg?: unknown; kid?: unknown } | undefined
  const key = h?.kid === keys.jwt.id ? createPublicKey(keys.jwt.privateKey) : h?.kid === keys.jwt.old?.id ? keys.jwt.old?.publicKey : undefined
  if (more !== undefined || h?.alg !== 'EdDSA' || !key || !verify(null, Buffer.from(`${head}.${body}`), key, Buffer.from(mark, 'base64url'))) return undefined
  const c = read(body) as Claims
  if (c.iss !== keys.issuer || c.aud !== 'customer' || c.kind !== 'CUSTOMER') return undefined
  return c.exp * 1_000 <= now ? 'late' : { userId: c.sub, sessionId: c.sid }
}

/** Hides a text for storing: AES-256-GCM, so a changed text is noticed too. `use` keeps a text from being read in another place. */
export function seal(keys: Keys, use: string, text: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', keys.data, iv).setAAD(Buffer.from(use)), out = Buffer.concat([c.update(text, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), out]).toString('base64url')
}
export function unseal(keys: Keys, use: string, sealed: string): string | undefined {
  const b = Buffer.from(sealed, 'base64url')
  if (b.length < 28) return undefined
  try { const d = createDecipheriv('aes-256-gcm', keys.data, b.subarray(0, 12)).setAAD(Buffer.from(use)).setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8') } catch { return undefined }
}
/** Proof that somebody passed a step, kept by the client and not by us. It is encrypted, so it can carry a secret. */
export const makeTicket = <T extends object>(keys: Keys, use: string, seconds: number, data: T) => seal(keys, `ticket ${use}`, JSON.stringify({ ...data, until: Date.now() + seconds * 1_000 }))
export function readTicket<T extends object>(keys: Keys, use: string, ticket: string): T | 'late' | undefined {
  const text = unseal(keys, `ticket ${use}`, ticket)
  if (!text) return undefined
  const data = JSON.parse(text) as T & { until: number }
  return data.until <= Date.now() ? 'late' : data
}

// Codes of an authenticator app (RFC 6238): 6 digits, new every 30 seconds.
const letters = 'abcdefghijklmnopqrstuvwxyz234567'
export const newTotpSecret = () => randomBytes(20)
export const base32 = (b: Buffer) => { let bits = '', out = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += letters[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)] ?? ''; return out }
export function totp(secret: Buffer, step: number) {
  const count = Buffer.alloc(8)
  count.writeBigUInt64BE(BigInt(step))
  const h = createHmac('sha1', secret).update(count).digest(), at = h.readUInt8(h.length - 1) & 15
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
/** The step whose code this is, one before or after included, because clocks differ. */
export function stepOf(secret: Buffer, code: string, now = Date.now()) {
  const step = Math.floor(now / 30_000)
  return [step, step - 1, step + 1].find((s) => same(Buffer.from(totp(secret, s)), Buffer.from(code)))
}
export const newRecoveryCodes = () => Array.from({ length: 10 }, () => [...randomBytes(10)].map((x) => letters[x & 31] ?? '').join('').replace(/^(.{5})/, '$1-'))
