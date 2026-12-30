import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { Database } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { post } from '../../mail.ts'
import { clean, wrong } from '../../text.ts'
import { emit } from '../../outbox.ts'
import type { Prisma } from '../../generated/prisma/client.ts'
import { endSessions, markOf, personName, type PasswordTicket } from '../auth/auth.ts'
import { allPermissions, holderOf } from '../auth/identity.ts'
import { KeyRing, makeTicket, type Keys } from '../auth/secrets.ts'
import { branchFilter, me } from './access.ts'
import { accessOf, branchesOf, covers, isOwner, mayGive, type Exception, type Holder } from './access.rules.ts'

type StaffInput = { fullName: string; email: string; phone?: string; jobTitle: string; branchId?: string; status?: 'ACTIVE' | 'SUSPENDED'; resetPin?: boolean; resetMfa?: boolean }
type AccessInput = { roles: { roleId: string; branchId?: string }[]; overrides: { permission: string; effect: 'ALLOW' | 'DENY'; expiresAt?: string }[] }
type RoleInput = { name: string; homeScreen: 'ADMIN'; permissions: string[] }
const parts = { staffProfile: true, roles: { orderBy: { createdAt: 'asc' }, include: { role: { select: { name: true, key: true } } } }, overrides: { include: { permission: { select: { key: true } } } }, staffShifts: { where: { endedAt: null }, select: { id: true }, take: 1 } } satisfies Prisma.UserInclude
type Member = Prisma.UserGetPayload<{ include: typeof parts }>
const shown = (u: Member) => ({
  id: u.id, fullName: u.fullName ?? '', email: u.email ?? '', jobTitle: u.staffProfile?.jobTitle ?? '', status: u.status,
  roles: u.roles.map((r) => ({ roleId: r.roleId, name: r.role.name, branchId: r.branchId })),
  overrides: u.overrides.map((o) => ({ permission: o.permission.key, effect: o.effect, expiresAt: o.expiresAt?.toISOString() ?? null })),
  isOwner: u.roles.some((r) => r.role.key === 'owner'), onShift: u.staffShifts.length > 0,
})
/** The part after # never reaches a server, so the link stands in no log. */
export const welcomeLink = (keys: Keys, dashboard: string, user: { id: string; passwordHash: string | null }) => `${dashboard}/welcome#${makeTicket<PasswordTicket>(keys, 'password', 86_400, { userId: user.id, mark: markOf(user.passwordHash) })}`
/** Where the dashboard lives. A class, because that is what the modules ask for. */
export class Dashboard { readonly url: string; constructor(url: string) { this.url = url } }

export class People {
  private readonly db: Database
  private readonly ring: KeyRing
  private readonly dashboard: Dashboard
  constructor(db: Database, ring: KeyRing, dashboard: Dashboard) { this.db = db; this.ring = ring; this.dashboard = dashboard }

  async list({ query }: Input) {
    const branches = branchFilter('staff.manage', query['branchId'] as string | undefined), limit = Number(query['limit'] ?? 20), after = query['cursor'] as string | undefined
    if (after && !/^[0-9a-f-]{36}$/.test(after)) throw wrong('cursor', 'format')
    const rows = await this.db.q.user.findMany({
      where: { kind: 'STAFF', status: { not: 'DELETED' }, ...(after ? { id: { gt: after } } : {}), ...(branches ? { OR: [{ roles: { some: { branchId: { in: branches } } } }, { roles: { none: {} }, staffProfile: { branchId: { in: branches } } }] } : {}) },
      include: parts, orderBy: { id: 'asc' }, take: limit + 1 })
    return { items: rows.slice(0, limit).map(shown), nextCursor: rows.length > limit ? rows[limit - 1]?.id ?? null : null }
  }

