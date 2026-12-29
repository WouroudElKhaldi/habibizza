import path from 'node:path'
import { fakesOn, type Env } from './start-check.ts'

export type Settings = { production: boolean; port: number; host: string; databaseUrl: string; dashboardOrigin: string; tableOrigin: string; proxyHops: number; runJobs: boolean; publicUrl: string; mediaFolder: string; fakes: string[] }

/** Reads and checks everything once, before the server opens its door. Names every mistake at the same time, never a value. */
export function readSettings(env: Env): Settings {
  const wrong: string[] = [], get = (name: string) => env[name]?.trim() || undefined
  const kind = get('NODE_ENV') ?? 'development', production = kind === 'production'
  // "prod" by mistake would otherwise switch off every check below.
  if (!['production', 'development', 'test'].includes(kind)) wrong.push('NODE_ENV must be production, development or test')

  const text = (name: string, local: string) => { const v = get(name); if (!v && production) wrong.push(`${name} is missing`); return v ?? local }
  const whole = (name: string, local: number, max: number) => { const n = Number(get(name) ?? local); if (!Number.isInteger(n) || n < 0 || n > max) wrong.push(`${name} must be a whole number from 0 to ${max}`); return n }
  const origin = (name: string, local: string) => {
    const v = text(name, local), ok = URL.canParse(v) && new URL(v).origin === v
    if (!ok) wrong.push(`${name} must be an address without a path, like https://example.com`)
    else if (production && !v.startsWith('https://')) wrong.push(`${name} must start with https://`)
    return v
  }
  const databaseUrl = text('DATABASE_URL', 'postgresql://app:local_only@127.0.0.1:5433/habibizza')
  if (!/^postgres(ql)?:\/\//.test(databaseUrl) || !URL.canParse(databaseUrl)) wrong.push('DATABASE_URL must start with postgresql://')
  else if (production && databaseUrl.includes('local_only')) wrong.push('DATABASE_URL has the password for local work')

  // One process does both, unless the jobs run in their own: node src/worker.ts
  const jobs = get('JOBS') ?? 'here'
  if (jobs !== 'here' && jobs !== 'apart') wrong.push('JOBS must be here or apart')
  const fakes = fakesOn(env)
  if (production && fakes.length) wrong.push(`missing or only pretend, which is not allowed in production: ${fakes.join(', ')}`)
  const port = whole('PORT', 3001, 65_535)
  const settings = { production, fakes, databaseUrl, port, host: get('HOST') ?? '127.0.0.1', dashboardOrigin: origin('DASHBOARD_ORIGIN', 'http://localhost:3000'), tableOrigin: origin('TABLE_ORIGIN', 'http://localhost:3002'), proxyHops: whole('PROXY_HOPS', 0, 5), runJobs: jobs === 'here', publicUrl: origin('PUBLIC_API_URL', `http://localhost:${port}`), mediaFolder: text('MEDIA_DIR', path.resolve(import.meta.dirname, '../../../infra/local/media')) }
  if (wrong.length) throw new Error(`Not started:\n- ${wrong.join('\n- ')}`)
  return settings
}
