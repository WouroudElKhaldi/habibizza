import { Controller, Inject } from '@nestjs/common'
import { businessDay, setting } from '../../business.ts'
import type { Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { PaymentMethod } from '../../generated/prisma/enums.ts'
import { route, type Input, type Next, type Request, type Response } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Limits, Strict } from '../../limits.ts'
import { wrong } from '../../text.ts'
import { me, mustBeIn, whose } from '../access/access.ts'
import { KeyRing, makeTicket, readTicket } from '../auth/secrets.ts'
import { difference, handOut, toText, type Cash } from '../cash/cash.rules.ts'
import { openDrawer, till } from '../cash/cash.ts'
import { dueOf } from '../orders/adjust.rules.ts'
import { lockOrder, moveOrder } from '../orders/move.ts'
import { fromSecondCurrency } from '../pricing/pricing.rules.ts'
import { Books } from './books.ts'
import { checkWay, isCash } from './ways.ts'
import { isOpen, isPaid, isWrong, LINK_MINUTES, tipIn } from './payments.rules.ts'
import { asked, PretendWhish, type PaymentProvider } from './provider.ts'
import { paymentsForStaff } from './staff-list.ts'

export class PayAt { readonly provider: PaymentProvider; readonly url: string; constructor(provider: PaymentProvider, url: string) { this.provider = provider; this.url = url } }
type Tipped = { tipMinor: bigint } | null
type Row = { id: string; status: string; method: string; amountMinor: bigint; refundedMinor: bigint; currency: string; order: Tipped; billShare: Tipped }
/** What `shown` needs beside the payment. */
export const withTip = { order: { select: { tipMinor: true } }, billShare: { select: { tipMinor: true } } } as const
/** Guests read this too: how much went back, never who asked for it or why. */
export const shown = (p: Row) => ({ id: p.id, status: p.status, method: p.method, amountMinor: Number(p.amountMinor), tipMinor: Number(tipIn(p.amountMinor, (p.order ?? p.billShare)?.tipMinor ?? 0n)), refundedMinor: Number(p.refundedMinor), currency: p.currency })
type Money = { currency: string; amountMinor: number }[]
type AtTill = { orderId?: string; billShareId?: string; tipMinor?: number }

