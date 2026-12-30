import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Prisma, SupportTicket, TicketStatus } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { Strict } from '../../limits.ts'
import { post } from '../../mail.ts'
import { emit } from '../../outbox.ts'
import { clean, wrong } from '../../text.ts'
import { branchFilter, whose } from '../access/access.ts'
import { KeyRing } from '../auth/secrets.ts'
import { pageAfter } from '../orders/orders.ts'

const shown = ({ id, subject, message, status, createdAt }: SupportTicket) => ({ id, subject, message, status, createdAt })
const about = { user: { select: { fullName: true } }, order: { select: { branchId: true, orderNumber: true, contactName: true } } } satisfies Prisma.SupportTicketInclude
/** The staff also see who wrote, about what, and what was answered. */
const forStaff = (t: Prisma.SupportTicketGetPayload<{ include: typeof about }>) => ({ ...shown(t), contact: t.contact, customerName: t.user?.fullName ?? t.order?.contactName ?? null, orderNumber: t.order ? String(t.order.orderNumber) : null, reply: t.reply, repliedAt: t.repliedAt })
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), isPhone = (s: string) => /^\+[1-9]\d{6,14}$/.test(s)

/** Complaints and questions. */
export class Tickets {
  private readonly db: Database
  private readonly ring: KeyRing
  constructor(db: Database, ring: KeyRing) { this.db = db; this.ring = ring }

  async add({ body }: Input<{ contact: string; subject: string; message: string; orderId?: string }>) {
    const { subject, message, orderId, ...b } = clean(body), who = whose(), phone = b.contact.replace(/[\s()-]/g, ''), contact = isPhone(phone) ? phone : b.contact.toLowerCase()
    if (!isPhone(contact) && !isEmail(contact)) throw wrong('contact', 'format')
    if (!subject) throw wrong('subject', 'required')
    if (!message) throw wrong('message', 'required')
    return this.db.transaction(async (tx) => {
      const order = orderId === undefined ? null : await tx.order.findFirst({ where: { id: orderId, ...who }, select: { branchId: true } })
      if (orderId !== undefined && !order) throw wrong('orderId', 'unknown')
      const t = await tx.supportTicket.create({ data: { id: newId(), userId: 'userId' in who ? who.userId : null, orderId: orderId ?? null, contact, subject, message } })
      await emit(this.db, { type: 'ticket.added', about: t.id, data: {}, ...(order ? { live: [`branch:${order.branchId}`] } : {}) })
      return shown(t)
    })
  }
  /** One about an order belongs to its branch, one without an order to whoever works in all of them. */
  private mine() { const branches = branchFilter('support.manage'); return branches ? { order: { branchId: { in: branches } } } : {} }
  /** The newest first. */
  async list({ query }: Input) {
    const limit = Number(query['limit'] ?? 20), after = pageAfter(query['cursor']), { open } = query as { open?: boolean }, waiting: TicketStatus[] = ['OPEN', 'IN_PROGRESS']
    const rows = await this.db.q.supportTicket.findMany({ where: { ...this.mine(), ...(open === undefined ? {} : { status: open ? { in: waiting } : { notIn: waiting } }), ...(after ? { id: { lt: after } } : {}) }, include: about, orderBy: { id: 'desc' }, take: limit + 1 })
    return { items: rows.slice(0, limit).map(forStaff), nextCursor: rows.length > limit ? rows[limit - 1]?.id ?? null : null }
  }
  /** The answer goes by email. Whoever left a phone number is called. */
  edit({ params, body }: Input<{ status: TicketStatus; reply?: string }>) {
    const id = params['id'] ?? '', { status, reply } = clean(body), isOver = status === 'RESOLVED' || status === 'CLOSED'
    return this.db.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${id}::uuid FOR UPDATE`
      const old = await tx.supportTicket.findFirst({ where: { id, ...this.mine() }, include: about })
      if (!old) throw new DomainError('NOT_FOUND')
      if (reply && !isEmail(old.contact)) throw wrong('reply', 'noEmail')
      if (reply) await post(this.db, this.ring.keys, { to: old.contact, subject: `Your message · رسالتك: \u2068${old.subject}\u2069`, en: `Thank you for writing to Habibizza. Our answer:\n\n${reply}`, ar: `شكرًا لتواصلك مع حبيبيتزا. جوابنا:\n\n${reply}` })
      const t = await tx.supportTicket.update({ where: { id }, data: { status, resolvedAt: isOver ? old.resolvedAt ?? new Date() : null, ...(reply ? { reply, repliedAt: new Date() } : {}) }, include: about })
      await record(this.db, { action: 'ticket.changed', entity: 'ticket', entityId: id, ...(old.order ? { branchId: old.order.branchId } : {}), changes: { from: old.status, to: status, answered: Boolean(reply) } })
      return forStaff(t)
    })
  }
}
Inject(Database)(Tickets, undefined, 0)
Inject(KeyRing)(Tickets, undefined, 1)
Controller()(Tickets)
route(Tickets, 'add', 'POST /support/tickets', Strict(5))
route(Tickets, 'list', 'GET /staff/tickets')
route(Tickets, 'edit', 'PATCH /staff/tickets/{id}')
