import type { Prisma } from './generated/prisma/client.ts'
import { record } from './audit.ts'
import type { Database } from './database.ts'
import { DomainError } from './errors.ts'

const oneOf = <T extends string>(...all: T[]) => (v: unknown): v is T => all.some((x) => x === v)
const wholeTo = (max: number) => (v: unknown): v is number => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= max
const textTo = (max: number) => (v: unknown): v is string => typeof v === 'string' && v.length <= max
/** What the owner can change without a new version. A key that is not here does not exist. The seed fills them. */
const rules = {
  'orders.refusedDeliveriesBeforeOnlineOnly': wholeTo(20),
  'tables.payAt': oneOf('END', 'BEFORE'),
  'kitchen.printAt': oneOf('PAYMENT', 'ORDER'),
  'signIn.codeChannel': oneOf('EMAIL', 'PHONE'),
  'payments.whishQrText': textTo(500),
  /** The smallest note per currency, in minor units. Change is rounded to it. */
  'cash.smallestNotes': (v: unknown): v is Record<string, number> => typeof v === 'object' && v !== null && Object.entries(v).every(([k, n]) => /^[A-Z]{3}$/.test(k) && Number.isInteger(n) && Number(n) > 0),
}
type Rules = typeof rules
export type SettingKey = keyof Rules
export type SettingValue<K extends SettingKey> = Rules[K] extends (v: unknown) => v is infer T ? T : never
export const settingKeys = Object.keys(rules) as SettingKey[]
export const isSettingKey = (k: string): k is SettingKey => Object.hasOwn(rules, k)

export async function setting<K extends SettingKey>(db: Database, key: K): Promise<SettingValue<K>> {
  const row = await db.q.setting.findUnique({ where: { key } })
  // A missing or broken value must not be guessed: some of them decide when a guest pays.
  if (!row || !rules[key](row.value)) throw new Error(`The setting ${key} is missing or wrong`)
  return row.value as SettingValue<K>
}
/** `version` is the one the person saw. When somebody else was quicker, nothing is changed. */
export async function changeSetting(db: Database, key: SettingKey, value: unknown, version: number, userId?: string) {
  if (!rules[key](value)) throw new DomainError('VALIDATION_FAILED', { fields: [{ field: 'value', rule: key }] })
  return db.transaction(async (tx) => {
    const old = await tx.setting.findUnique({ where: { key } })
    if (!old) throw new DomainError('NOT_FOUND')
    const { count } = await tx.setting.updateMany({ where: { key, version }, data: { value: value as Prisma.InputJsonValue, version: { increment: 1 }, updatedByUserId: userId ?? null } })
    if (!count) throw new DomainError('VERSION_CONFLICT', { version: old.version })
    // The text of the QR code leads to an account, so the log only says that it changed.
    const shown = (v: Prisma.JsonValue) => key === 'payments.whishQrText' ? '(hidden)' : v
    await record(db, { action: 'setting.changed', entity: 'setting', entityId: key, changes: { from: shown(old.value), to: shown(value) } })
    return { key, value, version: version + 1 }
  })
}

/** Work after midnight still belongs to the day before. */
export const businessDay = (at: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(at.getTime() - 4 * 3_600_000))
