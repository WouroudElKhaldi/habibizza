import { createServer, type IncomingMessage, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { ApiError, createClient, type LiveEvent } from '@hbz/contracts'

// A real small server: the client is judged by what goes over the line.
let server: Server | undefined
afterEach(() => { server?.closeAllConnections(); server?.close(); server = undefined })
async function serve(answer: RequestListener) {
  server = createServer(answer)
  await new Promise<void>((ok) => { server?.listen(0, '127.0.0.1', ok) })
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`
}
const read = async (q: IncomingMessage) => { let s = ''; for await (const c of q) s += String(c); return s }
const refusal = (code: string) => JSON.stringify({ error: { code, message: 'no', requestId: 'r-1', details: { left: 2 } } })
const id = '019b6a2e-7c10-7d3a-9f55-2b1c9d8e4a01', cash = { billShareId: id, tendered: [{ currency: 'USD', amountMinor: 500 }] }
const codeOf = (p: Promise<unknown>) => p.then(() => 'fine', (e: unknown) => (e instanceof ApiError ? e.code : e))
const until = async (yes: () => boolean) => { for (let i = 0; i < 300 && !yes(); i++) await new Promise((ok) => setTimeout(ok, 10)); expect(yes()).toBe(true) }

describe('client', () => {
  it('fills the address, the question and the headers', async () => {
    const seen: string[] = []
    const base = await serve((q, s) => { seen.push(`${q.method} ${q.url} ${q.headers['accept-language']}`); s.end('{"items":[]}') })
    const api = createClient({ base, headers: () => ({ 'Accept-Language': 'ar' }) })
    await api.get('/menu', { query: { branchId: id } })
    await api.get('/branches/{id}/plan', { path: { id: 'a/b' } })
    expect(seen).toEqual([`GET /v1/menu?branchId=${id} ar`, 'GET /v1/branches/a%2Fb/plan ar'])
  })
  it('asks for cookies only where that was chosen', async () => {
    const seen: unknown[] = [], fake: typeof fetch = (_, how) => { seen.push(how?.credentials); return Promise.resolve(new Response('{}')) }
    await createClient({ base: 'http://x/v1', fetch: fake }).get('/restaurant')
    await createClient({ base: 'http://x/v1', fetch: fake, cookies: true }).get('/restaurant')
    expect(seen).toEqual(['omit', 'include'])
  })
  it('gives the reason of a refusal and does not ask again', async () => {
    let n = 0
    const api = createClient({ base: await serve((_, s) => { n++; s.statusCode = 409; s.end(refusal('ITEM_UNAVAILABLE')) }), waitMs: 1 })
    const e = await api.get('/restaurant').catch((x: unknown) => x)
    expect(e).toMatchObject({ code: 'ITEM_UNAVAILABLE', status: 409, requestId: 'r-1', details: { left: 2 } })
    expect(n).toBe(1)
  })
  it('repeats a payment that got no answer with the same key and the same content', async () => {
    const seen: string[] = []
    const base = await serve((q, s) => { void read(q).then((body) => { seen.push(`${String(q.headers['idempotency-key'])} ${body}`); if (seen.length < 3) q.socket.destroy(); else s.end('{"id":"p"}') }) })
    await createClient({ base, waitMs: 1 }).post('/staff/payments/cash', { key: 'k-1', body: cash })
    expect(seen).toHaveLength(3)
    expect(new Set(seen).size).toBe(1)
  })
  it('a payment without a key, or a wrong field, does not even compile', () => {
    const api = createClient({ base: 'http://127.0.0.1:1/v1' })
    // @ts-expect-error the key is missing
    const noKey = () => api.post('/staff/payments/cash', { body: cash })
    // @ts-expect-error no such field
    const wrong = () => api.post('/staff/branches', { body: { title: 'Saida' } })
    expect([noKey, wrong]).toHaveLength(2)
  })
  it('waits while the first try is still running', async () => {
    let n = 0
    const base = await serve((_, s) => { if (n++) return void s.end('{"id":"p"}'); s.statusCode = 409; s.end(refusal('IDEMPOTENCY_IN_PROGRESS')) })
    await createClient({ base, waitMs: 1 }).post('/staff/payments/cash', { key: 'k-1', body: cash })
    expect(n).toBe(2)
  })
  it('never repeats a change without a key by itself', async () => {
    let n = 0
    const base = await serve((q) => { n++; q.socket.destroy() })
    expect(await codeOf(createClient({ base, waitMs: 1 }).post('/staff/branches', { body: { name: 'Saida', nameAr: 'صيدا' } }))).toBe('OFFLINE')
    expect(n).toBe(1)
  })
  it('a page of a Wi-Fi network is no answer, and neither is a server that hangs', async () => {
    const wifi = await serve((_, s) => s.end('<html>Accept the terms</html>'))
    expect(await codeOf(createClient({ base: wifi, waitMs: 1 }).get('/restaurant'))).toBe('OFFLINE')
    server?.closeAllConnections(); server?.close()
    const hangs = await serve(() => undefined)
    expect(await codeOf(createClient({ base: hangs, waitMs: 1, timeoutMs: 40 }).get('/restaurant'))).toBe('OFFLINE')
  })
  it('stops when the screen is closed, without another try', async () => {
    let n = 0
    const off = new AbortController(), base = await serve(() => { n++; off.abort(new Error('closed')) })
    expect(await codeOf(createClient({ base, waitMs: 1 }).get('/restaurant', { signal: off.signal }))).toMatchObject({ message: 'closed' })
    expect(n).toBe(1)
  })
})

describe('live updates', () => {
  it('puts cut pieces together, comes back after a break and says where it was', async () => {
    const from: unknown[] = [], got: LiveEvent[] = []
    let opened = 0
    const base = await serve((q, s) => {
      from.push(q.headers['last-event-id'])
      s.writeHead(200, { 'Content-Type': 'text/event-stream' })
      if (from.length > 1) return void s.write('id: 8\nevent: order.updated\ndata: {"orderId":"b"}\n\n')
      s.write(': hello\n\nid: 7\nevent: order.upd')
      setTimeout(() => s.end('ated\ndata: {"orderId":"a"}\n\n'), 30)
    })
    const stop = createClient({ base, waitMs: 5 }).listen('/staff/orders/events', { event: (e) => got.push(e), open: () => { opened++ } })
    await until(() => got.length === 2)
    stop()
    expect(got).toEqual([{ id: '7', event: 'order.updated', data: { orderId: 'a' } }, { id: '8', event: 'order.updated', data: { orderId: 'b' } }])
    expect(from).toEqual([undefined, '7'])
    expect(opened).toBe(2)
  })
  it('gives up when signed out, keeps trying when the server is away', async () => {
    let n = 0
    const base = await serve((q, s) => { n++; if (n < 3) return void q.socket.destroy(); s.statusCode = 401; s.end(refusal('SESSION_EXPIRED')) })
    const lost: unknown[] = []
    createClient({ base, waitMs: 1 }).listen('/staff/orders/events', { event: () => undefined, lost: (e) => lost.push((e as ApiError).code ?? 'cut') })
    await until(() => lost.includes('SESSION_EXPIRED'))
    await new Promise((ok) => setTimeout(ok, 60))
    expect(n).toBe(3)
  })
})