  /** The person gets a link for a password that works for a day. Without a role the account opens nothing. */
  async invite({ body }: Input<StaffInput>) {
    const email = body.email.trim().toLowerCase(), branchId = this.branchFor(body.branchId)
    return this.db.transaction(async (tx) => {
      await this.mustBeFree(email, body.phone)
      const id = newId()
      const u = await tx.user.create({ data: { id, kind: 'STAFF', email, phone: body.phone ?? null, fullName: personName(body.fullName), staffProfile: { create: { jobTitle: clean(body.jobTitle, 'jobTitle'), branchId } } }, include: parts })
      await this.letter(u)
      await record(this.db, { action: 'staff.invited', entity: 'user', entityId: id, ...(branchId ? { branchId } : {}) })
      return shown(u)
    })
  }
  private async letter(u: { id: string; email: string | null; passwordHash: string | null }) {
    const link = welcomeLink(this.ring.keys, this.dashboard.url, u)
    if (u.email) await post(this.db, this.ring.keys, { to: u.email, subject: 'Welcome to the Habibizza team · أهلًا بك في فريق حبيبيتزا', en: `Open this link within 24 hours and choose your password:\n${link}`, ar: `افتح هذا الرابط خلال 24 ساعة واختر كلمة مرورك:\n${link}` })
  }
  /** Somebody who works in some branches can only hire for those. */
  private branchFor(asked?: string) {
    const mine = branchFilter('staff.manage', asked)
    if (asked) return asked
    if (mine && !mine[0]) throw new DomainError('FORBIDDEN')
    return mine?.[0] ?? null
  }
  private async mustBeFree(email: string, phone: string | undefined, self?: string) {
    const other = await this.db.q.user.findFirst({ where: { OR: [{ email }, ...(phone ? [{ phone }] : [])], ...(self ? { NOT: { id: self } } : {}) }, select: { email: true } })
    if (other) throw wrong(other.email === email ? 'email' : 'phone', 'taken')
  }

