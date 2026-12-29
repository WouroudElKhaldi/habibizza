import { Client } from 'pg'
import { describe, expect, inject, it } from 'vitest'
import { DATABASE, localPasswords, localUrl, prisma, setUpUsers, type User } from '../../prisma/server.ts'

const as = async (user: User, sql: string) => {
  const db = new Client({ connectionString: localUrl(user, inject('port'), 'rules') })
  await db.connect()
  try { return await db.query(sql) } finally { await db.end() }
}

describe('database users', () => {
  it.each(['CREATE TABLE x (id int)', 'ALTER TABLE orders ADD x int', 'DROP TABLE carts', 'TRUNCATE carts CASCADE', 'SELECT * FROM _prisma_migrations'])('app cannot: %s', async (sql) => {
    await expect(as('app', sql)).rejects.toThrow(/permission denied|must be owner/)
  })
  it.each(['SELECT email FROM users', 'SELECT * FROM users', 'SELECT contact_phone FROM orders', 'SELECT delivery_address FROM orders', 'SELECT * FROM addresses', 'SELECT * FROM sessions', 'SELECT changes FROM audit_logs', 'UPDATE products SET name = name', 'DELETE FROM carts'])('report cannot: %s', async (sql) => {
    await expect(as('report', sql)).rejects.toThrow('permission denied')
  })
  it('report can add up the sales', async () => {
    await expect(as('report', "SELECT b.name, sum(o.total_minor), count(DISTINCT o.user_id) FROM orders o JOIN branches b ON b.id = o.branch_id JOIN payments p ON p.order_id = o.id GROUP BY 1")).resolves.toBeDefined()
  })
  it('production refuses short passwords', async () => {
    const before = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try { await expect(setUpUsers(localUrl('postgres', inject('port'), 'postgres'), DATABASE, localPasswords)).rejects.toThrow('at least 24 characters') } finally { process.env.NODE_ENV = before }
  })
})

describe('schema.prisma and the migrations', () => {
  const url = () => localUrl('migrate', inject('port'), 'drift')
  const diff = () => prisma(['migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--script'], url()).trim()
  it('describe the same database', async () => {
    expect(diff()).toBe('-- This is an empty migration.')
    const db = new Client({ connectionString: url() })
    await db.connect()
    try { await db.query('ALTER TABLE carts ADD surprise int') } finally { await db.end() }
    expect(diff()).toContain('DROP COLUMN "surprise"')
  })
})
