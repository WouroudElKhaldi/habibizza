import type { AddressInfo } from 'node:net'
import { createApp, type Extra } from '../../src/app.ts'
import type { LogLine } from '../../src/http.ts'

/** The real server on a free port, with everything it logs. */
export async function start(databaseUrl: string, extra: Extra = {}, env: Record<string, string> = {}) {
  const lines: LogLine[] = [], { app, db } = await createApp({ NODE_ENV: 'test', DATABASE_URL: databaseUrl, ...env }, { ...extra, log: (l) => lines.push(l) })
  await app.listen(0, '127.0.0.1')
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/v1`
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) })
    const text = await res.text()
    return { status: res.status, headers: res.headers, text, json: (text.startsWith('{') ? JSON.parse(text) : {}) as { status?: string; error?: { code: string; message: string; requestId: string; details?: { fields?: { field: string; rule: string }[] } } } }
  }
  return { app, db, base, call, lines }
}
