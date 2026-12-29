// Local and staging only. One branch with twelve tables, sixteen pizzas, staff, an order in every state and one table that has paid half its bill.
// Prices, texts and people come from the pretend restaurant of the design phase. Phone numbers cannot exist: no Lebanese number starts with 00.
import { categories, seedProducts, type Product } from '../../../packages/fixtures/src/menu.ts'
import { builtInLook, people } from '../../../packages/fixtures/src/seed.ts'
import { refuseInProduction, secretHash, seedId, type Db } from './db.ts'
import { seedBase } from './seed-base.ts'
import { seedIngredients } from './seed-catalogue.ts'

const MIN = 60_000, HOUR = 60 * MIN, TAX_BPS = 1100, DELIVERY = 200
const id = (name: string) => seedId(`demo:${name}`)
/** Lebanon's tax is inside the price. */
const taxInside = (minor: number) => Math.round((minor * TAX_BPS) / (10_000 + TAX_BPS))

export async function seedDemo(db: Db, now = new Date()) {
  refuseInProduction('demo')
  await seedBase(db)
  await seedIngredients(db)
  // Orders can never be deleted, so a second run adds nothing.
  if (await db.branch.findUnique({ where: { id: id('branch') } })) return
  await db.$transaction(async (tx) => {
    const at = (ms: number) => new Date(now.getTime() + ms)
    const branchId = id('branch')
    const restaurant = await tx.restaurant.create({ data: {
      id: id('restaurant'), name: 'Habibizza', supportEmail: 'help@example.com', supportPhone: '+96100000000', currency: 'USD', currencyExponent: 2, cashCurrency: 'LBP', taxRateBps: TAX_BPS, pricesIncludeTax: true, acceptTimeoutMin: 10,
      termsUrl: 'https://example.com/terms', privacyUrl: 'https://example.com/privacy',
    } })
    const latitude = 33.8975, longitude = 35.523, d = 0.05
    await tx.branch.create({ data: {
      id: branchId, restaurantId: restaurant.id, name: 'Beirut', phone: '+96100000001', addressLine: 'Example street', city: 'Beirut', latitude, longitude, timezone: 'Asia/Beirut', prepMinutes: 20,
      hours: { create: Array.from({ length: 7 }, (_, day) => ({ id: id(`hours:${day}`), dayOfWeek: day, opensMin: 0, closesMin: 1440 })) },
      zones: { create: { id: id('zone'), name: 'Beirut', feeMinor: DELIVERY, minOrderMinor: 800, etaMinMinutes: 25, etaMaxMinutes: 45, polygon: { type: 'Polygon', coordinates: [[[longitude - d, latitude - d], [longitude + d, latitude - d], [longitude + d, latitude + d], [longitude - d, latitude + d], [longitude - d, latitude - d]]] } } },
      stations: { create: [{ id: id('station:oven'), name: 'Oven' }, { id: id('station:bar'), name: 'Cold and drinks', sortOrder: 1 }] },
      tables: { create: Array.from({ length: 12 }, (_, i) => ({ id: id(`table:${i + 1}`), number: String(i + 1), area: i < 8 ? 'Inside' : 'Terrace', seats: [2, 4, 4, 4, 6, 4, 4, 8, 4, 4, 2, 6][i] ?? 4, qrToken: `demo-table-${i + 1}` })) },
    } })

    // Staff. Nobody has a password: the sign-in of phase 9 gives them one.
    const roles = new Map((await tx.role.findMany()).map((r) => [r.key, r.id]))
    const roleOf = { owner: 'owner', manager: 'manager', cashier: 'cashier', waiter: 'waiter', chef: 'chef', desk: 'order-desk', rider: 'rider', rider2: 'rider', marketing: 'marketing' } as const
    const staff = Object.fromEntries(Object.keys(roleOf).map((k) => [k, id(`staff:${k}`)])) as Record<keyof typeof roleOf, string>
    for (const [key, roleKey] of Object.entries(roleOf) as [keyof typeof roleOf, string][]) {
      const p = people[key], roleId = roles.get(roleKey)
      if (!roleId) throw new Error(`The base seed has no role ${roleKey}`)
      await tx.user.create({ data: {
        id: staff[key], kind: 'STAFF', email: p.email, fullName: p.name, emailVerifiedAt: now,
        roles: { create: { id: id(`role:${key}`), roleId, branchId: p.branches?.length ? branchId : null } },
        staffProfile: { create: { jobTitle: p.title, branchId } },
      } })
    }
    await tx.exchangeRate.create({ data: { id: id('rate'), fromCurrency: 'USD', toCurrency: 'LBP', rate: 89_500, setByUserId: staff.owner, effectiveFrom: at(-24 * HOUR) } })
    const customerId = id('customer')
    await tx.user.create({ data: { id: customerId, email: 'guest@example.com', phone: '+96100000002', fullName: 'Lina Example', emailVerifiedAt: now } })

    // Menu
    await tx.category.createMany({ data: categories.map((c, i) => ({ id: id(`category:${c.slug}`), slug: c.slug, name: c.name[0], nameAr: c.name[1], iconKey: c.icon, sortOrder: i })) })
    const ingredients = new Map((await tx.ingredient.findMany({ select: { id: true, key: true } })).map((i) => [i.key, i.id]))
    // Every pizza offers the same five groups; a dessert offers fewer of the finishing touches, so it gets a group of its own.
    const groupKey = (p: Product, key: string) => (p.kind === 'DESSERT' && key === 'extra' ? 'extra-sweet' : key)
    const groups = new Map(seedProducts.flatMap((p) => p.groups.map((g) => [groupKey(p, g.key), g] as const)))
    for (const [key, g] of groups) await tx.customizationGroup.create({ data: {
      id: id(`group:${key}`), key, name: g.name[0], nameAr: g.name[1], display: g.display,
      options: { create: g.options.map((o, i) => ({ id: id(`option:${key}:${o.key}`), name: o.name[0], nameAr: o.name[1], priceDeltaMinor: o.priceMinor, maxQuantity: g.display === 'single' ? 1 : 2, ingredientId: ingredients.get(o.key) ?? null, sortOrder: i })) },
    } })
    for (const [i, p] of seedProducts.entries()) {
      const slug = p.slug, productId = seedId(`product:${slug}`)
      const parts = p.base.split ? [...p.base.split.left, ...p.base.split.right] : [p.base.sauce, ...p.base.cheese, ...p.base.toppings]
      const data = {
        name: p.name[0], nameAr: p.name[1], description: p.description[0], descriptionAr: p.description[1], kind: p.kind, spiceLevel: p.spice, dietaryTags: p.tags, ingredientTags: p.base.toppings, allergens: p.allergens, allowsHalves: p.kind === 'PIZZA',
        stationId: id(p.base.crust ? 'station:oven' : 'station:bar'), caloriesKcal: p.kcal, ratingAverage: p.rating, ratingCount: p.ratings, badge: p.badge?.[0] ?? null, isFeatured: !!p.badge, isActive: true, sortOrder: i,
      }
      // The big catalogue may have brought the same pizza already, switched off.
      const product = await tx.product.upsert({ where: { slug }, create: { id: productId, slug, ...data }, update: data })
      await tx.productIngredient.deleteMany({ where: { productId: product.id } })
      await tx.productIngredient.createMany({ data: [...new Set(parts)].flatMap((key) => { const ingredientId = ingredients.get(key); return ingredientId ? [{ productId: product.id, ingredientId, isRemovable: key !== p.base.sauce }] : [] }) })
      await tx.productVariant.createMany({ data: p.variants.map((v, n) => ({ id: id(`variant:${slug}:${v.code}`), productId: product.id, code: v.code, name: v.name[0], sizeLabel: v.sizeLabel, priceMinor: v.priceMinor, visualScale: v.visualScale, isDefault: v.isDefault, sortOrder: n })) })
      await tx.productCategory.create({ data: { productId: product.id, categoryId: id(`category:${p.category}`) } })
      await tx.productCustomizationGroup.createMany({ data: p.groups.map((g, n) => ({ productId: product.id, groupId: id(`group:${groupKey(p, g.key)}`), minSelect: g.min, maxSelect: g.max, sortOrder: n })) })
    }
    await tx.homeSection.createMany({ data: builtInLook.sections.map((s, i) => ({ id: id(`section:${s.type}`), type: s.type, title: s.title[0], titleAr: s.title[1], config: {}, isActive: s.on, sortOrder: i })) })
    await tx.promotion.create({ data: { id: id('promo:auto'), name: '10% off orders over $40', type: 'PERCENTAGE', value: 1000, minSubtotalMinor: 4000, isAutomatic: true, startsAt: at(-24 * HOUR) } })
    await tx.promotion.create({ data: { id: id('promo:welcome'), name: 'Welcome, habibi', type: 'FIXED_AMOUNT', value: 300, minSubtotalMinor: 1500, startsAt: at(-24 * HOUR), coupons: { create: { id: id('coupon:habibi'), code: 'HABIBI', maxRedemptions: 500 } } } })

    // Orders
    const lines = (order: string, wanted: [slug: string, code: string, quantity: number, guest?: string][]) => wanted.map(([slug, code, quantity, guest], position) => {
      const p = seedProducts.find((x) => x.slug === slug), v = p?.variants.find((x) => x.code === code)
      if (!p || !v) throw new Error(`No ${slug} in size ${code}`)
      return { id: id(`item:${order}:${position}`), productId: seedId(`product:${slug}`), variantId: id(`variant:${slug}:${code}`), productName: p.name[0], variantName: v.name[0], basePriceMinor: v.priceMinor, unitPriceMinor: v.priceMinor, quantity, lineTotalMinor: v.priceMinor * quantity, position, stationId: id(p.base.crust ? 'station:oven' : 'station:bar'), ...(guest ? { tableGuestId: id(`guest:${guest}`), guestName: guest } : {}) }
    })
    const sum = (items: { lineTotalMinor: number }[]) => items.reduce((s, x) => s + x.lineTotalMinor, 0)
    const path = {
      PENDING: [], CONFIRMED: ['CONFIRMED'], PREPARING: ['CONFIRMED', 'PREPARING'], READY: ['CONFIRMED', 'PREPARING', 'READY'], OUT_FOR_DELIVERY: ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'], DELIVERED: ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'],
      PAYMENT_FAILED: ['PAYMENT_FAILED'], REJECTED: ['REJECTED'], CANCELLED: ['CONFIRMED', 'CANCELLED'], REFUNDED: ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'REFUNDED'],
    } as const
    type Status = keyof typeof path
    const stage = { CONFIRMED: 'QUEUED', PREPARING: 'OVEN', READY: 'READY', OUT_FOR_DELIVERY: 'READY', DELIVERED: 'SERVED' } as const
    const history = (order: string, status: Status, start: Date) => [{ id: id(`history:${order}:0`), fromStatus: null, toStatus: 'PENDING' as const, actorType: 'CUSTOMER' as const, createdAt: start },
      ...path[status].map((toStatus, i) => ({ id: id(`history:${order}:${i + 1}`), fromStatus: i ? path[status][i - 1] ?? null : ('PENDING' as const), toStatus, actorType: 'STAFF' as const, actorUserId: staff.desk, createdAt: new Date(start.getTime() + (i + 1) * 5 * MIN) }))]
    const online: [Status, 'DELIVERY' | 'PICKUP', 'WHISH' | 'CASH', minutesAgo: number, [string, string, number][]][] = [
      ['PENDING', 'DELIVERY', 'CASH', 2, [['margherita', 'M', 1], ['cola', 'ONE', 2]]], ['CONFIRMED', 'PICKUP', 'CASH', 6, [['pepperoni', 'L', 1]]], ['PREPARING', 'DELIVERY', 'WHISH', 14, [['shish-taouk-toum', 'M', 2]]],
      ['READY', 'PICKUP', 'WHISH', 22, [['funghi', 'S', 1], ['ayran', 'ONE', 1]]], ['OUT_FOR_DELIVERY', 'DELIVERY', 'CASH', 35, [['diavola', 'M', 1], ['toum-dip', 'ONE', 1]]], ['DELIVERED', 'DELIVERY', 'WHISH', 180, [['quattro-formaggi', 'L', 1]]],
      ['PAYMENT_FAILED', 'PICKUP', 'WHISH', 50, [['musakhan', 'M', 1]]], ['REJECTED', 'DELIVERY', 'CASH', 90, [['bbq-chicken', 'M', 1]]], ['CANCELLED', 'PICKUP', 'CASH', 120, [['halloumi-mint', 'M', 1]]], ['REFUNDED', 'DELIVERY', 'WHISH', 1500, [['sujuk-cheese', 'M', 1]]],
    ]
    for (const [status, fulfilment, how, minutesAgo, wanted] of online) {
      const key = status.toLowerCase(), start = at(-minutesAgo * MIN), items = lines(key, wanted), subtotal = sum(items), fee = fulfilment === 'DELIVERY' ? DELIVERY : 0, total = subtotal + fee
      const method = how === 'WHISH' ? 'WHISH' : fulfilment === 'DELIVERY' ? 'CASH_ON_DELIVERY' : 'CASH_ON_PICKUP'
      const paid = status === 'REFUNDED' ? 'REFUNDED' : how === 'CASH' ? (status === 'REJECTED' || status === 'CANCELLED' ? 'CANCELLED' : 'PENDING') : status === 'PAYMENT_FAILED' ? 'FAILED' : 'CAPTURED'
      const last = new Date(start.getTime() + path[status].length * 5 * MIN), done = ['DELIVERED', 'REFUNDED', 'REJECTED', 'CANCELLED'].includes(status)
      const nowAt = status in stage ? stage[status as keyof typeof stage] : null
      await tx.order.create({ data: {
        id: id(`order:${key}`), userId: customerId, branchId, status, fulfilment, source: 'APP', kitchenStage: nowAt, stageStartedAt: nowAt && last, contactName: 'Lina Example', contactPhone: '+96100000002', contactEmail: 'guest@example.com',
        ...(fulfilment === 'DELIVERY' ? { deliveryAddress: { line1: 'Example street 1', area: 'Mar Mikhael', city: 'Beirut', countryCode: 'LB', latitude, longitude } } : {}),
        currency: 'USD', currencyExponent: 2, subtotalMinor: subtotal, deliveryFeeMinor: fee, taxIncludedMinor: taxInside(total), totalMinor: total, paymentMethod: method, createdAt: start, completedAt: done ? last : null,
        items: { create: items.map((x) => ({ ...x, kitchenStage: nowAt ?? 'QUEUED' })) }, history: { create: history(key, status, start) },
        payments: { create: { id: id(`payment:${key}`), method, status: paid, provider: how === 'WHISH' ? 'whish-simulation' : 'cash', providerReference: how === 'WHISH' ? `demo-${key}` : null, amountMinor: total, refundedMinor: paid === 'REFUNDED' ? total : 0, currency: 'USD', createdAt: start, capturedAt: paid === 'CAPTURED' || paid === 'REFUNDED' ? start : null,
          ...(paid === 'REFUNDED' ? { refunds: { create: { id: id('refund'), amountMinor: total, status: 'SUCCEEDED' as const, reason: 'Arrived cold', requestedByUserId: staff.cashier, approvedByUserId: staff.manager, completedAt: last } } } : {}) } },
        ...(fulfilment === 'DELIVERY' && (status === 'OUT_FOR_DELIVERY' || status === 'DELIVERED') ? { delivery: { create: { id: id(`delivery:${key}`), riderUserId: staff.rider, status: status === 'DELIVERED' ? 'DELIVERED' as const : 'PICKED_UP' as const, assignedAt: last, pickedUpAt: last, deliveredAt: status === 'DELIVERED' ? last : null } } } : {}),
      } })
    }

    // Table 4: four friends, everybody pays their own pizza and a quarter of the salad. Two have paid.
    const sessionId = id('session'), friends = ['Karim', 'Yara', 'Omar', 'Sara'], opened = at(-70 * MIN)
    const shiftId = id('cash-shift')
    await tx.cashShift.create({ data: { id: shiftId, branchId, cashierUserId: staff.cashier, openedAt: at(-6 * HOUR), openingFloat: { USD: 10_000, LBP: 200_000_000 } } })
    await tx.tableSession.create({ data: { id: sessionId, tableId: id('table:4'), status: 'BILLING', waiterUserId: staff.waiter, joinCode: '2048', approvedAt: opened, openedAt: opened, splitMode: 'BY_ITEM',
      guests: { create: friends.map((name, i) => ({ id: id(`guest:${name}`), displayName: name, colorIndex: i, tokenHash: secretHash(id(`guest-token:${name}`)), joinedAt: opened })) } } })
    const round = lines('table', [['margherita', 'M', 1, 'Karim'], ['pepperoni', 'M', 1, 'Yara'], ['shish-taouk-toum', 'M', 1, 'Omar'], ['funghi', 'M', 1, 'Sara'], ['fattoush', 'ONE', 1]]), total = sum(round)
    const salad = round[4]
    if (!salad) throw new Error('The table has no shared dish')
    await tx.order.create({ data: {
      id: id('order:table'), branchId, status: 'DELIVERED', kitchenStage: 'SERVED', fulfilment: 'DINE_IN', source: 'QR_TABLE', tableSessionId: sessionId, roundNumber: 1, takenByUserId: staff.waiter, currency: 'USD', currencyExponent: 2,
      subtotalMinor: total, taxIncludedMinor: taxInside(total), totalMinor: total, createdAt: opened, items: { create: round.map((x) => ({ ...x, kitchenStage: 'SERVED' as const })) }, history: { create: history('table', 'DELIVERED', opened) },
    } })
    for (const [i, name] of friends.entries()) {
      const own = round[i]
      if (!own) throw new Error(`${name} has no dish`)
      // What does not divide by four goes to the first people, so the parts add up exactly.
      const part = Math.floor(salad.lineTotalMinor / 4) + (i < salad.lineTotalMinor % 4 ? 1 : 0), amount = own.lineTotalMinor + part, paid = i < 2
      await tx.billShare.create({ data: {
        id: id(`share:${name}`), sessionId, guestId: id(`guest:${name}`), label: name, mode: 'BY_ITEM', status: paid ? 'PAID' : 'DRAFT', amountMinor: amount, currency: 'USD', paidAt: paid ? at(-5 * MIN) : null,
        items: { create: [{ orderItemId: own.id, allocatedMinor: own.lineTotalMinor }, { orderItemId: salad.id, allocatedMinor: part }] },
        ...(paid ? { payments: { create: { id: id(`payment:${name}`), method: i ? 'WHISH' as const : 'CASH_AT_TABLE' as const, provider: i ? 'whish-simulation' : 'cash', providerReference: i ? 'demo-table' : null, status: 'CAPTURED' as const, amountMinor: amount, currency: 'USD', capturedAt: at(-5 * MIN), ...(i ? {} : { cashShiftId: shiftId, collectedByUserId: staff.waiter, tendered: { USD: amount } }) } } } : {}),
      } })
    }
  }, { timeout: 60_000 })
}