  /** Finds the person and holds them until the end of the transaction, so that two managers cannot pass each other. */
  private async find(id: string) {
    await this.db.q.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`
    const u = await this.db.q.user.findFirst({ where: { id, kind: 'STAFF', status: { not: 'DELETED' } }, include: parts })
    if (!u) throw new DomainError('NOT_FOUND')
    const h = await holderOf(this.db, id), theirs = branchesOf(h), mine = branchFilter('staff.manage') ?? 'everywhere'
    // Somebody who works in other branches too belongs to a manager of all of them.
    if (mine !== 'everywhere' && me().userId !== id && (theirs === 'everywhere' || !theirs.size || ![...theirs].every((b) => mine.includes(b)))) throw new DomainError('NOT_FOUND')
    return { u, h }
  }

  async edit({ params, body }: Input<StaffInput>) {
    const id = params['id'] ?? '', email = body.email.trim().toLowerCase(), actor = me()
    return this.db.transaction(async (tx) => {
      const { u, h } = await this.find(id), all = await allPermissions(this.db)
      if (isOwner(h)) {
        // The owner may correct their own name and address. Everything that could lock them out is refused, also to themselves.
        if (actor.userId !== id) throw new DomainError('FORBIDDEN')
        if (body.status === 'SUSPENDED') throw new DomainError('LAST_OWNER')
        if (body.resetMfa || body.resetPin) throw new DomainError('FORBIDDEN')
      // A new address or a removed second step would hand the account over, with everything it may do.
      } else if (!covers(actor.access, accessOf(h, all, new Date()))) throw new DomainError('PRIVILEGE_ESCALATION')
      if (body.status === 'SUSPENDED' && actor.userId === id) throw new DomainError('FORBIDDEN')
      if (body.branchId && body.branchId !== u.staffProfile?.branchId) branchFilter('staff.manage', body.branchId)
      await this.mustBeFree(email, body.phone, id)
      const status = body.status ?? u.status, moved = email !== u.email
      // A new address has to be proved again, with a new password.
      const data = { fullName: personName(body.fullName), email, status, ...(body.phone === undefined ? {} : { phone: body.phone }), ...(moved && !isOwner(h) ? { passwordHash: null, emailVerifiedAt: null } : {}), ...(body.resetMfa ? { mfaSecretEnc: null, recoveryCodeHashes: [] } : {}) }
      const profile = { jobTitle: clean(body.jobTitle, 'jobTitle'), ...(body.branchId ? { branchId: body.branchId } : {}), ...(body.resetPin ? { pinHash: null, pinFailedCount: 0, pinLockedUntil: null } : {}) }
      const now = await tx.user.update({ where: { id }, data: { ...data, staffProfile: { upsert: { create: profile, update: profile } } }, include: parts })
      if (status === 'SUSPENDED' || body.resetMfa || (moved && !isOwner(h))) await endSessions(this.db, id, status === 'SUSPENDED' ? 'SUSPENDED' : 'RESET')
      if (body.resetPin) await tx.session.updateMany({ where: { userId: id, revokedAt: null, posDeviceId: { not: null } }, data: { revokedAt: new Date(), revokedReason: 'RESET' } })
      if (moved && !isOwner(h)) await this.letter(now)
      await record(this.db, { action: 'staff.changed', entity: 'user', entityId: id, changes: { status: { from: u.status, to: status }, jobTitle: { from: u.staffProfile?.jobTitle ?? null, to: body.jobTitle }, emailChanged: moved, pinReset: body.resetPin ?? false, authenticatorReset: body.resetMfa ?? false } })
      return shown(now)
    })
  }

  async setAccess({ params, body }: Input<AccessInput>) {
    const id = params['id'] ?? '', actor = me(), now = new Date()
    return this.db.transaction(async (tx) => {
      const u = await tx.user.findFirst({ where: { id, kind: 'STAFF', status: { not: 'DELETED' } }, select: { id: true } })
      if (!u) throw new DomainError('NOT_FOUND')
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`
      const before = await holderOf(this.db, id)
      if (isOwner(before)) throw new DomainError(actor.userId === id ? 'LAST_OWNER' : 'FORBIDDEN')
      const wanted = [...new Map(body.roles.map((r) => [`${r.roleId} ${r.branchId ?? ''}`, r])).values()]
      const roles = await tx.role.findMany({ where: { id: { in: wanted.map((r) => r.roleId) } }, include: { permissions: { include: { permission: { select: { key: true } } } } } }), known = new Map(roles.map((r) => [r.id, r]))
      const branches = new Set((await tx.branch.findMany({ select: { id: true } })).map((b) => b.id)), permissions = new Map((await tx.permission.findMany()).map((p) => [p.key, p.id]))
      const grants = wanted.map((r) => {
        const role = known.get(r.roleId)
        if (!role) throw wrong('roles', 'unknown')
        if (r.branchId && !branches.has(r.branchId)) throw wrong('roles', 'unknownBranch')
        // There is one owner. The business is handed over in another way than by a tick in a list.
        if (role.key === 'owner') throw new DomainError('PRIVILEGE_ESCALATION')
        return { key: role.key, branchId: r.branchId ?? null, permissions: role.permissions.map((p) => p.permission.key) }
      })
      const exceptions = body.overrides.map((o): Exception & { permissionId: string } => {
        const permissionId = permissions.get(o.permission)
        if (!permissionId) throw wrong('overrides', 'unknown')
        return { permission: o.permission, permissionId, effect: o.effect, expiresAt: o.expiresAt ? new Date(o.expiresAt) : null }
      })
      if (new Set(exceptions.map((e) => e.permission)).size !== exceptions.length) throw wrong('overrides', 'twice')
      const after: Holder = { home: before.home, grants, exceptions }, all = [...permissions.keys()]
      if (!covers(actor.access, accessOf(before, all, now)) || !mayGive(actor.access, before, after, all, now)) throw new DomainError('PRIVILEGE_ESCALATION')
      await tx.userRole.deleteMany({ where: { userId: id } })
      await tx.userRole.createMany({ data: wanted.map((r) => ({ id: newId(), userId: id, roleId: r.roleId, branchId: r.branchId ?? null })) })
      await tx.userPermissionOverride.deleteMany({ where: { userId: id } })
      await tx.userPermissionOverride.createMany({ data: exceptions.map((e) => ({ userId: id, permissionId: e.permissionId, effect: e.effect, expiresAt: e.expiresAt })) })
      const brief = (h: Holder) => ({ roles: h.grants.map((g) => ({ role: g.key, branch: g.branchId })), exceptions: h.exceptions.map((e) => ({ permission: e.permission, effect: e.effect, until: e.expiresAt?.toISOString() ?? null })) })
      await record(this.db, { action: 'staff.access_changed', entity: 'user', entityId: id, changes: { from: brief(before), to: brief(after) } })
      // The open screens of this person load their buttons again.
      await emit(this.db, { type: 'access.changed', about: id, data: {}, live: [`staff:${id}`] })
      return shown(await tx.user.findUniqueOrThrow({ where: { id }, include: parts }))
    })
  }

  async permissions() { return { items: (await this.db.q.permission.findMany({ orderBy: [{ groupName: 'asc' }, { key: 'asc' }] })).map((p) => ({ key: p.key, groupName: p.groupName, description: p.description })) } }

  async roles() {
    const rows = await this.db.q.role.findMany({ include: roleParts, orderBy: { createdAt: 'asc' } })
    return { items: rows.map(role) }
  }
  private async pick(names: string[]) {
    const found = await this.db.q.permission.findMany({ where: { key: { in: names } } })
    if (found.length !== names.length) throw wrong('permissions', 'unknown')
    return found.map((p) => p.id)
  }
  /** A role can be given to somebody in every branch, so its permissions must be held in every branch. */
  private mustHold(names: string[]) { if (names.some((p) => me().access.get(p) !== 'everywhere')) throw new DomainError('PRIVILEGE_ESCALATION') }
  async addRole({ body }: Input<RoleInput>) {
    return this.db.transaction(async (tx) => {
      const ids = await this.pick(body.permissions), id = newId()
      this.mustHold(body.permissions)
      const r = await tx.role.create({ data: { id, key: `role-${id.slice(-12)}`, name: clean(body.name, 'name'), homeScreen: body.homeScreen, permissions: { create: ids.map((permissionId) => ({ permissionId })) } }, include: roleParts })
      await record(this.db, { action: 'role.added', entity: 'role', entityId: id, changes: { role: body.name, permissions: body.permissions } })
      return role(r)
    })
  }
  async editRole({ params, body }: Input<RoleInput>) {
    const id = params['id'] ?? ''
    return this.db.transaction(async (tx) => {
      const old = await this.lockRole(id), had = old.permissions.map((p) => p.permission.key), ids = await this.pick(body.permissions)
      if (old.key === 'owner' && (!me().isOwner || had.some((p) => !body.permissions.includes(p)))) throw new DomainError(me().isOwner ? 'LAST_OWNER' : 'FORBIDDEN')
      this.mustHold(body.permissions.filter((p) => !had.includes(p)))
      await tx.rolePermission.deleteMany({ where: { roleId: id } })
      const r = await tx.role.update({ where: { id }, data: { name: clean(body.name, 'name'), homeScreen: body.homeScreen, permissions: { create: ids.map((permissionId) => ({ permissionId })) } }, include: roleParts })
      await record(this.db, { action: 'role.changed', entity: 'role', entityId: id, changes: { role: { from: old.name, to: body.name }, added: body.permissions.filter((p) => !had.includes(p)), removed: had.filter((p) => !body.permissions.includes(p)) } })
      await emit(this.db, { type: 'access.changed', about: id, data: {}, live: (await tx.userRole.findMany({ where: { roleId: id }, select: { userId: true }, distinct: ['userId'] })).map((x) => `staff:${x.userId}`) })
      return role(r)
    })
  }
  async removeRole({ params }: Input) {
    const id = params['id'] ?? ''
    await this.db.transaction(async (tx) => {
      const old = await this.lockRole(id)
      if (old.key === 'owner') throw new DomainError('LAST_OWNER')
      if (await tx.userRole.count({ where: { roleId: id } })) throw new DomainError('ROLE_IN_USE')
      await tx.role.delete({ where: { id } })
      await record(this.db, { action: 'role.removed', entity: 'role', entityId: id, changes: { role: old.name } })
    })
  }
  private async lockRole(id: string) {
    await this.db.q.$queryRaw`SELECT id FROM roles WHERE id = ${id}::uuid FOR UPDATE`
    const old = await this.db.q.role.findUnique({ where: { id }, include: roleParts })
    if (!old) throw new DomainError('NOT_FOUND')
    return old
  }
}
const roleParts = { permissions: { include: { permission: { select: { key: true } } } }, users: { select: { userId: true } } } satisfies Prisma.RoleInclude
const role = (r: Prisma.RoleGetPayload<{ include: typeof roleParts }>) => ({ id: r.id, key: r.key, name: r.name, isSystem: r.isSystem, homeScreen: r.homeScreen, permissions: r.permissions.map((p) => p.permission.key).sort(), memberCount: new Set(r.users.map((u) => u.userId)).size })

for (const [i, part] of [Database, KeyRing, Dashboard].entries()) Inject(part)(People, undefined, i)
Controller()(People)
route(People, 'list', 'GET /staff/people')
route(People, 'invite', 'POST /staff/people')
route(People, 'edit', 'PATCH /staff/people/{id}')
route(People, 'setAccess', 'PUT /staff/people/{id}/access')
route(People, 'roles', 'GET /staff/roles')
route(People, 'addRole', 'POST /staff/roles')
route(People, 'editRole', 'PATCH /staff/roles/{id}')
route(People, 'removeRole', 'DELETE /staff/roles/{id}')
route(People, 'permissions', 'GET /staff/permissions')
