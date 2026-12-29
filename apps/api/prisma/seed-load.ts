// For the load test only, into an empty database of its own: 200 products, 20,000 customers, 200,000 orders with two dishes each.
import { Client } from 'pg'
import { refuseInProduction } from './db.ts'

export async function seedLoad(url: string, size = { products: 200, customers: 20_000, orders: 200_000 }) {
  refuseInProduction('load')
  const db = new Client({ connectionString: url })
  await db.connect()
  const run = (sql: string) => db.query(sql)
  /** One id for each row, always the same: kind in the first part, number in the last. */
  const id = (kind: number, n: string) => `('0000000${kind}-0000-8000-a000-' || lpad(to_hex(${n}), 12, '0'))::uuid`
  try {
    if ((await run('SELECT 1 FROM branches LIMIT 1')).rowCount) throw new Error('Not done: this database already has a restaurant. The load seed needs an empty one')
    await run('BEGIN')
    await run(`INSERT INTO restaurants (id, name, support_email, support_phone, currency, currency_exponent, terms_url, privacy_url, updated_at) VALUES (${id(1, '1')}, 'Load test', 'load@example.com', '+96100000000', 'USD', 2, 'https://example.com', 'https://example.com', now())`)
    await run(`INSERT INTO branches (id, restaurant_id, name, phone, address_line, city, latitude, longitude, timezone, is_active, updated_at) VALUES (${id(2, '1')}, ${id(1, '1')}, 'Load', '+96100000001', 'Example street', 'Beirut', 33.9, 35.5, 'Asia/Beirut', true, now())`)
    await run(`INSERT INTO dining_tables (id, branch_id, number, seats, qr_token) SELECT ${id(3, 'n')}, ${id(2, '1')}, n::text, 4, 'load-table-' || n FROM generate_series(1, 40) n`)
    await run(`INSERT INTO products (id, slug, name, description, updated_at) SELECT ${id(4, 'n')}, 'load-' || n, 'Load pizza ' || n, 'For the load test', now() FROM generate_series(1, ${size.products}) n`)
    await run(`INSERT INTO product_variants (id, product_id, code, name, price_minor, is_default, updated_at) SELECT ${id(5, 'n * 4 + s')}, ${id(4, 'n')}, (ARRAY['S','M','L'])[s], (ARRAY['Small','Medium','Large'])[s], 800 + s * 300 + n, s = 2, now() FROM generate_series(1, ${size.products}) n, generate_series(1, 3) s`)
    await run(`INSERT INTO users (id, email, full_name, created_at, updated_at) SELECT ${id(6, 'n')}, 'load' || n || '@example.com', 'Load customer ' || n, now() - n * interval '30 minutes', now() FROM generate_series(1, ${size.customers}) n`)
    // The newest 60 are still in the kitchen, the rest is done. Spread over a year.
    const price = (k: number) => `(1100 + (n * ${k}) % ${size.products} + 300)`
    await run(`INSERT INTO orders (id, user_id, branch_id, status, fulfilment, currency, currency_exponent, subtotal_minor, total_minor, payment_method, created_at, updated_at, completed_at)
      SELECT ${id(7, 'n')}, ${id(6, `n % ${size.customers} + 1`)}, ${id(2, '1')}, (CASE WHEN n <= 60 THEN 'PREPARING' ELSE 'DELIVERED' END)::"OrderStatus", 'PICKUP', 'USD', 2, ${price(7)} + ${price(11)}, ${price(7)} + ${price(11)}, 'CASH_ON_PICKUP', t, t, CASE WHEN n > 60 THEN t + interval '40 minutes' END
      FROM generate_series(1, ${size.orders}) n, LATERAL (SELECT now() - n * (interval '1 year' / ${size.orders}) AS t) x`)
    for (const [position, k] of [[0, 7], [1, 11]] as const) await run(`INSERT INTO order_items (id, order_id, product_id, variant_id, product_name, variant_name, base_price_minor, unit_price_minor, quantity, line_total_minor, position, is_halal)
      SELECT ${id(8, `n * 2 + ${position}`)}, ${id(7, 'n')}, ${id(4, `(n * ${k}) % ${size.products} + 1`)}, ${id(5, `((n * ${k}) % ${size.products} + 1) * 4 + 2`)}, 'Load pizza', 'Medium', ${price(k)}, ${price(k)}, 1, ${price(k)}, ${position}, true FROM generate_series(1, ${size.orders}) n`)
    await run(`INSERT INTO payments (id, order_id, method, status, provider, amount_minor, currency, created_at, updated_at, captured_at) SELECT ${id(9, "('x' || right(id::text, 8))::bit(32)::int")}, id, 'CASH_ON_PICKUP', (CASE WHEN status = 'DELIVERED' THEN 'CAPTURED' ELSE 'PENDING' END)::"PaymentStatus", 'cash', total_minor, 'USD', created_at, created_at, completed_at FROM orders`)
    await run('COMMIT')
    await run('ANALYZE')
  } finally { await db.end() }
}
