import type { components, paths } from './schema'

/** The one way every screen talks to the server: typed by the contract, tries again only when that is safe. */
export type ErrorCode = components['schemas']['Error']['error']['code']
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
type With<M extends Method> = { [P in keyof paths]: paths[P][M] extends { responses: unknown } ? P : never }[keyof paths]
type Op<P extends keyof paths, M extends Method> = paths[P][M]
type Json<T> = T extends { content: { 'application/json': infer J } } ? J : undefined
type Answer<O> = O extends { responses: infer R } ? { [S in keyof R]: S extends 200 | 201 | 202 | 204 ? Json<R[S]> : never }[keyof R] : never
type Params<O> = O extends { parameters: infer A } ? A : object
type Need<A, K extends string, As extends string> = K extends keyof A ? undefined extends A[K] ? { [X in As]?: NonNullable<A[K]> } : { [X in As]: A[K] } : object
type Body<O> = O extends { requestBody: { content: { 'application/json': infer J } } } ? { body: J } : O extends { requestBody?: { content: { 'application/json': infer J } } } ? { body?: J } : object
/** `key`: made once for one tap (`crypto.randomUUID()`) and kept when the person taps "try again". A new key orders twice. */
type Key<A> = A extends { header: { 'Idempotency-Key': string } } ? { key: string } : object
type Ask<O> = Need<Params<O>, 'path', 'path'> & Need<Params<O>, 'query', 'query'> & Body<O> & Key<Params<O>> & { signal?: AbortSignal }
type Args<O> = object extends Ask<O> ? [ask?: Ask<O>] : [ask: Ask<O>]
type Loose = { path?: Record<string, unknown>; query?: Record<string, unknown>; body?: unknown; key?: string; signal?: AbortSignal }

export class ApiError extends Error {
  /** `OFFLINE`: no answer came. For a call that changes something it may still have worked: ask again with the same key. */
  readonly code: ErrorCode | 'OFFLINE'
  readonly status: number
  readonly requestId: string | undefined
  readonly details: Record<string, unknown> | undefined
  constructor(code: ErrorCode | 'OFFLINE', status: number, message: string, requestId?: string, details?: Record<string, unknown>) {
    super(message); this.name = 'ApiError'; this.code = code; this.status = status; this.requestId = requestId; this.details = details
  }
}
export type LiveEvent = { id: string; event: string; data: Record<string, unknown> }
export type ClientOptions = {
  /** Ends with /v1. */
  base: string
  /** Sign-in and language, read again for every call. */
  headers?: () => Record<string, string> | Promise<Record<string, string>>
  /** Only the dashboard: it signs in with a cookie. Phones and tables send a token, and a browser refuses their call when cookies are asked for. */
  cookies?: boolean
  fetch?: typeof fetch; timeoutMs?: number; waitMs?: number
}

const isError = (x: unknown): x is components['schemas']['Error'] => typeof (x as { error?: { code?: unknown } } | null)?.error?.code === 'string'
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, no) => {
  if (signal?.aborted) return no(signal.reason as Error)
  const stop = () => { clearTimeout(t); no(signal?.reason as Error) }, t = setTimeout(() => { signal?.removeEventListener('abort', stop); ok() }, ms)
  signal?.addEventListener('abort', stop, { once: true })
})