/** A small page of our own for the moments around the page of the provider. Every text is ours, nothing comes from the address. */
const page = (en: string, ar: string, more = '') => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>Habibizza</title><body style="font:1.1rem system-ui;text-align:center;padding:4rem 1.5rem"><p>${en}</p><p lang="ar" dir="rtl">${ar}</p>${more}`
const html = (res: Response, status: number, body: string) => { res.statusCode = status; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'"); res.end(body) }

export class Payments {
  private readonly books: Books
  private readonly limits: Limits
  private readonly ring: KeyRing
  private readonly at: PayAt
  constructor(books: Books, limits: Limits, ring: KeyRing, at: PayAt) { this.books = books; this.limits = limits; this.ring = ring; this.at = at }
  private get db() { return this.books.db }
  /** The first address the guest opens is ours. Only there the provider is asked for its page, because that never happens inside a transaction. */
  private address(paymentId: string) { return `${this.at.url}/pay/${makeTicket(this.ring.keys, 'pay', 86_400, { paymentId })}` }

  /** Writes a new payment that waits for its money. Call it in the transaction of the order or of the part of a bill. */
  async start(target: { orderId: string } | { billShareId: string }, method: PaymentMethod, amountMinor: bigint, currency: string) {
    if (!this.db.inTransaction) throw new Error('A payment is saved together with what it pays')
    if (method === 'ONLINE_CARD') throw wrong('paymentMethod', 'off')
    const qrText = method === 'WHISH_QR' ? await setting(this.db, 'payments.whishQrText') : undefined
    if (qrText === '') throw wrong('paymentMethod', 'off')
    const online = method === 'WHISH', p = await this.db.q.payment.create({ data: { id: newId(), ...target, method, provider: online ? this.at.provider.name : isCash(method) ? 'cash' : 'whish-qr', amountMinor, currency, nextCheckAt: online ? new Date(Date.now() + LINK_MINUTES * 60_000) : null } })
    return { paymentId: p.id, status: p.status, ...(online ? { redirectUrl: this.address(p.id) } : {}), ...(qrText ? { qrText } : {}) }
  }
  /** One more try, or another way to pay, while the order waits for its money. */
  retry({ params, body }: Input<{ paymentMethod: PaymentMethod }>) {
    const who = whose(), id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      const { facts, branchId } = await lockOrder(this.db, id), o = await tx.order.findUniqueOrThrow({ where: { id }, include: { payments: true, adjustments: true } }), due = dueOf(o)
      if (('userId' in who ? o.userId !== who.userId : o.cartId !== who.cartId) || o.fulfilment === 'DINE_IN') throw new DomainError('NOT_FOUND')
      if (o.payments.some((p) => isPaid(p.status))) throw new DomainError('ALREADY_PAID')
      if (o.payments.some(isWrong)) throw new DomainError('WRONG_AMOUNT')
      if (o.payments.some((p) => isOpen(p.status)) || !['PENDING', 'PAYMENT_FAILED'].includes(facts.status)) throw new DomainError('ORDER_STATE_INVALID')
      const method = body.paymentMethod
      await checkWay(this.db, method, { ...o, totalMinor: due }, await tx.branch.findUniqueOrThrow({ where: { id: branchId } }))
      await tx.order.update({ where: { id }, data: { paymentMethod: method } })
      if (facts.status === 'PAYMENT_FAILED') await moveOrder(this.db, id, 'PENDING', { type: 'CUSTOMER' })
      return this.start({ orderId: id }, method, due, o.currency)
    })
  }

  /** Asks the provider, outside of every transaction, and writes what it said. */
  async check(id: string) {
    const p = await this.db.apart.payment.findUnique({ where: { id }, select: { providerReference: true } })
    if (!p) return
    // Nobody opened the link, so there is nobody to ask.
    await this.books.settle(id, p.providerReference ? await asked(this.at.provider.getStatus(p.providerReference)) : { status: 'PENDING' })
  }
  /** For everything that anybody can call as often as they like: the provider hears one question in 2 seconds. */
  private async checkSoon(id: string) { if (await this.limits.first('pay-check', id, 2)) await this.check(id) }
  async one({ params }: Input) {
    const order = whose(), find = () => this.db.q.payment.findFirst({ where: { id: params['id'] ?? '', order }, include: withTip }), p = await find()
    if (!p) throw new DomainError('NOT_FOUND')
    if (p.method !== 'WHISH' || !p.providerReference || !isOpen(p.status)) return shown(p)
    await this.checkSoon(p.id)
    return shown(await find() ?? p)
  }

  /** Outside /v1. `/pay/<ticket>` leads to the provider, `/back` is where the guest returns, `/told` is what the provider calls. None of them is believed. */
  readonly door = (req: Request, res: Response, next: Next) => {
    const [, kind, ticket = '', step] = (req.url ?? '').split('?')[0]?.split('/') ?? []
    if (kind === 'pay' && (req.method === 'GET' || step === 'told')) this.pay(ticket, step, res).catch(next)
    else if (kind === 'pretend-whish' && this.at.provider instanceof PretendWhish) this.pretend(this.at.provider, ticket, req, res).catch(next)
    else next()
  }
  private async pay(ticket: string, step: string | undefined, res: Response) {
    const t = readTicket<{ paymentId: string }>(this.ring.keys, 'pay', ticket)
    if (!t || t === 'late') throw new DomainError('NOT_FOUND')
    const id = t.paymentId
    if (step) await this.checkSoon(id)
    if (step === 'told') { res.statusCode = 204; res.end(); return }
    const read = () => this.db.apart.payment.findUniqueOrThrow({ where: { id }, include: { order: { select: { status: true, payments: { select: { status: true, failureCode: true } } } }, billShare: { select: { status: true, payments: { select: { status: true, failureCode: true } } } } } }), p = await read()
    const isOver = ({ status, order, billShare }: typeof p) => !isOpen(status) || !['PENDING', 'DRAFT', 'LOCKED'].includes((order ?? billShare)?.status ?? '') || (order ?? billShare)?.payments.some((x) => isPaid(x.status) || isWrong(x)) === true
    const over = () => html(res, 409, page('This payment is over. Please go back to the app.', 'انتهت عملية الدفع هذه. عُد إلى التطبيق من فضلك.'))
    if (step === 'back') { html(res, 200, isPaid(p.status) ? page('Thank you, it is paid. You can go back to the app.', 'شكرًا، تم الدفع. يمكنك العودة إلى التطبيق.') : page('You can go back to the app. It shows whether the payment worked.', 'يمكنك العودة إلى التطبيق، وسترى فيه إن تم الدفع.')); return }
    if (isOver(p)) { over(); return }
    const base = `${this.at.url}/pay/${ticket}`
    let made: { redirectUrl: string; reference: string }
    try { made = await this.at.provider.createPayment({ paymentId: id, amountMinor: p.amountMinor, currency: p.currency, returnUrl: `${base}/back`, callbackUrl: `${base}/told` }) } catch { html(res, 503, page('The payment page does not answer. Please try again in a moment.', 'صفحة الدفع لا تستجيب. حاول مرة أخرى بعد قليل.', `<p><a href="${base}">↻</a></p>`)); return }
    await this.db.apart.payment.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'REQUIRES_ACTION', providerReference: made.reference, nextCheckAt: new Date(Date.now() + 5_000) } })
    // The till may have taken the money while the provider was asked. Nobody would ever look for a second payment there.
    if (isOver(await read())) { over(); return }
    res.statusCode = 303; res.setHeader('Location', made.redirectUrl); res.end()
  }
  /** Stands in for the page of Whish on a developer's computer. */
  private async pretend(whish: PretendWhish, reference: string, req: Request, res: Response) {
    const k = await whish.read(reference), how = new URL(req.url ?? '', this.at.url).searchParams.get('do')
    if (!k) throw new DomainError('NOT_FOUND')
    if (req.method !== 'POST') {
      const button = (what: string, en: string) => `<form method="post" action="/pretend-whish/${k.paymentId}?do=${what}"><button style="font:inherit;margin:.4rem;padding:.7rem 1.4rem">${en}</button></form>`
      html(res, 200, page('Pretended Whish. No real money moves here.', 'صفحة تجريبية، لا يُدفع فيها أي مبلغ حقيقي.', button('pay', 'Pay · ادفع') + button('fail', 'Refuse · ارفض') + button('less', 'Pay one cent less') + button('away', 'Whish is away'))); return
    }
    await whish.behave(reference, how === 'pay' ? { status: 'CAPTURED' } : how === 'fail' ? { status: 'FAILED' } : how === 'less' ? { status: 'CAPTURED', amountMinor: String(BigInt(k.amount) - 1n) } : { status: 'BROKEN' })
    res.statusCode = 303; res.setHeader('Location', k.returnUrl); res.end()
  }
  /** The address of the contract. It names no payment, so it only makes the worker look at once. */
  async callback() { await this.db.q.$executeRaw`UPDATE payments SET next_check_at = now() WHERE next_check_at > now() AND status = 'REQUIRES_ACTION' AND updated_at < now() - interval '5 seconds'` }
  /** Whish signs nothing that we know of, and there is no card company yet. So every notice is refused, until there is a signature to check. */
  webhook(): never { throw new DomainError('SIGNATURE_INVALID') }

  list(input: Input) { return paymentsForStaff(this.db, input) }
  /** Our own QR code: a person looks at the phone of the restaurant and says that the money is there. */
  confirm({ params }: Input) {
    return this.db.transaction(async (tx) => {
      const l = await this.books.lock(params['id'] ?? ''), { p } = l
      mustBeIn('payments.take', l.branchId)
      if (p.capturedAt) throw new DomainError('ALREADY_PAID')
      if (p.method !== 'WHISH_QR') throw new DomainError('ORDER_STATE_INVALID')
      await tx.payment.update({ where: { id: p.id }, data: { collectedByUserId: me().userId } })
      await this.books.settle(p.id, { status: 'CAPTURED', amountMinor: p.amountMinor, currency: p.currency })
      return shown(await tx.payment.findUniqueOrThrow({ where: { id: p.id }, include: withTip }))
    })
  }

  /** Read only when it is held: the guest may change the tip at this moment. */
  private async lockShare(tx: Tx, id: string, tipMinor: number | undefined) {
    await tx.$queryRaw`SELECT id FROM bill_shares WHERE id = ${id}::uuid FOR UPDATE`
    if (tipMinor !== undefined) await tx.billShare.updateMany({ where: { id }, data: { tipMinor } })
    return tx.billShare.findUnique({ where: { id } })
  }
  /** An order or a part of a bill that somebody of the staff takes the money for: locked, not paid yet, with what is owed. */
  private async atTill(tx: Tx, body: AtTill) {
    if ((body.orderId === undefined) === (body.billShareId === undefined)) throw wrong('orderId', 'one')
    const share = body.billShareId ? await this.lockShare(tx, body.billShareId, body.tipMinor) : null, target = share ? { billShareId: share.id } : { orderId: body.orderId ?? '' }
    if (!share && !body.orderId) throw new DomainError('NOT_FOUND')
    const order = share ? null : (await lockOrder(this.db, target.orderId ?? ''), await tx.order.findUniqueOrThrow({ where: { id: target.orderId ?? '' }, include: { branch: true, adjustments: true } }))
    const branch = order?.branch ?? (await tx.tableSession.findUniqueOrThrow({ where: { id: share?.sessionId ?? '' }, include: { table: { include: { branch: true } } } })).table.branch
    mustBeIn('payments.take', branch.id)
    if (order?.fulfilment === 'DINE_IN') throw new DomainError('ORDER_STATE_INVALID')
    if (order && body.tipMinor) throw wrong('tipMinor', 'order')
    const due = order ? dueOf(order) : (share?.amountMinor ?? 0n) + (share?.tipMinor ?? 0n), currency = order?.currency ?? share?.currency ?? ''
    const before = await tx.payment.findMany({ where: target })
    if (before.some((p) => isPaid(p.status))) throw new DomainError('ALREADY_PAID')
    if (before.some(isWrong)) throw new DomainError('WRONG_AMOUNT')
    // The guest may be paying on the phone at this moment.
    if (before.some((p) => isOpen(p.status) && p.providerReference)) throw new DomainError('SHARE_LOCKED')
    /** The payment that waits takes this way now, or a new one starts. */
    const by = async (method: PaymentMethod, provider: string) => {
      const open = before.find((p) => isOpen(p.status)), { id } = open ? await tx.payment.update({ where: { id: open.id }, data: { method, provider, amountMinor: due, nextCheckAt: null } }) : await tx.payment.create({ data: { id: newId(), ...target, method, provider, amountMinor: due, currency } }), l = await this.books.lock(id)
      if (!l.wanted) throw new DomainError('ORDER_STATE_INVALID')
      if (order && order.paymentMethod !== method) await tx.order.update({ where: { id: order.id }, data: { paymentMethod: method } })
      return l
    }
    return { share, order, branch, due, by }
  }
  /** Somebody of the staff has seen the money on our own Whish account. No drawer: nothing goes into it. */
  qr({ body }: Input<AtTill>) {
    const { userId } = me()
    return this.db.transaction(async (tx) => {
      const { order, branch, by } = await this.atTill(tx, body)
      if (!(await setting(this.db, 'payments.whishQrText'))) throw wrong('paymentMethod', 'off')
      if (order) await checkWay(this.db, 'WHISH_QR', order, branch)
      const l = await by('WHISH_QR', 'whish-qr')
      await this.books.capture(l, { collectedByUserId: userId })
      return shown(await tx.payment.findUniqueOrThrow({ where: { id: l.p.id }, include: withTip }))
    })
  }

  /** Cash in one or two currencies, into the drawer of whoever takes it (BR-11, UC-06). */
  cash({ body }: Input<AtTill & { tendered: Money; changeCurrency?: string }>) {
    const { userId } = me()
    return this.db.transaction(async (tx) => {
      const { share, order, branch, due, by } = await this.atTill(tx, body), drawer = await openDrawer(tx, userId)
      if (!drawer || drawer.branchId !== branch.id) throw new DomainError('NO_OPEN_SHIFT')
      const l = await by(share ? 'CASH_AT_TABLE' : order?.fulfilment === 'DELIVERY' ? 'CASH_ON_DELIVERY' : 'CASH_ON_PICKUP', 'cash')

      const t = await till(this.db), given: Cash = {}
      for (const { currency: c, amountMinor } of body.tendered) { if (![t.currency, t.second?.currency].includes(c) || c in given) throw wrong('tendered', 'currency'); given[c] = BigInt(amountMinor) }
      if (body.changeCurrency && ![t.currency, t.second?.currency].includes(body.changeCurrency)) throw wrong('changeCurrency', 'currency')
      const second = t.second, half = second ? fromSecondCurrency(second.rate.step / 2n, second.rate) + 1n : 0n, value = (given[t.currency] ?? 0n) + (second ? fromSecondCurrency(given[second.currency] ?? 0n, second.rate) : 0n)
      // Pound notes stop at 1,000, so up to half a note short still counts as exact.
      if (value + (given[second?.currency ?? ''] ? half : 0n) < due) throw new DomainError('AMOUNT_TOO_LOW', { missingMinor: Number(due - value) })
      const over = value > due ? value - due : 0n, { cash, kept } = handOut(over, t, second !== undefined && body.changeCurrency === second.currency), usesRate = [given, cash].some((c) => (c[second?.currency ?? ''] ?? 0n) > 0n)
      // An old rate loses money on every sale, so a person confirms it each day (docs/team/till-lessons.md).
      if (usesRate && t.rateSince && businessDay(t.rateSince, branch.timezone) !== businessDay(new Date(), branch.timezone)) throw wrong('tendered', 'rateOfToday')
      await this.books.capture(l, { tendered: toText(given), changeGiven: toText(cash), exchangeRate: t.rate ?? null, roundingMinor: value - due - over + kept, cashShiftId: drawer.id, collectedByUserId: userId })
      return { payment: shown(await tx.payment.findUniqueOrThrow({ where: { id: l.p.id }, include: withTip })), change: Object.entries(difference(cash, {})).map(([c, amount]) => ({ currency: c, amountMinor: Number(amount) })) }
    })
  }

  /** For the worker: takes what is due, asks outside of the transaction, and says whether there was anything. */
  async round() {
    const due = await this.db.apart.$queryRaw<{ id: string }[]>`
      UPDATE payments SET next_check_at = now() + interval '1 minute' WHERE id IN (SELECT id FROM payments WHERE next_check_at <= now() ORDER BY next_check_at LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING id`
    const back = await this.db.apart.$queryRaw<{ id: string; amount_minor: bigint; provider_reference: string }[]>`
      UPDATE refunds r SET next_check_at = now() + interval '1 minute' FROM payments p WHERE p.id = r.payment_id AND p.provider_reference IS NOT NULL
      AND r.id IN (SELECT id FROM refunds WHERE next_check_at <= now() ORDER BY next_check_at LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING r.id, r.amount_minor, p.provider_reference`
    await Promise.all([
      ...due.map(({ id }) => this.check(id)),
      // The number of our refund makes a second call harmless. No answer: it is asked again in a minute.
      ...back.map(async (r) => { let a; try { a = await this.at.provider.refund({ reference: r.provider_reference, refundId: r.id, amountMinor: r.amount_minor }) } catch { return } await this.books.finish(r.id, a) }),
    ])
    return due.length + back.length > 0
  }
}

for (const [i, part] of [Books, Limits, KeyRing, PayAt].entries()) Inject(part)(Payments, undefined, i)
Controller()(Payments)
route(Payments, 'retry', 'POST /orders/{id}/payments', Strict())
route(Payments, 'one', 'GET /payments/{id}')
route(Payments, 'callback', 'GET /payments/callback/{provider}')
route(Payments, 'webhook', 'POST /payments/webhook/{provider}')
route(Payments, 'list', 'GET /staff/payments')
route(Payments, 'cash', 'POST /staff/payments/cash')
route(Payments, 'qr', 'POST /staff/payments/qr')
route(Payments, 'confirm', 'POST /staff/payments/{id}/confirm')
