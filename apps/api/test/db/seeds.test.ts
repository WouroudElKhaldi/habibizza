import { execFile } from 'node:child_process'
import { Client } from 'pg'
import { describe, inject, it, vi } from 'vitest'
import { api, localUrl } from '../../prisma/server.ts'

// Each seed is a process of its own. While other tests run at the same time that takes long.
vi.setConfig({ testTimeout: 180_000 })

const fresh = (name: string) => localUrl('app', inject('port'), name)
/** Exactly as a person types it. */
const seed = (which: string, url: string, env: Record<string, string> = {}) => new Promise<{ code: number; out: string }>((done) => {
  execFile(process.execPath, ['prisma/seed.ts', which], { cwd: api, env: { ...process.env, NODE_ENV: 'development', ...env, DATABASE_URL: url } }, (e, out, err) => done({ code: e ? 1 : 0, out: out + err }))
})
const read = async (url: string, sql: string) => {
  const db = new Client({ connectionString: url })
  await db.connect()
  try { return (await db.query(sql)).rows } finally { await db.end() }
}
/** Every row of every table, without the text of the order in which they came. */
const everything = (url: string) => read(url, `SELECT table_name, (xpath('/row/h/text()', query_to_xml(format('SELECT md5(coalesce(string_agg(t::text, chr(10) ORDER BY t::text), '''')) AS h FROM %I t', table_name), false, true, '')))[1]::text AS hash
  FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> '_prisma_migrations' ORDER BY 1`)

describe.concurrent('seeds', () => {
  it('base and catalogue run twice with the same result', async ({ expect }) => {
    const url = fresh('seed_base')
    expect(await seed('base', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect((await read(url, 'SELECT (SELECT count(*)::int FROM permissions) AS permissions, (SELECT count(*)::int FROM roles) AS roles, (SELECT count(*)::int FROM themes) AS themes'))[0]).toEqual({ permissions: 37, roles: 8, themes: 1 })
    expect((await read(url, "SELECT count(*)::int AS n FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE r.key = 'owner'"))[0]).toEqual({ n: 37 })
    expect(await seed('catalogue', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect((await read(url, 'SELECT (SELECT count(*)::int FROM ingredients) AS ingredients, count(*)::int AS pizzas, count(*) FILTER (WHERE is_active)::int AS on FROM products'))[0]).toEqual({ ingredients: 326, pizzas: 195, on: 0 })
    const before = await everything(url)
    expect(await seed('base', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect(await seed('catalogue', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect(await everything(url)).toEqual(before)
  })
  it('a second base seed keeps what the owner changed', async ({ expect }) => {
    const url = fresh('seed_kept')
    await seed('base', url)
    await read(url, "DELETE FROM role_permissions WHERE role_id = (SELECT id FROM roles WHERE key = 'waiter')")
    await read(url, "UPDATE settings SET value = '5' WHERE key = 'orders.refusedDeliveriesBeforeOnlineOnly'")
    expect(await seed('base', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect((await read(url, "SELECT (SELECT count(*)::int FROM role_permissions WHERE role_id = (SELECT id FROM roles WHERE key = 'waiter')) AS waiter, (SELECT value FROM settings WHERE key = 'orders.refusedDeliveriesBeforeOnlineOnly') AS refused"))[0]).toEqual({ waiter: 0, refused: 5 })
  })
  it('demo gives an order in every state and a table that has paid half, also after the catalogue', async ({ expect }) => {
    const url = fresh('seed_demo')
    expect(await seed('catalogue', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect(await seed('demo', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect((await read(url, 'SELECT count(DISTINCT status)::int AS states, cardinality(enum_range(NULL::"OrderStatus")) AS possible FROM orders'))[0]).toEqual({ states: 10, possible: 10 })
    expect((await read(url, "SELECT (SELECT count(*)::int FROM dining_tables) AS tables, (SELECT count(*)::int FROM products WHERE is_active AND kind = 'PIZZA') AS pizzas, (SELECT count(DISTINCT role_id)::int FROM user_roles) AS roles"))[0]).toEqual({ tables: 26, pizzas: 16, roles: 8 })
    expect((await read(url, "SELECT count(*)::int AS shares, count(*) FILTER (WHERE status = 'PAID')::int AS paid, sum(amount_minor)::int - (SELECT total_minor::int FROM orders WHERE fulfilment = 'DINE_IN') AS missing FROM bill_shares"))[0]).toEqual({ shares: 4, paid: 2, missing: 0 })
    expect(await read(url, "SELECT b.name, b.is_active AS open, (SELECT count(*)::int FROM dining_tables d WHERE d.branch_id = b.id) AS tables, (SELECT count(*)::int FROM jsonb_path_query(p.floors, '$[*].spots[*].tableId')) AS drawn, (SELECT count(DISTINCT user_id)::int FROM user_roles r WHERE r.branch_id = b.id) AS people FROM branches b JOIN floor_plans p ON p.branch_id = b.id ORDER BY 1")).toEqual([
      { name: 'Beirut', open: true, tables: 12, drawn: 12, people: 6 }, { name: 'Jbeil', open: true, tables: 6, drawn: 6, people: 3 }, { name: 'Tripoli', open: true, tables: 8, drawn: 8, people: 4 },
    ])
    expect(await read(url, "SELECT p.slug FROM products p WHERE p.kind = 'PIZZA' AND (SELECT count(*) FROM product_ingredients x JOIN ingredients i ON i.id = x.ingredient_id WHERE x.product_id = p.id AND i.kind = 'crust' AND NOT x.is_removable) <> 1")).toEqual([])
    // The halal mark and the allergens follow a changed pizza only if everything that can be added is a known ingredient.
    expect(await read(url, 'SELECT name FROM customization_options WHERE ingredient_id IS NULL')).toEqual([])
    expect((await read(url, "SELECT product_name AS half, other_half_product_name AS other, is_halal AS halal, contains_haram AS because FROM order_items WHERE other_half_product_id IS NOT NULL"))[0]).toEqual({ half: 'Funghi', other: 'Diavola', halal: false, because: ['pork'] })
    expect((await read(url, "SELECT removed_names AS without, 'nuts' = ANY(allergens) AS nuts, is_halal AS halal FROM order_items WHERE cardinality(removed_names) > 0"))[0]).toEqual({ without: ['Almonds'], nuts: false, halal: true })
    // Cash is kept as text, so that no large sum in pounds loses a digit on the way. The server refuses to show a number.
    expect(await read(url, "SELECT DISTINCT jsonb_typeof(c.value) AS kind FROM (SELECT tendered AS cash FROM payments WHERE tendered IS NOT NULL UNION ALL SELECT opening_float FROM cash_shifts) x, jsonb_each(x.cash) c")).toEqual([{ kind: 'string' }])
    const before = await everything(url)
    expect(await seed('demo', url)).toMatchObject({ code: 0, out: expect.not.stringContaining('Error') })
    expect(await everything(url)).toEqual(before)
  })
  it.for(['demo', 'load'])('%s refuses production', async (which, { expect }) => {
    const { code, out } = await seed(which, localUrl('app', inject('port'), 'rules'), { NODE_ENV: 'production' })
    expect(code).toBe(1)
    expect(out).toContain('never runs in production')
  })
})
