import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { mkdir, open, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { Controller, Inject } from '@nestjs/common'
import sharp from 'sharp'
import { DomainError } from './errors.ts'
import { route, type Input, type Next, type Request, type Response } from './http.ts'
import { newId } from './ids.ts'
import type { Settings } from './settings.ts'

type Kind = 'image/webp' | 'image/png' | 'image/jpeg'
type Pass = { key: string; type: Kind; max: number; until: number }
const MINUTES = 10, SIDE = 2_048, no = (rule: string) => new DomainError('FILE_NOT_ALLOWED', { rule })
/** By the first bytes, whatever the name or the header says. Anything else never reaches the picture reader. */
const kindOf = (b: Buffer): Kind | undefined => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'image/png' : b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'image/jpeg' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : undefined

/** Pictures of the menu, as files on the disk of the server. A person gets a link that works once, for one file, for ten minutes. */
export class Media {
  private readonly settings: Settings
  private readonly secret: Buffer
  constructor(settings: Settings) { this.settings = settings; this.secret = createHash('sha256').update(`uploads ${settings.databaseUrl}`).digest() }
  private sign(text: string) { return createHmac('sha256', this.secret).update(text).digest() }

  link({ contentType, sizeBytes }: { contentType: Kind; sizeBytes: number }) {
    const key = `media/${newId()}.webp`, until = Date.now() + MINUTES * 60_000
    const text = Buffer.from(JSON.stringify({ key, type: contentType, max: sizeBytes, until } satisfies Pass)).toString('base64url')
    return { uploadUrl: `${this.settings.publicUrl}/upload/${text}.${this.sign(text).toString('base64url')}`, storageKey: key, expiresAt: new Date(until).toISOString() }
  }
  private read(ticket: string): Pass {
    const [text = '', mark = ''] = ticket.split('.'), given = Buffer.from(mark, 'base64url'), right = this.sign(text)
    if (given.length !== right.length || !timingSafeEqual(given, right)) throw new DomainError('NOT_FOUND')
    const pass = JSON.parse(Buffer.from(text, 'base64url').toString()) as Pass
    if (pass.until < Date.now()) throw no('expired')
    return pass
  }
  private file(key: string) { return path.join(this.settings.mediaFolder, path.basename(key)) }

  /** Reads the picture and writes a new one from its pixels: hidden code, place and camera data do not survive that. */
  private async save(req: Request, ticket: string) {
    const pass = this.read(ticket), parts: Buffer[] = []
    let size = 0
    for await (const part of req as AsyncIterable<Buffer>) { size += part.length; if (size > pass.max) throw no('size'); parts.push(part) }
    const given = Buffer.concat(parts)
    if (kindOf(given) !== pass.type) throw no('type')
    let made: Buffer
    try { made = await sharp(given, { limitInputPixels: 40_000_000, failOn: 'error' }).rotate().resize({ width: SIDE, height: SIDE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer() } catch { throw no('unreadable') }
    await mkdir(this.settings.mediaFolder, { recursive: true })
    // "wx": a link that was used cannot replace the picture afterwards.
    const file = await open(this.file(pass.key), 'wx').catch((e: NodeJS.ErrnoException) => { throw e.code === 'EEXIST' ? no('used') : e })
    try { await file.writeFile(made) } catch (e) { await rm(this.file(pass.key), { force: true }); throw e } finally { await file.close() }
  }
  /** Outside /v1, because these are plain files and not part of the contract. */
  readonly door = (req: Request, res: Response, next: Next) => {
    const [, kind, name = ''] = (req.url ?? '').split('?')[0]?.split('/') ?? []
    if (kind === 'upload' && req.method === 'PUT') { this.save(req, name).then(() => { res.statusCode = 204; res.end() }, (e: unknown) => { res.setHeader('Connection', 'close'); next(e) }); return }
    if (kind === 'media' && req.method === 'GET' && /^[0-9a-f-]{36}\.webp$/.test(name)) {
      readFile(this.file(name)).then((b) => {
        for (const [k, v] of [['Content-Type', 'image/webp'], ['Cache-Control', 'public, max-age=31536000, immutable'], ['Content-Security-Policy', "default-src 'none'; sandbox"], ['Cross-Origin-Resource-Policy', 'cross-origin']] as const) res.setHeader(k, v)
        res.end(b)
      }, () => next(new DomainError('NOT_FOUND')))
      return
    }
    next()
  }
}

export class MediaController {
  private readonly media: Media
  constructor(media: Media) { this.media = media }
  link({ body }: Input<Parameters<Media['link']>[0]>) { return this.media.link(body) }
}
Inject(Media)(MediaController, undefined, 0)
Controller()(MediaController)
route(MediaController, 'link', 'POST /staff/media')
