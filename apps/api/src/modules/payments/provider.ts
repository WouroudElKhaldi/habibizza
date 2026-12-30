import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** With the amount that the provider has, because only equal money counts. */
export type Answer = { status: 'CAPTURED'; amountMinor: bigint; currency: string } | { status: 'PENDING' | 'FAILED' | 'REFUNDED' | 'UNKNOWN' }
export type RefundAnswer = 'SUCCEEDED' | 'PROCESSING' | 'NOT_SUPPORTED' | 'FAILED'
/** A company that takes money for us. Every call may be repeated: the same number of ours never makes a second payment or refund. */
export interface PaymentProvider {
  readonly name: string
  createPayment(p: { paymentId: string; amountMinor: bigint; currency: string; returnUrl: string; callbackUrl: string }): Promise<{ redirectUrl: string; reference: string }>
  getStatus(reference: string): Promise<Answer>
  refund(p: { reference: string; refundId: string; amountMinor: bigint }): Promise<RefundAnswer>
}
const TEN_SECONDS = 10_000
/** No answer, a late one or a broken one is unknown, and never "failed". */
export const asked = async (question: Promise<Answer>): Promise<Answer> => {
  let clock: NodeJS.Timeout | undefined
  try { return await Promise.race([question, new Promise<Answer>((done) => { clock = setTimeout(() => done({ status: 'UNKNOWN' }), TEN_SECONDS) })]) } catch { return { status: 'UNKNOWN' } } finally { clearTimeout(clock) }
}

export type Behaviour = { status: Answer['status'] | 'BROKEN'; amountMinor?: string; currency?: string; refund?: RefundAnswer | 'BROKEN' }
type Kept = Behaviour & { paymentId: string; amount: string; money: string; returnUrl: string; callbackUrl: string; refunds: Record<string, string> }
/**
 * Pretends to be Whish, as files, so that the API and the worker see the same. It is not the real thing: their document and test account are missing.
 * `readSettings` refuses it in production.
 */
export class PretendWhish implements PaymentProvider {
  readonly name = 'whish'
  private readonly folder: string
  private readonly publicUrl: string
  constructor(publicUrl: string, folder = path.resolve(import.meta.dirname, '../../../../../infra/local/whish')) { this.publicUrl = publicUrl; this.folder = folder }
  /** One after the other. The worker as its own program may find half a file: that is no answer, and it asks again. */
  private last: Promise<unknown> = Promise.resolve()
  private inTurn<T>(work: () => Promise<T>): Promise<T> { const mine = this.last.then(work, work); this.last = mine.catch(() => undefined); return mine }
  private file(reference: string) { return path.join(this.folder, `${path.basename(reference)}.json`) }
  private async load(reference: string): Promise<Kept | undefined> { return JSON.parse(await readFile(this.file(reference), 'utf8').catch(() => 'null')) as Kept ?? undefined }
  read(reference: string) { return this.inTurn(() => this.load(reference)) }
  private async write(reference: string, k: Kept) {
    await mkdir(this.folder, { recursive: true })
    await writeFile(this.file(reference), JSON.stringify(k))
  }
  async createPayment(p: { paymentId: string; amountMinor: bigint; currency: string; returnUrl: string; callbackUrl: string }) {
    const reference = p.paymentId
    await this.inTurn(async () => { if (!(await this.load(reference))) await this.write(reference, { status: 'PENDING', paymentId: p.paymentId, amount: String(p.amountMinor), money: p.currency, returnUrl: p.returnUrl, callbackUrl: p.callbackUrl, refunds: {} }) })
    return { redirectUrl: `${this.publicUrl}/pretend-whish/${reference}`, reference }
  }
  /** What the guest, or a test, does on the page of the provider. */
  behave(reference: string, how: Partial<Behaviour>) { return this.inTurn(async () => { const k = await this.load(reference); if (!k) throw new Error('No such payment'); await this.write(reference, { ...k, ...how }) }) }
  async getStatus(reference: string): Promise<Answer> {
    const k = await this.read(reference)
    if (!k) return { status: 'UNKNOWN' }
    if (k.status === 'BROKEN') throw new Error('Whish is away')
    return k.status === 'CAPTURED' ? { status: 'CAPTURED', amountMinor: BigInt(k.amountMinor ?? k.amount), currency: k.currency ?? k.money } : { status: k.status }
  }
  refund({ reference, refundId, amountMinor }: { reference: string; refundId: string; amountMinor: bigint }): Promise<RefundAnswer> { return this.inTurn(async () => {
    const k = await this.load(reference)
    if (!k || k.refund === 'BROKEN') throw new Error('Whish is away')
    const how = k.refund ?? 'SUCCEEDED'
    if (how === 'SUCCEEDED' && !k.refunds[refundId]) await this.write(reference, { ...k, refunds: { ...k.refunds, [refundId]: String(amountMinor) } })
    return how
  }) }
}
/** `PAYMENT_WHISH_MODE=live` is not a provider yet. Without this line a real server would show the pretended page. */
export function providerFor(production: boolean, publicUrl: string): PaymentProvider {
  if (production) throw new Error('Not started: there is no real Whish yet, only the pretended one')
  return new PretendWhish(publicUrl)
}