export function createClient({ base, headers, cookies = false, fetch: send = fetch, timeoutMs = 15_000, waitMs = 1000 }: ClientOptions) {
  const credentials = cookies ? 'include' : 'omit'
  const address = (path: string, ask: Loose) => {
    const filled = path.replace(/\{(\w+)\}/g, (_, k: string) => { const v = ask.path?.[k]; if (v === undefined || v === '') throw new Error(`${path} needs ${k}`); return encodeURIComponent(String(v)) })
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(ask.query ?? {})) if (v !== undefined && v !== null) for (const one of Array.isArray(v) ? v : [v]) q.append(k, String(one))
    return base + filled + (q.size ? `?${q.toString()}` : '')
  }
  async function once(method: Method, path: string, ask: Loose): Promise<unknown> {
    const late = new AbortController(), timer = setTimeout(() => late.abort(), timeoutMs), stop = () => late.abort()
    if (ask.signal?.aborted) stop(); else ask.signal?.addEventListener('abort', stop, { once: true })
    const url = address(path, ask), own = (await headers?.()) ?? {}
    try {
      const res = await send(url, {
        method: method.toUpperCase(), credentials, signal: late.signal,
        headers: { Accept: 'application/json', ...own, ...(ask.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(ask.key ? { 'Idempotency-Key': ask.key } : {}) },
        ...(ask.body === undefined ? {} : { body: JSON.stringify(ask.body) }),
      })
      const text = await res.text()
      let data: unknown
      try { data = text ? JSON.parse(text) : undefined } catch { data = undefined }
      if (res.ok && (data !== undefined || !text)) return data
      if (isError(data)) throw new ApiError(data.error.code, res.status, data.error.message, data.error.requestId, data.error.details)
      // Not our server's words: a proxy, or a page of a Wi-Fi network. Treated like no answer.
      throw new ApiError('OFFLINE', res.status, 'No answer from the server', res.headers.get('X-Request-Id') ?? undefined)
    } catch (e) {
      if (ask.signal?.aborted) throw ask.signal.reason
      if (e instanceof ApiError) throw e
      throw new ApiError('OFFLINE', 0, 'No answer from the server')
    } finally { clearTimeout(timer); ask.signal?.removeEventListener('abort', stop) }
  }
  async function call(method: Method, path: string, ask: Loose = {}): Promise<unknown> {
    // Without a key, a change that got no answer may have happened: only the person can decide to repeat it.
    const safe = method === 'get' || !!ask.key
    for (let left = safe ? 2 : 0; ; left--) {
      try { return await once(method, path, ask) } catch (e) {
        if (!(e instanceof ApiError) || left <= 0 || (e.code !== 'OFFLINE' && e.code !== 'IDEMPOTENCY_IN_PROGRESS')) throw e
        await pause(waitMs, ask.signal)
      }
    }
  }

  /** Live updates until `stop()`. An event says only what changed; load the details again. `open` also runs after a break: load everything again there. */
  function listen(path: string, on: { event: (e: LiveEvent) => void; open?: () => void; lost?: (e: unknown) => void }): () => void {
    const off = new AbortController()
    let last = '', fails = 0
    const read = async () => {
      const quiet = new AbortController(), both = () => quiet.abort()
      off.signal.addEventListener('abort', both, { once: true })
      // The server sends a sign of life every 20 s. Longer silence: the line is dead, even when the phone does not notice.
      let timer = setTimeout(both, 45_000)
      try {
        const own = (await headers?.()) ?? {}
        const res = await send(base + path, { credentials, signal: quiet.signal, headers: { Accept: 'text/event-stream', ...own, ...(last ? { 'Last-Event-ID': last } : {}) } })
        if (!res.ok || !res.body) {
          const data: unknown = await res.json().catch(() => undefined)
          throw isError(data) ? new ApiError(data.error.code, res.status, data.error.message, data.error.requestId) : new ApiError('OFFLINE', res.status, 'No answer from the server')
        }
        fails = 0; on.open?.()
        const reader = res.body.getReader(), words = new TextDecoder()
        for (let rest = ''; ;) {
          const { done, value } = await reader.read()
          if (done) return
          clearTimeout(timer); timer = setTimeout(both, 45_000)
          const parts = (rest + words.decode(value, { stream: true })).split(/\r?\n\r?\n/)
          rest = parts.pop() ?? ''
          for (const part of parts) {
            const e = { id: '', event: 'message', data: '' }
            for (const line of part.split(/\r?\n/)) { const m = /^(id|event|data): ?(.*)$/.exec(line); if (m) { const k = m[1] as 'id' | 'event' | 'data'; e[k] = k === 'data' && e.data ? `${e.data}\n${m[2] ?? ''}` : m[2] ?? '' } }
            if (e.id) last = e.id
            if (e.data && !off.signal.aborted) on.event({ ...e, data: JSON.parse(e.data) as Record<string, unknown> })
          }
        }
      } finally { clearTimeout(timer); quiet.abort(); off.signal.removeEventListener('abort', both) }
    }
    void (async () => {
      while (!off.signal.aborted) {
        try { await read() } catch (e) {
          if (off.signal.aborted) return
          on.lost?.(e)
          // Signed out, not allowed or gone: asking again changes nothing.
          if (e instanceof ApiError && [401, 403, 404, 410].includes(e.status)) return
        }
        // A little by chance, so that all phones do not come back in the same moment.
        try { await pause(Math.min(30_000, waitMs * 2 ** Math.min(fails++, 5)) * (0.75 + Math.random() / 2), off.signal) } catch { return }
      }
    })()
    return () => off.abort()
  }

  const door = <M extends Method>(method: M) => <P extends With<M>>(path: P, ...[ask]: Args<Op<P, M>>) => call(method, path, ask as Loose | undefined) as Promise<Answer<Op<P, M>>>
  return { get: door('get'), post: door('post'), put: door('put'), patch: door('patch'), delete: door('delete'), listen }
}
export type Client = ReturnType<typeof createClient>
