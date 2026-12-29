import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { freshDatabase } from './database.ts'
import { start } from './start.ts'

let s: Awaited<ReturnType<typeof start>>, root = '', photo: Buffer
const folder = mkdtempSync(path.join(tmpdir(), 'hbz-media-'))
beforeAll(async () => {
  s = await start(await freshDatabase('base_media'), { signIn: async (req) => (req.headers['x-test-person'] ? { who: 'user:chef' } : undefined) }, { MEDIA_DIR: folder, JOBS: 'apart' })
  root = s.base.replace('/v1', '')
  // Larger than allowed, lying on its side, and with a secret in the camera data.
  photo = await sharp({ create: { width: 3_000, height: 1_500, channels: 3, background: 'tomato' } }).withExif({ IFD0: { Copyright: 'secret-place' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer()
})
afterAll(async () => { await s.app.close(); rmSync(folder, { recursive: true, force: true }) })

type Link = { uploadUrl: string; storageKey: string }
const ask = async (contentType: string, sizeBytes: number) => JSON.parse((await s.call('POST', '/staff/media', { contentType, sizeBytes, purpose: 'GALLERY' }, { 'x-test-person': 'chef' })).text) as Link
const put = async (link: Link | string, body: Buffer) => { const res = await fetch((typeof link === 'string' ? link : link.uploadUrl).replace(/^https?:\/\/[^/]+/, root), { method: 'PUT', body: new Uint8Array(body) }); return [res.status, res.status === 204 ? '' : ((await res.json()) as { error: { code: string; details?: { rule?: string } } }).error] as const }

describe('a picture', () => {
  it('is saved anew: smaller, upright and without hidden data', async () => {
    const link = await ask('image/jpeg', photo.length)
    expect(photo.includes('secret-place')).toBe(true)
    expect(await put(link, photo)).toEqual([204, ''])
    const res = await fetch(`${root}/${link.storageKey}`), saved = Buffer.from(await res.arrayBuffer()), about = await sharp(saved).metadata()
    expect([about.format, about.width, about.height, about.exif]).toEqual(['webp', 1_024, 2_048, undefined])
    expect(saved.includes('secret-place')).toBe(false)
    expect([res.headers.get('content-type'), res.headers.get('content-security-policy'), res.headers.get('x-content-type-options')]).toEqual(['image/webp', "default-src 'none'; sandbox", 'nosniff'])
    // The link worked once.
    expect(await put(link, photo)).toMatchObject([422, { code: 'FILE_NOT_ALLOWED', details: { rule: 'used' } }])
  })
  it.each([
    ['a web page called a picture', Buffer.from('<html><script>alert(1)</script></html>'), 'type'], ['a drawing with code', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), 'type'],
    ['half a picture', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('not really')]), 'unreadable'], ['more than was said', Buffer.alloc(5_000, 1), 'size'],
  ])('is refused when it is %s, and nothing is kept', async (_, body, rule) => {
    const before = readdirSync(folder).length
    expect(await put(await ask('image/jpeg', Math.min(body.length, 4_000)), body)).toMatchObject([422, { code: 'FILE_NOT_ALLOWED', details: { rule } }])
    expect(readdirSync(folder).length).toBe(before)
  })
  it('of enormous size when unpacked is refused', async () => {
    const bomb = await sharp({ create: { width: 9_000, height: 9_000, channels: 3, background: 'white' } }).png({ compressionLevel: 9 }).toBuffer()
    expect(await put(await ask('image/png', bomb.length), bomb)).toMatchObject([422, { details: { rule: 'unreadable' } }])
  })
  it('needs a real link that is not too old, and a person', async () => {
    const link = await ask('image/jpeg', photo.length), [text = '', mark = ''] = link.uploadUrl.split('/').pop()?.split('.') ?? []
    const other = Buffer.from(Buffer.from(text, 'base64url').toString().replace(/media\/[^"]+/, 'media/../../evil.webp')).toString('base64url')
    expect((await put(`${root}/upload/${other}.${mark}`, photo))[0]).toBe(404)
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000)
    try { expect(await put(link, photo)).toMatchObject([422, { details: { rule: 'expired' } }]) } finally { vi.restoreAllMocks() }
    expect((await s.call('POST', '/staff/media', { contentType: 'image/png', sizeBytes: 5, purpose: 'GALLERY' })).status).toBe(401)
    expect((await s.call('POST', '/staff/media', { contentType: 'image/svg+xml', sizeBytes: 5, purpose: 'GALLERY' }, { 'x-test-person': 'chef' })).status).toBe(422)
  })
  it('cannot be used to read other files', async () => { for (const p of ['/media/..%2f..%2fpackage.json', '/media/', '/media/x.webp', '/media/00000000-0000-7000-8000-000000000000.webp']) expect((await fetch(root + p)).status).toBe(404) })
})
