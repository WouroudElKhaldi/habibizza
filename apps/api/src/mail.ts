import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Database } from './database.ts'
import type { Handler } from './outbox.ts'
import { emit } from './outbox.ts'
import { seal, unseal, type Keys } from './modules/auth/secrets.ts'

/** Every letter holds both languages, so nobody gets one they cannot read. */
export type Letter = { to: string; subject: string; en: string; ar: string }
export type Send = (letter: Letter, id: string) => Promise<void>

/** Only for local work: the letter becomes a file. `readSettings` refuses it in production. */
export const fakeSend: Send = async (letter, id) => {
  const folder = path.resolve(import.meta.dirname, '../../../infra/local/mail')
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, `${id}.txt`), `To: ${letter.to}\nSubject: ${letter.subject}\n\n${letter.en}\n\n${letter.ar}\n`)
}

/** A name in EMAIL_PROVIDER is not a sender yet. Without this line letters with codes would silently become files on a real server. */
export function senderFor(production: boolean): Send {
  if (production) throw new Error('Not started: there is no real sender of email yet, only the pretended one')
  return fakeSend
}

/** Sent after the change is saved, and again when the mail server is away. Address and code are stored encrypted. */
export const post = (db: Database, keys: Keys, letter: Letter) => emit(db, { type: 'mail.send', data: { sealed: seal(keys, 'mail', JSON.stringify(letter)) } })
export const mailJob = (keys: Keys, send: Send): Handler => async (job) => {
  const text = typeof job.data['sealed'] === 'string' ? unseal(keys, 'mail', job.data['sealed']) : undefined
  if (!text) throw new Error('A letter that cannot be opened')
  await send(JSON.parse(text) as Letter, job.id)
}
