import { get } from 'node:http'

/** Asks as a phone or a browser does that kept the answer. `fetch` of Node would add "no-cache", and then the whole answer comes again. */
export const askAgain = (url: string, etag: string | null) => new Promise<[status: number | undefined, text: string]>((done, fail) => {
  get(url, { headers: { 'if-none-match': etag ?? '' } }, (res) => { let text = ''; res.setEncoding('utf8').on('data', (t: string) => { text += t }).on('end', () => done([res.statusCode, text])) }).on('error', fail)
})
