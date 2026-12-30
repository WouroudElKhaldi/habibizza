import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { route, type Input, type Next, type Request, type Response } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Prisma } from '../../generated/prisma/client.ts'
import { Limits, Strict } from '../../limits.ts'
import { post } from '../../mail.ts'
import { blankGuests, blankOrders } from '../../retention.ts'
import { customer } from '../access/access.ts'
import { checkCode, endSessions, personName, spendCode } from '../auth/auth.ts'
import { checkPassword, KeyRing, makeTicket, readTicket } from '../auth/secrets.ts'

const over = ['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED'] as const
/** Where links in letters point to. A class, because that is what the modules ask for. */
export class PublicUrl { readonly url: string; constructor(url: string) { this.url = url } }

export class Users {
  private readonly db: Database
  private readonly ring: KeyRing
  private readonly limits: Limits
  private readonly address: PublicUrl
  constructor(db: Database, ring: KeyRing, limits: Limits, address: PublicUrl) { this.db = db; this.ring = ring; this.limits = limits; this.address = address }

  async read() {
    const u = await this.db.q.user.findUniqueOrThrow({ where: { id: customer().userId } })
    return { id: u.id, fullName: u.fullName, email: u.email ?? '', phone: u.phone, emailVerified: u.emailVerifiedAt !== null, phoneVerified: u.phoneVerifiedAt !== null, locale: u.locale === 'ar' ? 'ar' : 'en', marketingOptIn: u.marketingOptIn }
  }
  async edit({ body }: Input<{ fullName?: string; locale?: 'en' | 'ar'; marketingOptIn?: boolean }>) {
    await this.db.q.user.update({ where: { id: customer().userId }, data: { ...body, ...(body.fullName === undefined ? {} : { fullName: personName(body.fullName) }) } })
    return this.read()
  }

