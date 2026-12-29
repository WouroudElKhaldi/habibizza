import { expect, test } from 'vitest'
import { evening } from './help'
import { areas, distanceKm, inDeliveryArea, nearestArea } from '@hbz/fixtures'

const s = evening().settings, at = (en: string) => { const a = areas.find((x) => x.name[0] === en); if (!a) throw new Error(en); return a }
test('distance on the globe', () => {
  expect(distanceKm(at('Hamra'), at('Hamra'))).toBe(0)
  expect(distanceKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(111.19, 1)
})
test('we deliver around the restaurant, and the pin decides', () => {
  expect(inDeliveryArea(s, at('Hamra'))).toBe(true); expect(inDeliveryArea(s, at('Badaro'))).toBe(true)
  expect(inDeliveryArea(s, at('Jounieh'))).toBe(false); expect(inDeliveryArea({ ...s, deliveryKm: 15 }, at('Jounieh'))).toBe(true)
})
test('the pin finds its area', () => expect(nearestArea({ latitude: 33.895, longitude: 35.484 }).name[0]).toBe('Hamra'))
