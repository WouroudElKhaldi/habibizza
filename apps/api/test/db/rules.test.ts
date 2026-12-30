// The rules that the database itself keeps, whatever the code above it does. Every test runs in a transaction that is taken back.
import { randomUUID } from 'node:crypto'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest'
import { localUrl } from '../../prisma/server.ts'

type Row = Record<string, unknown>
const url = (user: 'app' | 'migrate') => localUrl(user, inject('port'), 'rules')
let db: Client
const insert = async (table: string, row: Row, on = db) => {
  const full: Row = { id: randomUUID(), ...row }, keys = Object.keys(full)
  await on.query(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(full))
  return String(full.id)
}
const now = new Date()

/** A branch, a table and two people of the staff. */
async function world(on = db) {
  const restaurant = await insert('restaurants', { name: 'Test', support_email: 'a@example.com', support_phone: '+96100000000', currency: 'USD', currency_exponent: 2, terms_url: 'x', privacy_url: 'x', updated_at: now }, on)
  const branch = await insert('branches', { restaurant_id: restaurant, name: 'Test', phone: '+96100000001', address_line: 'x', city: 'Beirut', latitude: 33.9, longitude: 35.5, timezone: 'Asia/Beirut', updated_at: now }, on)
  const table = await insert('dining_tables', { branch_id: branch, number: '1', seats: 4, qr_token: randomUUID() }, on)
  const [cashier, manager] = [await insert('users', { email: `${randomUUID()}@example.com`, kind: 'STAFF', updated_at: now }, on), await insert('users', { email: `${randomUUID()}@example.com`, kind: 'STAFF', updated_at: now }, on)]
  return { branch, table, cashier, manager }
}
const party = (table: string, more: Row = {}, on = db) => insert('table_sessions', { table_id: table, join_code: '1234', ...more }, on)
const pickup = (branch: string, more: Row = {}) => insert('orders', { branch_id: branch, fulfilment: 'PICKUP', payment_method: 'CASH_ON_PICKUP', currency: 'USD', currency_exponent: 2, subtotal_minor: 1500, total_minor: 1500, updated_at: now, ...more })
const delivery = (branch: string, more: Row = {}) => pickup(branch, { fulfilment: 'DELIVERY', payment_method: 'CASH_ON_DELIVERY', delivery_address: { city: 'Beirut' }, ...more })
/** One round at a table with one dish of 15.00, and a share for each of two guests. */
async function bill(on = db) {
  const w = await world(on), session = await party(w.table, {}, on)
  const order = await insert('orders', { branch_id: w.branch, fulfilment: 'DINE_IN', table_session_id: session, round_number: 1, currency: 'USD', currency_exponent: 2, subtotal_minor: 1500, total_minor: 1500, updated_at: now }, on)
  const dish = await insert('order_items', { order_id: order, product_name: 'Margherita', variant_name: 'M', base_price_minor: 1500, unit_price_minor: 1500, quantity: 1, line_total_minor: 1500, position: 0, is_halal: true }, on)
  const share = (label: string) => insert('bill_shares', { session_id: session, label, mode: 'BY_ITEM', amount_minor: 1500, currency: 'USD' }, on)
  return { ...w, session, order, dish, first: await share('A'), second: await share('B') }
}
const cover = (share: string, dish: string, minor: number, on = db) => on.query('INSERT INTO bill_share_items (share_id, order_item_id, allocated_minor) VALUES ($1, $2, $3)', [share, dish, minor])
/** Two connections, for what must hold when two people click at the same moment. The first does its work, the second has to wait for it. */
async function together(first: (c: Client) => Promise<unknown>, second: (c: Client) => Promise<unknown>) {
  const two = [new Client({ connectionString: url('app') }), new Client({ connectionString: url('app') })] as const
  await Promise.all(two.map((c) => c.connect()))
  try {
    await Promise.all(two.map((c) => c.query('BEGIN')))
    await first(two[0])
    const late = second(two[1]).then(() => 'went through', (e: Error) => e.message)
    await expect.poll(async () => (await db.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'")).rows[0].n).toBe(1)
    await two[0].query('COMMIT')
    return await late
  } finally { await Promise.all(two.map((c) => c.end())) }
}
const payment = (more: Row) => insert('payments', { method: 'WHISH', provider: 'fake', amount_minor: 1500, currency: 'USD', updated_at: now, ...more })

beforeAll(async () => { db = new Client({ connectionString: url('app') }); await db.connect() })
afterAll(() => db.end())
beforeEach(() => db.query('BEGIN'))
afterEach(() => db.query('ROLLBACK'))

describe('refused', () => {
  it('a dish that is covered twice', async () => {
    const b = await bill()
    await cover(b.first, b.dish, 1500)
    await expect(cover(b.second, b.dish, 1)).rejects.toThrow('already covered by another share')
  })
  it('a second captured payment for one share', async () => {
    const b = await bill()
    await payment({ bill_share_id: b.first, status: 'CAPTURED' })
    await expect(payment({ bill_share_id: b.first, status: 'CAPTURED' })).rejects.toThrow('uq_share_payment_captured')
  })
  it('a payment that belongs to nothing', async () => {
    await expect(payment({})).rejects.toThrow('ck_payment_target')
  })
  it('a total that does not add up', async () => {
    const { branch } = await world()
    await expect(pickup(branch, { total_minor: 1499 })).rejects.toThrow('ck_order_total')
  })
  it('cash on delivery for a pickup', async () => {
    const { branch } = await world()
    await expect(pickup(branch, { payment_method: 'CASH_ON_DELIVERY' })).rejects.toThrow('ck_order_payment')
  })
  it('a delivery without an address', async () => {
    const { branch } = await world()
    await expect(delivery(branch, { delivery_address: null })).rejects.toThrow('ck_order_address')
  })
  it('a delivery without a way to pay', async () => {
    const { branch } = await world()
    await expect(delivery(branch, { payment_method: null })).rejects.toThrow('ck_order_payment')
  })
  it('a changed order total', async () => {
    const { branch } = await world(), order = await pickup(branch)
    await expect(db.query('UPDATE orders SET subtotal_minor = 1, total_minor = 1 WHERE id = $1', [order])).rejects.toThrow('order money is immutable')
  })
  it('two open parties at one table', async () => {
    const { table } = await world()
    await party(table)
    await expect(party(table)).rejects.toThrow('uq_session_open_table')
  })
  it('a refund asked for and approved by the same person', async () => {
    const { branch, cashier } = await world(), paid = await payment({ order_id: await pickup(branch), status: 'CAPTURED' })
    await expect(insert('refunds', { payment_id: paid, amount_minor: 100, reason: 'x', requested_by_user_id: cashier, approved_by_user_id: cashier })).rejects.toThrow('ck_refund_two_people')
  })
  it('giving back more than was paid', async () => {
    const { branch } = await world(), paid = await payment({ order_id: await pickup(branch), status: 'CAPTURED' })
    await expect(db.query('UPDATE payments SET refunded_minor = 1501 WHERE id = $1', [paid])).rejects.toThrow('ck_payment_money')
  })
  it('stock below zero', async () => {
    const { branch } = await world(), product = await insert('products', { slug: randomUUID(), name: 'x', description: 'x', updated_at: now })
    await db.query('INSERT INTO branch_product_availability (branch_id, product_id, stock_count, updated_at) VALUES ($1, $2, 0, now())', [branch, product])
    await expect(db.query('UPDATE branch_product_availability SET stock_count = stock_count - 1 WHERE product_id = $1', [product])).rejects.toThrow('ck_stock')
  })
  it('the same round number twice at one table', async () => {
    const b = await bill()
    await expect(insert('orders', { branch_id: b.branch, fulfilment: 'DINE_IN', table_session_id: b.session, round_number: 1, currency: 'USD', currency_exponent: 2, subtotal_minor: 0, total_minor: 0, updated_at: now })).rejects.toThrow('orders_table_session_id_round_number_key')
  })

  // The app user may not even try these two, so the user `migrate`, who owns the tables, shows that the trigger refuses as well.
  const asOwner = async (work: (owner: Client) => Promise<void>) => {
    const owner = new Client({ connectionString: url('migrate') })
    await owner.connect()
    try { await owner.query('BEGIN'); await work(owner) } finally { await owner.query('ROLLBACK'); await owner.end() }
  }
  it('a deleted order', async () => {
    const { order } = await bill()
    await expect(db.query('DELETE FROM orders WHERE id = $1', [order])).rejects.toThrow('permission denied')
    await asOwner(async (o) => { const b = await bill(o); await expect(o.query('DELETE FROM orders WHERE id = $1', [b.order])).rejects.toThrow('DELETE on orders is not allowed') })
  })
  it('rewritten history', async () => {
    await expect(db.query("UPDATE order_status_history SET reason = 'x'")).rejects.toThrow('permission denied')
    await asOwner(async (o) => {
      const b = await bill(o)
      await insert('order_status_history', { order_id: b.order, to_status: 'PENDING', actor_type: 'SYSTEM' }, o)
      await expect(o.query("UPDATE order_status_history SET reason = 'x' WHERE order_id = $1", [b.order])).rejects.toThrow('UPDATE on order_status_history is not allowed')
    })
  })

  it('two phones that claim one dish at the same moment: exactly one wins', async () => {
    // Both must see the same dish, so this one is really saved.
    await db.query('COMMIT')
    const b = await bill()
    expect(await together((c) => cover(b.first, b.dish, 1500, c), (c) => cover(b.second, b.dish, 1500, c))).toContain('already covered by another share')
    expect((await db.query('SELECT share_id FROM bill_share_items WHERE order_item_id = $1', [b.dish])).rows).toEqual([{ share_id: b.first }])
  })
})

describe('allowed', () => {
  it('two people who split one dish', async () => {
    const b = await bill()
    await cover(b.first, b.dish, 750)
    await cover(b.second, b.dish, 750)
    expect((await db.query('SELECT sum(allocated_minor)::int AS n FROM bill_share_items WHERE order_item_id = $1', [b.dish])).rows[0].n).toBe(1500)
  })
  it('a new status for an order', async () => {
    const { branch } = await world(), order = await pickup(branch)
    expect((await db.query("UPDATE orders SET status = 'CONFIRMED' WHERE id = $1", [order])).rowCount).toBe(1)
  })
  it('a new party after the last one closed', async () => {
    const { table } = await world(), first = await party(table)
    await db.query("UPDATE table_sessions SET status = 'CLOSED', closed_at = now() WHERE id = $1", [first])
    await expect(party(table)).resolves.toBeTypeOf('string')
  })
})

describe('branches', () => {
  const plan = (...tables: string[]) => JSON.stringify([{ id: 'f', spots: [{ id: 'k', kind: 'KITCHEN' }, ...tables.map((tableId, i) => ({ id: String(i), kind: 'TABLE', tableId }))] }])
  const save = (branch: string, floors: string) => db.query('INSERT INTO floor_plans (branch_id, floors, updated_at) VALUES ($1, $2, now())', [branch, floors])
  const change = (branch: string, version: number) => db.query('UPDATE floor_plans SET version = $2 WHERE branch_id = $1', [branch, version])
  const show = (branch: string, on: boolean, c = db) => c.query('UPDATE branches SET is_active = $2 WHERE id = $1', [branch, on])

  it('refused: a second plan for one branch', async () => {
    const w = await world()
    await save(w.branch, plan(w.table))
    await expect(save(w.branch, plan())).rejects.toThrow('floor_plans_pkey')
  })
  it('refused: a plan saved over a newer one', async () => {
    const w = await world()
    await save(w.branch, plan(w.table))
    await change(w.branch, 2)
    await expect(change(w.branch, 2)).rejects.toThrow('has changed since it was opened')
  })
  it('refused: a plan with a table of another branch', async () => {
    const [w, other] = [await world(), await world()]
    await expect(save(w.branch, plan(w.table, other.table))).rejects.toThrow('holds a table of another branch')
  })
  it('refused: one table on the plan twice', async () => {
    const w = await world()
    await expect(save(w.branch, plan(w.table, w.table))).rejects.toThrow('stands on the floor plan twice')
  })
  it('refused: an order at a table of another branch', async () => {
    const [w, other] = [await world(), await world()]
    await expect(insert('orders', { branch_id: other.branch, fulfilment: 'DINE_IN', table_session_id: await party(w.table), round_number: 1, currency: 'USD', currency_exponent: 2, subtotal_minor: 0, total_minor: 0, updated_at: now })).rejects.toThrow('orders belongs to another branch')
  })
  it('refused: a share that pays for a dish of another party', async () => {
    const [b, other] = [await bill(), await bill()]
    await expect(cover(other.first, b.dish, 1)).rejects.toThrow('belongs to another party')
  })
  it.each(['a table', 'a pickup'])('refused: money for %s in the till of another branch', async (what) => {
    const [b, other] = [await bill(), await world()], cash_shift_id = await insert('cash_shifts', { branch_id: other.branch, cashier_user_id: other.cashier, opening_float: '{}' })
    const target = what === 'a table' ? { bill_share_id: b.first } : { order_id: await pickup(b.branch) }
    await expect(payment({ ...target, method: 'CASH_AT_TABLE', cash_shift_id })).rejects.toThrow('payments belongs to another branch')
  })
  it('refused: a party that moves to a table of another branch', async () => {
    const [w, other] = [await world(), await world()], session = await party(w.table)
    await expect(db.query('UPDATE table_sessions SET table_id = $2 WHERE id = $1', [session, other.table])).rejects.toThrow('table_sessions belongs to another branch')
  })
  it('a new branch is hidden, and the last open one cannot be hidden', async () => {
    const { branch } = await world()
    expect((await db.query('SELECT is_active FROM branches WHERE id = $1', [branch])).rows).toEqual([{ is_active: false }])
    await show(branch, true)
    await expect(show(branch, false)).rejects.toThrow('last active branch')
  })
  it('two people who each hide one of the last two branches: one stays open', async () => {
    await db.query('COMMIT')
    const { branch } = await world(), { restaurant_id } = (await db.query('SELECT restaurant_id FROM branches WHERE id = $1', [branch])).rows[0]
    const second = await insert('branches', { restaurant_id, name: 'Second', phone: '+96100000001', address_line: 'x', city: 'x', latitude: 34, longitude: 35, timezone: 'Asia/Beirut', updated_at: now })
    await show(branch, true); await show(second, true)
    expect(await together((c) => show(branch, false, c), (c) => show(second, false, c))).toContain('last active branch')
  })
})

describe('one owner', () => {
  const ownerRole = async () => (await db.query("SELECT id FROM roles WHERE key = 'owner'")).rows[0]?.id ?? await insert('roles', { key: 'owner', name: 'Owner', updated_at: now })
  const give = (user_id: string, role_id: string, more: Row = {}, on = db) => insert('user_roles', { user_id, role_id, ...more }, on)

  it('refused: a second one, one for a single branch, and none at all', async () => {
    const w = await world(), role = await ownerRole()
    await db.query('SAVEPOINT a')
    await expect(give(w.manager, role, { branch_id: w.branch })).rejects.toThrow('exactly one owner')
    await db.query('ROLLBACK TO a')
    const first = await give(w.manager, role)
    await db.query('SAVEPOINT b')
    await expect(give(w.cashier, role)).rejects.toThrow('exactly one owner')
    await db.query('ROLLBACK TO b')
    await expect(db.query('DELETE FROM user_roles WHERE id = $1', [first])).rejects.toThrow('only replaced')
  })
  it('allowed: handing it over', async () => {
    const w = await world(), first = await give(w.manager, await ownerRole())
    expect((await db.query('UPDATE user_roles SET user_id = $2 WHERE id = $1', [first, w.cashier])).rowCount).toBe(1)
  })
  it('two people made owner at the same moment: one is', async () => {
    await db.query('COMMIT')
    const w = await world(), role = await ownerRole()
    expect(await together((c) => give(w.manager, role, {}, c), (c) => give(w.cashier, role, {}, c))).toContain('exactly one owner')
    // Later tests want to start without an owner; only the one who owns the tables can do this.
    const o = new Client({ connectionString: url('migrate') })
    await o.connect()
    try { await o.query('ALTER TABLE user_roles DISABLE TRIGGER tg_one_owner'); await o.query('DELETE FROM user_roles'); await o.query('ALTER TABLE user_roles ENABLE TRIGGER tg_one_owner') } finally { await o.end() }
  })
})

describe('dishes and paying', () => {
  const dish = async (more: Row) => insert('order_items', { order_id: await pickup((await world()).branch), product_name: 'Funghi', variant_name: 'M', base_price_minor: 1500, unit_price_minor: 1500, quantity: 1, line_total_minor: 1500, position: 0, is_halal: true, ...more })
  it('refused: a dish that does not say if it is halal', async () => { await expect(dish({ is_halal: null })).rejects.toThrow('is_halal') })
  it('refused: halal with pork on it', async () => { await expect(dish({ contains_haram: ['pork'] })).rejects.toThrow('ck_item_halal') })
  it('refused: a second half without its name', async () => {
    await expect(dish({ other_half_product_id: await insert('products', { slug: randomUUID(), name: 'Diavola', description: 'x', updated_at: now }) })).rejects.toThrow('ck_item_halves')
  })
  it('Whish QR: paid only when somebody of the staff confirms it', async () => {
    const w = await world(), order_id = await pickup(w.branch, { payment_method: 'WHISH_QR' })
    const paid = await payment({ order_id, method: 'WHISH_QR', provider: 'whish-qr' })
    await db.query('SAVEPOINT a')
    await expect(db.query("UPDATE payments SET status = 'CAPTURED' WHERE id = $1", [paid])).rejects.toThrow('ck_payment_qr_person')
    await db.query('ROLLBACK TO a')
    expect((await db.query("UPDATE payments SET status = 'CAPTURED', collected_by_user_id = $2 WHERE id = $1", [paid, w.cashier])).rowCount).toBe(1)
  })
  it('asking to pay in cash: for a share of the own party, and only then', async () => {
    const [b, other] = [await bill(), await bill()], ask = (type: string, share_id: string) => insert('service_requests', { session_id: b.session, type, share_id })
    await ask('CASH', b.first)
    await db.query('SAVEPOINT a')
    await expect(ask('WATER', b.first)).rejects.toThrow('ck_request_share')
    await db.query('ROLLBACK TO a')
    await expect(ask('CASH', other.first)).rejects.toThrow('service_requests belongs to another branch or party')
  })
})

it('jobs and counters: app may use them, a job is not both done and given up', async () => {
  const job = await insert('outbox_events', { type: 'nightly', payload: '{}' })
  await db.query("INSERT INTO rate_limits VALUES ('hash', now(), 1, now()) ON CONFLICT (key, window_start) DO UPDATE SET hits = rate_limits.hits + 1")
  expect((await db.query('DELETE FROM rate_limits')).rowCount).toBe(1)
  await expect(db.query('UPDATE outbox_events SET published_at = now(), failed_at = now() WHERE id = $1', [job])).rejects.toThrow('ck_outbox_end')
})

describe('a share holds what a dish costs on the bill', () => {
  /** Two dishes of 10.00 with 11 % tax on top. */
  const taxed = async () => {
    const w = await world(), session = await party(w.table)
    const order = await insert('orders', { branch_id: w.branch, fulfilment: 'DINE_IN', table_session_id: session, round_number: 1, currency: 'USD', currency_exponent: 2, subtotal_minor: 2000, tax_minor: 220, total_minor: 2220, updated_at: now })
    const dish = (position: number) => insert('order_items', { order_id: order, product_name: 'Margherita', variant_name: 'M', base_price_minor: 1000, unit_price_minor: 1000, quantity: 1, line_total_minor: 1000, position, is_halal: true })
    return { ...w, order, a: await dish(0), b: await dish(1), share: await insert('bill_shares', { session_id: session, label: 'A', mode: 'BY_ITEM', amount_minor: 2220, currency: 'USD' }) }
  }
  const takeOff = (t: Awaited<ReturnType<typeof taxed>>, order_item_id: string, amount_minor: number, type = 'VOID') => insert('order_adjustments', { order_id: t.order, order_item_id, type, amount_minor, reason: 'x', created_by_user_id: t.manager })

  it('allowed: with its tax', async () => { const t = await taxed(); await cover(t.share, t.a, 1110); await cover(t.share, t.b, 1110) })
  it('refused: one cent more', async () => { const t = await taxed(); await expect(cover(t.share, t.a, 1111)).rejects.toThrow('already covered') })
  it('refused: a dish that was taken off', async () => { const t = await taxed(); await takeOff(t, t.b, 1110); await expect(cover(t.share, t.b, 1)).rejects.toThrow('taken off the bill') })
  it('a gift costs nobody anything, and the other dish its full price', async () => {
    const t = await taxed()
    await takeOff(t, t.a, 1110, 'COMP')
    await cover(t.share, t.b, 1110)
    await expect(cover(t.share, t.a, 1)).rejects.toThrow('taken off the bill')
  })
})

describe('corrections of an order', () => {
  const paper = async () => { const w = await world(); return { ...w, order: await insert('orders', { branch_id: w.branch, fulfilment: 'PICKUP', payment_method: 'CASH_ON_PICKUP', currency: 'USD', currency_exponent: 2, subtotal_minor: 1000, total_minor: 1000, price_terms: '{"taxBps":1100}', updated_at: now }) } }
  const adjust = (w: Awaited<ReturnType<typeof paper>>, type: string, amount_minor: number) => insert('order_adjustments', { order_id: w.order, type, amount_minor, reason: 'x', created_by_user_id: w.manager })

  it('refused: other terms than those it was calculated with', async () => { const w = await paper(); await expect(db.query("UPDATE orders SET price_terms = '{}' WHERE id = $1", [w.order])).rejects.toThrow('immutable') })
  it('refused: no terms any more', async () => { const w = await paper(); await expect(db.query('UPDATE orders SET price_terms = NULL WHERE id = $1', [w.order])).rejects.toThrow('immutable') })
  it('allowed: taking off a free dish', async () => { await adjust(await paper(), 'VOID', 0) })
  it('refused: a gift worth nothing', async () => { const w = await paper(); await expect(adjust(w, 'COMP', 0)).rejects.toThrow('ck_adjustment') })
  it('refused: taking off less than nothing', async () => { const w = await paper(); await expect(adjust(w, 'VOID', -1)).rejects.toThrow('ck_adjustment') })
})

it('a tablet that is removed takes only its own sign-ins with it', async () => {
  const w = await world(), tablet = await insert('pos_devices', { branch_id: w.branch, name: 'Till', screen: 'CASHIER', token_hash: 'a'.repeat(64) })
  const signIn = (letter: string, more: Row = {}) => insert('sessions', { user_id: w.cashier, refresh_token_hash: letter.repeat(64), expires_at: now, ...more })
  await signIn('b', { pos_device_id: tablet })
  const full = await signIn('c')
  await db.query('DELETE FROM pos_devices WHERE id = $1', [tablet])
  expect((await db.query('SELECT id FROM sessions WHERE user_id = $1', [w.cashier])).rows).toEqual([{ id: full }])
  expect((await db.query('SELECT recovery_code_hashes FROM users WHERE id = $1', [w.cashier])).rows).toEqual([{ recovery_code_hashes: [] }])
})