  /** What belongs to the person goes at once. Orders stay for the accounts, without name, number and address. */
  async remove({ body }: Input<{ password?: string; code?: string }>) {
    const { userId } = customer(), u = await this.db.apart.user.findUniqueOrThrow({ where: { id: userId } })
    // One of the two, says the contract. Whoever signs in by code may have no password.
    const byCode = body.code === undefined ? null : await checkCode(this.db, this.ring.keys, 'DELETE_ACCOUNT', u.email ?? '', body.code)
    if (!byCode) {
      await this.limits.tries('login', userId)
      if (!(await checkPassword(body.password ?? '', u.passwordHash)).ok) throw new DomainError('INVALID_CREDENTIALS')
      await this.limits.right('login', userId)
    }
    await this.db.transaction(async (tx) => {
      if (byCode) await spendCode(tx, byCode.id)
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`
      if (await tx.order.count({ where: { userId, status: { notIn: [...over] } } })) throw new DomainError('ORDER_IN_PROGRESS')
      if (u.email) await post(this.db, this.ring.keys, { to: u.email, subject: 'Your account was deleted · حُذف حسابك', en: 'Your Habibizza account and your personal data were deleted.', ar: 'حُذف حسابك وبياناتك الشخصية من حبيبيتزا.' })
      const mine = { where: { userId } }
      await endSessions(this.db, userId, 'DELETED')
      await tx.address.deleteMany(mine); await tx.device.deleteMany(mine); await tx.favorite.deleteMany(mine); await tx.recentlyViewed.deleteMany(mine); await tx.notification.deleteMany(mine); await tx.cart.deleteMany(mine)
      await tx.verificationCode.deleteMany({ where: { OR: [{ userId }, ...(u.email ? [{ destination: u.email }] : [])] } })
      // Also what they wrote before they had an account. The stars stay in the average of the dish.
      await tx.supportTicket.deleteMany({ where: { OR: [{ userId }, { order: { userId } }, ...(u.email ? [{ contact: u.email }] : [])] } })
      await tx.review.updateMany({ ...mine, data: { comment: null } })
      await blankGuests(tx, Prisma.sql`g.user_id = ${userId}::uuid`)
      await blankOrders(tx, mine.where)
      await tx.session.updateMany({ ...mine, data: { ipAddress: null, userAgent: null, deviceLabel: null } })
      await tx.user.update({ where: { id: userId }, data: { status: 'DELETED', deletedAt: new Date(), email: null, phone: null, fullName: null, passwordHash: null, marketingOptIn: false } })
      await record(this.db, { action: 'account.deleted', entity: 'user', entityId: userId })
    })
    return { status: 'ACCEPTED' }
  }

  /** The file is made when the link is opened, so no copy lies around. */
  async askCopy() {
    const { userId } = customer(), u = await this.db.q.user.findUniqueOrThrow({ where: { id: userId } })
    await this.limits.hit('copy', userId, 1, 86_400)
    const link = `${this.address.url}/copy/${makeTicket(this.ring.keys, 'copy', 86_400, { userId })}`
    await this.db.transaction(async () => {
      if (u.email) await post(this.db, this.ring.keys, { to: u.email, subject: 'Your data · بياناتك', en: `Here is a copy of everything we know about you. The link works for 24 hours:\n${link}`, ar: `هذه نسخة من كل ما نعرفه عنك. الرابط صالح لمدة 24 ساعة:\n${link}` })
      await record(this.db, { action: 'account.copy_asked', entity: 'user', entityId: userId })
    })
    return { status: 'ACCEPTED' }
  }
  /** Outside /v1: a link in a letter, for the browser. */
  readonly door = (req: Request, res: Response, next: Next) => {
    const ticket = req.method === 'GET' ? /^\/copy\/([\w-]+)$/.exec(req.url ?? '')?.[1] : undefined
    if (!ticket) { next(); return }
    this.copy(ticket).then((data) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="my-habibizza-data.json"')
      res.end(JSON.stringify(data, (_, v: unknown) => typeof v === 'bigint' ? Number(v) : v, 2))
    }, next)
  }
  private async copy(ticket: string) {
    const t = readTicket<{ userId: string }>(this.ring.keys, 'copy', ticket)
    if (!t || t === 'late') throw new DomainError('NOT_FOUND')
    const u = await this.db.q.user.findFirst({
      where: { id: t.userId, status: 'ACTIVE' },
      select: { fullName: true, email: true, phone: true, locale: true, marketingOptIn: true, createdAt: true, addresses: true, sessions: { select: { deviceLabel: true, ipAddress: true, createdAt: true, lastUsedAt: true } }, devices: { select: { platform: true, lastSeenAt: true } }, favorites: { select: { productId: true } }, reviews: true, notifications: { select: { title: true, body: true, createdAt: true } }, tickets: true,
        orders: { select: { orderNumber: true, status: true, contactName: true, contactPhone: true, contactEmail: true, deliveryAddress: true, deliveryNote: true, currency: true, totalMinor: true, createdAt: true, items: { select: { productName: true, variantName: true, quantity: true, lineTotalMinor: true } } } } },
    })
    if (!u) throw new DomainError('NOT_FOUND')
    return u
  }

  /** A phone that changes hands gets the messages of the new person only. */
  async phone({ body }: Input<{ pushToken: string; platform: string; appVersion: string }>) {
    const { userId } = customer(), data = { userId, platform: body.platform, appVersion: body.appVersion, lastSeenAt: new Date() }
    await this.db.q.device.upsert({ where: { pushToken: body.pushToken }, update: data, create: { id: newId(), pushToken: body.pushToken, ...data } })
  }
}
for (const [i, part] of [Database, KeyRing, Limits, PublicUrl].entries()) Inject(part)(Users, undefined, i)
Controller()(Users)
route(Users, 'read', 'GET /me')
route(Users, 'edit', 'PATCH /me')
route(Users, 'remove', 'DELETE /me', Strict(5))
route(Users, 'askCopy', 'POST /me/export', Strict(5))
route(Users, 'phone', 'POST /me/devices')
