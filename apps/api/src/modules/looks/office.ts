import { Controller, Inject } from '@nestjs/common'
import { record } from '../../audit.ts'
import { changeSetting, isSettingKey, settingKeys } from '../../business.ts'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import { Prisma, type Theme } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { clean, orNothing, wrong } from '../../text.ts'
import { me } from '../access/access.ts'
import { homeOf } from '../catalog/home.ts'
import { answersOf, readMenu } from '../catalog/menu.ts'
import { PublicUrl } from '../users/users.ts'
import { firstUnreadable, strangeToken } from './looks.rules.ts'

type ThemeInput = { name: string; tokens: Record<string, string>; sections?: Section[] }
type Section = { id?: string; type: string; title?: string; titleAr?: string; config: Record<string, unknown>; isActive: boolean }

type Charges = { taxPercent: number; pricesIncludeTax: boolean; servicePercent: number }

/** As it is sent, with an id that stays the same when the look is published. */
const kept = (items: Section[]) => items.map(({ id, type, title, titleAr, config, isActive }) => ({ id: id ?? newId(), type, config: config as Prisma.InputJsonObject, isActive, ...(title ? { title } : {}), ...(titleAr ? { titleAr } : {}) }))
function checkNames(tokens: Record<string, string>) {
  const strange = strangeToken(tokens)
  if (strange) throw wrong(`tokens.${strange.slice(0, 40)}`, 'token')
}
function checkReadable(tokens: Record<string, string>) {
  const bad = firstUnreadable(tokens)
  if (bad) throw new DomainError('CONTRAST_TOO_LOW', { text: bad.front, on: bad.back, ratio: bad.ratio, needed: bad.needed, theme: bad.theme })
}

/** Colours, the first page of the app, and the settings of the business. */
export class LookOffice {
  private readonly db: Database
  private readonly files: string
  constructor(db: Database, address: PublicUrl) { this.db = db; this.files = address.url }

