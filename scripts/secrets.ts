// What must never stand in a public repository. `pnpm lint` looks for it in every file that git would take.
const signs: readonly (readonly [string, RegExp])[] = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['key of a service', /\b(?:(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[\w-]{35}|gh[pousr]_\w{36,}|github_pat_\w{40,}|(?:sk|rk|pk)_live_\w{16,}|sk_test_\w{16,}|sk-[\w-]{24,}|npm_\w{36}|xox[abeprs]-[\w-]{10,}|SG\.[\w-]{20,}\.[\w-]{20,})/],
  ['signed token', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
  // The password for local work is in the open on purpose; the server refuses it in production.
  ['password in an address', /\b[a-z][a-z\d+.-]*:\/\/[^\s:/@'"`<>${}]+:(?!local_only@)[^\s:/@'"`<>${}]{3,}@/i],
  ['path of a computer', /(?:\b[a-z]:|\/[a-z])?[\\/]+Users[\\/]+(?!you\b|name\b|runner\b)[a-z][\w.-]*[\\/]|(?<![\w.-])\/home\/(?!you\b|name\b|runner\b|node\b)[a-z][\w.-]*\//i],
]
/** What the line gives away, or nothing. */
export const secretIn = (line: string) => signs.find(([, sign]) => sign.test(line))?.[0]
