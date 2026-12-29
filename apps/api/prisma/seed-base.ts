// Runs everywhere, production too. It only adds what is missing, so nothing the owner changed is lost.
import tokens from '../../../packages/tokens/tokens.json' with { type: 'json' }
import seedRoles from '../../../docs/07-database/seed-roles.json' with { type: 'json' }
import { seedId, type Db } from './db.ts'

/** Fixed in code, because code checks them (ADR-012). Key, group, what it allows. */
export const permissions = [
  ['orders.read', 'Orders', 'See orders'], ['orders.create', 'Orders', 'Take orders at the till or table'], ['orders.accept', 'Orders', 'Accept or reject online orders'],
  ['orders.progress', 'Orders', 'Hand orders over'], ['orders.cancel', 'Orders', 'Cancel after accepting'], ['orders.adjust', 'Orders', 'Void dishes and write off bills'],
  ['kitchen.read', 'Kitchen', 'See the kitchen screen'], ['kitchen.progress', 'Kitchen', 'Move dishes on'], ['menu.availability', 'Kitchen', 'Mark things as finished'],
  ['tables.read', 'Tables', 'See the floor'], ['tables.serve', 'Tables', 'Serve tables'], ['tables.manage', 'Tables', 'Edit tables and QR codes'],
  ['cash.shift', 'Money', 'Open and close a drawer'], ['payments.take', 'Money', 'Take payments'], ['payments.read', 'Money', 'See payments'],
  ['refunds.request', 'Money', 'Ask for a refund'], ['refunds.approve', 'Money', 'Approve refunds of others'], ['reports.read', 'Money', 'See reports'],
  ['deliveries.read', 'Delivery', 'See deliveries'], ['deliveries.assign', 'Delivery', 'Give deliveries to riders'], ['deliveries.progress', 'Delivery', 'Deliver'],
  ['menu.read', 'Menu', 'See the menu editor'], ['menu.manage', 'Menu', 'Add and edit pizzas'], ['menu.price', 'Menu', 'Change prices'], ['media.upload', 'Menu', 'Upload pictures'],
  ['promotions.manage', 'Marketing', 'Offers and codes'], ['looks.manage', 'Marketing', 'Change the look in draft'], ['looks.publish', 'Marketing', 'Publish the look'],
  ['settings.manage', 'Business', 'Change settings'], ['branches.manage', 'Business', 'Hours and delivery zones'], ['staff.manage', 'Business', 'Manage people'],
  ['roles.manage', 'Business', 'Decide what people may do'], ['devices.manage', 'Business', 'Pair devices'], ['shifts.own', 'Business', 'Clock in and out'],
  ['customers.read', 'Business', 'See customers'], ['audit.read', 'Business', 'See who changed what'], ['support.manage', 'Business', 'Answer problems and reviews'],
] as const

/** From the owner's answers in docs/OPEN-DECISIONS.md and BR-35. Tax and currency are columns of the restaurant; hours, delivery and the cash limit of a branch. */
export const settings = {
  'orders.refusedDeliveriesBeforeOnlineOnly': 2,
  'tables.payAt': 'END',
  'kitchen.printAt': 'PAYMENT',
  'signIn.codeChannel': 'EMAIL',
  /** What the owner's own Whish QR code says. Empty: that way to pay is off. */
  'payments.whishQrText': '',
  /** What change is rounded to: 1 dollar and 1,000 pounds. */
  'cash.smallestNotes': { USD: 100, LBP: 1_000 },
}

export async function seedBase(db: Db) {
  await db.$transaction(async (tx) => {
    await tx.permission.createMany({ skipDuplicates: true, data: permissions.map(([key, groupName, description]) => ({ id: seedId(`permission:${key}`), key, groupName, description })) })
    const idOf = new Map((await tx.permission.findMany()).map((p) => [p.key, p.id]))
    const known = new Set((await tx.role.findMany({ select: { key: true } })).map((r) => r.key))
    for (const role of seedRoles.roles) {
      const isNew = !known.has(role.key)
      const { id: roleId } = isNew ? await tx.role.create({ data: { id: seedId(`role:${role.key}`), key: role.key, name: role.name, isSystem: true, homeScreen: role.homeScreen as 'ADMIN' } }) : await tx.role.findUniqueOrThrow({ where: { key: role.key } })
      // The owner always has every permission, also one that is added later. Other roles are the owner's to edit.
      const keys = role.key === 'owner' ? [...idOf.keys()] : isNew ? role.permissions : []
      await tx.rolePermission.createMany({ skipDuplicates: true, data: keys.map((k) => {
        const permissionId = idOf.get(k)
        if (!permissionId) throw new Error(`Role ${role.key} names an unknown permission: ${k}`)
        return { roleId, permissionId }
      }) })
    }
    await tx.setting.createMany({ skipDuplicates: true, data: Object.entries(settings).map(([key, value]) => ({ key, value })) })
    if (!(await tx.theme.count())) {
      const { brand, tomato, ember, bg, surface } = tokens.color
      await tx.theme.create({ data: { id: seedId('theme:built-in'), name: 'Habibizza', status: 'PUBLISHED', publishedAt: new Date(), tokens: { brand, tomato, ember, bg, surface, corners: 'round' } } })
    }
  }, { timeout: 60_000 })
}