  /** One change after the other: there is always exactly one published look. */
  private change<T>(work: (tx: Tx) => Promise<T>) { return this.db.transaction(async (tx) => { await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('looks', 0))`; return work(tx) }) }

  /** The first page of the published look is the one that guests see now, also when it was changed afterwards. */
  private async shown(rows: Theme[]) {
    const people = await this.db.q.user.findMany({ where: { id: { in: rows.flatMap((t) => t.publishedByUserId ?? []) } }, select: { id: true, fullName: true } }), live = rows.some((t) => t.status === 'PUBLISHED') ? (await this.readSections()).items : []
    return rows.map(({ id, name, status, version, tokens, sections, publishedAt, publishedByUserId: by }) => ({ id, name, status, version, tokens, publishedAt, publishedBy: people.find((p) => p.id === by)?.fullName ?? null, ...(status === 'PUBLISHED' ? { sections: live } : sections ? { sections } : {}) }))
  }
  private async one(t: Theme) { return (await this.shown([t]))[0] }
  async themes() { return { items: await this.shown(await this.db.q.theme.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] })) } }
  /** A draft may still be hard to read: that counts when it is published. */
  async add({ body }: Input<ThemeInput>) {
    const { name, tokens, sections } = clean(body), id = newId()
    if (!name) throw wrong('name', 'required')
    checkNames(tokens)
    return this.change(async (tx) => {
      await this.checkSections(tx, sections)
      await record(this.db, { action: 'look.added', entity: 'theme', entityId: id, changes: { look: name, tokens } })
      return this.one(await tx.theme.create({ data: { id, name, tokens, sections: sections ? kept(sections) : Prisma.DbNull } }))
    })
  }
  /** Only a draft: what guests see now, or saw before, stays as it was, so that going back really goes back. */
  async edit({ params, body }: Input<ThemeInput>) {
    const { name, tokens, sections } = clean(body), id = params['id'] ?? ''
    if (!name) throw wrong('name', 'required')
    checkNames(tokens)
    return this.change(async (tx) => {
      const old = await tx.theme.findUnique({ where: { id } })
      if (!old) throw new DomainError('NOT_FOUND')
      if (old.status !== 'DRAFT') throw wrong('status', 'draft')
      await this.checkSections(tx, sections)
      await record(this.db, { action: 'look.changed', entity: 'theme', entityId: id, changes: { look: name, from: old.tokens, to: tokens } })
      return this.one(await tx.theme.update({ where: { id }, data: { name, tokens, sections: sections ? kept(sections) : Prisma.DbNull, version: { increment: 1 } } }))
    })
  }
  /** Going back is the same: publish an earlier look again. It brings back the first page that guests saw with it. */
  async publish({ params }: Input) {
    const id = params['id'] ?? ''
    return this.change(async (tx) => {
      const next = await tx.theme.findUnique({ where: { id } }), old = await tx.theme.findFirst({ where: { status: 'PUBLISHED' } })
      if (!next) throw new DomainError('NOT_FOUND')
      if (next.id === old?.id) return this.one(next)
      checkNames(next.tokens as Record<string, string>)
      checkReadable(next.tokens as Record<string, string>)
      if (old) await tx.theme.update({ where: { id: old.id }, data: { status: 'ARCHIVED', sections: kept((await this.readSections()).items) } })
      if (next.sections) {
        // A dish that is gone since then is left out where the page is shown.
        await tx.homeSection.deleteMany()
        await tx.homeSection.createMany({ data: (next.sections as ReturnType<typeof kept>).map((s, sortOrder) => ({ ...s, sortOrder })) })
      }
      await record(this.db, { action: 'look.published', entity: 'theme', entityId: id, changes: { from: old?.name ?? null, to: next.name } })
      return this.one(await tx.theme.update({ where: { id }, data: { status: 'PUBLISHED', version: { increment: 1 }, publishedAt: new Date(), publishedByUserId: me().userId } }))
    })
  }

  /** As they were saved, hidden ones too. */
  async readSections() {
    const rows = await this.db.q.homeSection.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
    return { items: rows.map(({ id, type, title, titleAr, config, isActive }) => ({ id, type, config: config as Record<string, unknown>, isActive, ...(title === null ? {} : { title }), ...(titleAr === null ? {} : { titleAr }) })) }
  }
  /** Every section leads to dishes and groups that exist. */
  private async checkSections(tx: Tx, items: Section[] = []) {
    const ids = items.flatMap((s) => s.id ?? []), chosen = new Set<unknown>(), slugs = new Set<unknown>()
    for (const { config: c } of items) {
      if (c['productIds'] !== undefined && !Array.isArray(c['productIds'])) throw wrong('items', 'productIds')
      for (const p of (c['productIds'] ?? []) as unknown[]) chosen.add(p)
      if (c['category'] !== undefined) slugs.add(c['category'])
    }
    if (new Set(ids).size < ids.length) throw wrong('items', 'twice')
    const [products, categories] = await Promise.all([tx.product.findMany({ where: { deletedAt: null }, select: { id: true } }), tx.category.findMany({ select: { slug: true } })])
    if ([...chosen].some((p) => !products.some((x) => x.id === p))) throw wrong('items', 'productIds')
    if ([...slugs].some((c) => !categories.some((x) => x.slug === c))) throw wrong('items', 'category')
  }
  /** The whole list in its order. A section that is left out is taken away. The answer shows hidden ones too. */
  async sections({ body }: Input<{ items: Section[] }>) {
    const { items } = clean(body), ids = items.flatMap((s) => s.id ?? [])
    return this.change(async (tx) => {
      await this.checkSections(tx, items)
      const old = await tx.homeSection.findMany({ select: { id: true } })
      if (ids.some((id) => !old.some((o) => o.id === id))) throw wrong('items', 'unknown')
      await tx.homeSection.deleteMany({ where: { id: { notIn: ids } } })
      for (const [sortOrder, { id, type, title, titleAr, config, isActive }] of items.entries()) {
        const data = { type, title: orNothing(title) ?? null, titleAr: orNothing(titleAr) ?? null, config: config as Prisma.InputJsonObject, isActive, sortOrder }
        if (id) await tx.homeSection.update({ where: { id }, data })
        else await tx.homeSection.create({ data: { ...data, id: newId() } })
      }
      await record(this.db, { action: 'home.changed', entity: 'home', changes: { sections: items.map((s) => `${s.type}${s.isActive ? '' : ' (hidden)'}`) } })
      return homeOf(answersOf(await readMenu(tx, undefined, new Date()), this.files), await tx.homeSection.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }))
    })
  }

  /** Tax and service, in percent. Orders that were placed already keep theirs. */
  async charges(): Promise<Charges> {
    const { taxRateBps, pricesIncludeTax, serviceChargeBps } = await this.db.q.restaurant.findFirstOrThrow()
    return { taxPercent: taxRateBps / 100, pricesIncludeTax, servicePercent: serviceChargeBps / 100 }
  }
  async setCharges({ body }: Input<Charges>) {
    const inHundredths = (field: 'taxPercent' | 'servicePercent') => {
      const n = Math.round(body[field] * 100)
      if (Math.abs(n - body[field] * 100) > 1e-6) throw wrong(field, 'decimals')
      return n
    }
    const data = { taxRateBps: inHundredths('taxPercent'), pricesIncludeTax: body.pricesIncludeTax, serviceChargeBps: inHundredths('servicePercent') }
    return this.db.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM restaurants FOR UPDATE`
      const { id } = await tx.restaurant.findFirstOrThrow({ select: { id: true } }), from = await this.charges()
      await tx.restaurant.update({ where: { id }, data })
      const to = await this.charges()
      await record(this.db, { action: 'charges.changed', entity: 'restaurant', entityId: id, changes: { from, to } })
      return to
    })
  }

  async settings() { return { items: await this.db.q.setting.findMany({ where: { key: { in: settingKeys } }, select: { key: true, value: true, version: true }, orderBy: { key: 'asc' } }) } }
  async setSetting({ params, body: { value, version } }: Input<{ value: unknown; version: number }>) {
    const key = params['key'] ?? ''
    if (!isSettingKey(key)) throw new DomainError('NOT_FOUND')
    return changeSetting(this.db, key, clean(value), version, me().userId)
  }
}
Inject(Database)(LookOffice, undefined, 0)
Inject(PublicUrl)(LookOffice, undefined, 1)
Controller()(LookOffice)
route(LookOffice, 'themes', 'GET /staff/themes')
route(LookOffice, 'add', 'POST /staff/themes')
route(LookOffice, 'edit', 'PATCH /staff/themes/{id}')
route(LookOffice, 'publish', 'POST /staff/themes/{id}/publish')
route(LookOffice, 'readSections', 'GET /staff/home-sections')
route(LookOffice, 'sections', 'PUT /staff/home-sections')
route(LookOffice, 'charges', 'GET /staff/charges')
route(LookOffice, 'setCharges', 'PUT /staff/charges')
route(LookOffice, 'settings', 'GET /staff/settings')
route(LookOffice, 'setSetting', 'PUT /staff/settings/{key}')
