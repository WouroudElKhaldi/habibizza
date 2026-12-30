import { Controller, Inject } from '@nestjs/common'
import { Database, type Tx } from '../../database.ts'
import { DomainError } from '../../errors.ts'
import type { Address } from '../../generated/prisma/client.ts'
import { route, type Input } from '../../http.ts'
import { newId } from '../../ids.ts'
import { clean, wrong } from '../../text.ts'
import { customer } from '../access/access.ts'

export type AddressInput = { label: string; line1: string; line2?: string; area: string; city: string; countryCode: string; latitude: number; longitude: number; instructions?: string; isDefault?: boolean }
const MOST = 20

const shown = (a: Address) => ({
  id: a.id, label: a.label, line1: a.line1, area: a.area, city: a.city, countryCode: a.countryCode, latitude: Number(a.latitude), longitude: Number(a.longitude), isDefault: a.isDefault,
  ...(a.line2 ? { line2: a.line2 } : {}), ...(a.instructions ? { instructions: a.instructions } : {}),
})
/** An address as it is saved, also when it is typed only for one order. */
export function checkAddress(body: AddressInput) {
  const { isDefault: _, line2, instructions, ...a } = clean(body)
  for (const k of ['label', 'line1', 'area', 'city'] as const) if (!a[k]) throw wrong(k, 'required')
  return { ...a, line2: line2 || null, instructions: instructions || null }
}

/** Where a customer wants the pizza. Whether a branch goes there is asked with the order, so a far address may be kept. */
export class Addresses {
  private readonly db: Database
  constructor(db: Database) { this.db = db }

  private mine(tx: Tx, userId: string) { return tx.address.findMany({ where: { userId, deletedAt: null }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }] }) }
  async list() { return { items: (await this.mine(this.db.q, customer().userId)).map(shown) } }
  add({ body }: Input<AddressInput>) { return this.save(undefined, body) }
  edit({ params, body }: Input<AddressInput>) { return this.save(params['id'] ?? '', body) }
  /** Changes of one person wait for each other, so there is always exactly one default. */
  private change<T>(work: (tx: Tx, userId: string, all: Address[]) => Promise<T>) {
    const { userId } = customer()
    return this.db.transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`
      return work(tx, userId, await this.mine(tx, userId))
    })
  }
  private save(id: string | undefined, body: AddressInput) {
    const data = checkAddress(body)
    return this.change(async (tx, userId, all) => {
      const old = all.find((a) => a.id === id)
      if (id !== undefined && !old) throw new DomainError('NOT_FOUND')
      if (!old && all.length >= MOST) throw wrong('label', 'tooMany')
      const isDefault = !all.some((a) => a.isDefault && a.id !== id) || (body.isDefault ?? old?.isDefault ?? false)
      if (isDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } })
      return shown(old ? await tx.address.update({ where: { id: old.id }, data: { ...data, isDefault } }) : await tx.address.create({ data: { ...data, id: newId(), userId, isDefault } }))
    })
  }
  /** Really gone: every order has its own copy. */
  async remove({ params }: Input) {
    await this.change(async (tx, _, all) => {
      const old = all.find((a) => a.id === params['id']), next = all.find((a) => a !== old)
      if (!old) throw new DomainError('NOT_FOUND')
      await tx.address.delete({ where: { id: old.id } })
      if (old.isDefault && next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } })
    })
  }
}
Inject(Database)(Addresses, undefined, 0)
Controller()(Addresses)
route(Addresses, 'list', 'GET /me/addresses')
route(Addresses, 'add', 'POST /me/addresses')
route(Addresses, 'edit', 'PATCH /me/addresses/{id}')
route(Addresses, 'remove', 'DELETE /me/addresses/{id}')
