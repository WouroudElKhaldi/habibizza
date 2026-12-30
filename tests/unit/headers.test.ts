import { expect, it } from 'vitest'
import dashboard from '../../apps/dashboard/next.config.ts'
import table from '../../apps/table/next.config.ts'

it('T-51: pages of both apps say the same: no foreign frame, no guessing of types, and only what they use of the phone', async () => {
  const [first] = await dashboard.headers?.() ?? [], [other] = await table.headers?.() ?? []
  expect(first?.headers).toEqual(other?.headers)
  expect(Object.fromEntries((first?.headers ?? []).map((h) => [h.key, h.value]))).toMatchObject({ 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "frame-ancestors 'self'", 'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(), payment=()' })
})
