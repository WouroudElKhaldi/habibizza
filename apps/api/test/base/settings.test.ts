import { describe, expect, it } from 'vitest'
import { newId, timeOf } from '../../src/ids.ts'
import { readSettings } from '../../src/settings.ts'

const live = { NODE_ENV: 'production', DATABASE_URL: 'postgresql://app:made-for-this-test@db.example/habibizza', DASHBOARD_ORIGIN: 'https://habibizza.example', TABLE_ORIGIN: 'https://table.habibizza.example', PUBLIC_API_URL: 'https://api.habibizza.example', MEDIA_DIR: '/srv/media', PAYMENT_WHISH_MODE: 'live', SMS_PROVIDER: 'twilio' }
describe('settings', () => {
  it('start on a developer computer without any', () => expect(readSettings({})).toMatchObject({ production: false, port: 3001, host: '127.0.0.1' }))
  it('start in production when complete', () => expect(readSettings(live)).toMatchObject({ production: true, fakes: [] }))
  it.each([['DATABASE_URL', undefined], ['DATABASE_URL', 'postgresql://app:local_only@db.example/x'], ['DATABASE_URL', 'mysql://x'], ['DASHBOARD_ORIGIN', 'http://habibizza.example'], ['TABLE_ORIGIN', 'https://habibizza.example/t'], ['PAYMENT_WHISH_MODE', 'demo'], ['PUBLIC_API_URL', undefined], ['MEDIA_DIR', undefined], ['PORT', 'abc'], ['PROXY_HOPS', '99'], ['NODE_ENV', 'prod']])('refuse %s as "%s"', (name, value) => expect(() => readSettings({ ...live, [name]: value })).toThrow(name))
  it('name every mistake at once and never the value', () => {
    let said = ''
    try { readSettings({ ...live, DATABASE_URL: 'mysql://app:hidden@x', PORT: 'x', TABLE_ORIGIN: '' }) } catch (e) { said = String(e) }
    expect(said).toMatch(/DATABASE_URL[\s\S]*PORT[\s\S]*TABLE_ORIGIN|PORT[\s\S]*TABLE_ORIGIN/)
    expect(said).toContain('DATABASE_URL')
    expect(said).not.toContain('hidden')
  })
})

it('ids are unique, valid and in the order they were made', () => {
  const ids = Array.from({ length: 20_000 }, () => newId())
  expect(new Set(ids).size).toBe(ids.length)
  expect([...ids].sort()).toEqual(ids)
  expect(ids.every((i) => /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(i))).toBe(true)
  const future = new Date('2031-01-01T00:00:00Z')
  expect(timeOf(newId(() => future))).toEqual(future)
})
