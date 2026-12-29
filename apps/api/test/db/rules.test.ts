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
  const dish = await insert('order_items', { order_id: order, product_name: 'Margherita', variant_name: 'M', base_price_minor: 1500, unit_price_minor: 1500, quantity: 1, line_total_minor: 1500, position: 0 }, on)
  const share = (label: string) => insert('bill_shares', { session_id: session, label, mode: 'BY_ITEM', amount_minor: 1500, currency: 'USD' }, on)
  return { ...w, session, order, dish, first: await share('A'), second: await share('B') }
}
const cover = (share: string, dish: string, minor: number, on = db) => on.query('INSERT INTO bill_share_items (share_id, order_item_id, allocated_minor) VALUES ($1, $2, $3)', [share, dish, minor])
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
    const phones = [new Client({ connectionString: url('app') }), new Client({ connectionString: url('app') })] as const
    await Promise.all(phones.map((p) => p.connect()))
    try {
      await Promise.all(phones.map((p) => p.query('BEGIN')))
      await cover(b.first, b.dish, 1500, phones[0])
      const second = cover(b.second, b.dish, 1500, phones[1]).then(() => 'won', (e: Error) => e.message)
      // The second phone is really waiting for the first one, it did not just come later.
      await expect.poll(async () => (await db.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'")).rows[0].n).toBe(1)
      await phones[0].query('COMMIT')
      expect(await second).toContain('already covered by another share')
    } finally { await Promise.all(phones.map((p) => p.end())) }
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
