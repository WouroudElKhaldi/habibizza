import { expect } from 'vitest'

/** Reads a live line until the text appears or it ends. */
export async function listen(address: string, headers: Record<string, string>) {
  const res = await fetch(address, { headers }), reader = res.body?.getReader(), decode = new TextDecoder()
  let text = '', ended = false
  void (async () => { for (;;) { const x = await reader?.read(); if (!x || x.done) break; text += decode.decode(x.value) } ended = true })().catch(() => { ended = true })
  return { status: res.status, has: (what: string) => expect.poll(() => text, { timeout: 8_000 }).toContain(what), over: () => expect.poll(() => ended, { timeout: 8_000 }).toBe(true), text: () => text, close: () => reader?.cancel() }
}
