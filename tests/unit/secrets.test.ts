import { expect, it } from 'vitest'
import { secretIn } from '../../scripts/secrets.ts'

// Put together here, so that this file does not look like one that gives something away.
const long = 'a1B2'.repeat(12)
it.each([
  ['private key', ['-----BEGIN', 'PRIVATE KEY-----'].join(' ')], ['private key', ['-----BEGIN RSA', 'PRIVATE KEY-----'].join(' ')],
  ['key of a service', `KEY=${'AK'}IAABCDEFGHIJKLMNOP`], ['key of a service', `const key = '${'sk'}_live_${long}'`], ['key of a service', `${'gh'}p_${long}`], ['key of a service', `${'AI'}za${long.slice(0, 35)}`],
  ['signed token', [`ey${'J'}${long}`, `ey${'J'}${long}`, long].join('.')],
  ['password in an address', `postgresql://app:${long}@db.example.com/x`],
  ['path of a computer', ['C:', 'Users', 'lina', 'x'].join('\\')], ['path of a computer', ['C:', 'Users', 'lina', 'x'].join('\\\\')], ['path of a computer', ['', 'c', 'Users', 'lina', 'x'].join('/')], ['path of a computer', ['', 'home', 'lina', 'x'].join('/')],
])('finds a %s', (what, line) => expect(secretIn(line)).toBe(what))
it.each(['postgresql://app:local_only@127.0.0.1:5433/habibizza', 'postgresql://${user}:${password}@${host}/x', 'https://example.com:3000/a@b', 'JWT_PRIVATE_KEY=', '/home/page', "import { Users } from './users/users.ts'"])('lets %s pass', (line) => expect(secretIn(line)).toBeUndefined())
