import { describe, expect, it } from 'vitest'
import { checkStart } from '../../apps/api/src/start-check'

const live = { NODE_ENV: 'production', PAYMENT_WHISH_MODE: 'live', SMS_PROVIDER: 'twilio' }
describe('starting the API', () => {
  it('starts in production when nothing pretends', () => expect(checkStart(live)).toEqual([]))
  it.each(['fake', 'demo', 'Simulation', '', undefined])('refuses production with Whish on "%s"', (v) => expect(() => checkStart({ ...live, PAYMENT_WHISH_MODE: v })).toThrow('PAYMENT_WHISH_MODE'))
  it('refuses production when codes only go to the console', () => expect(() => checkStart({ ...live, SMS_PROVIDER: 'console' })).toThrow('SMS_PROVIDER'))
  it('may pretend on a developer computer', () => expect(checkStart({})).toEqual(['PAYMENT_WHISH_MODE', 'SMS_PROVIDER']))
})
