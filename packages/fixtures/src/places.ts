import type { Address, Settings } from './types'

export type Point = { latitude: number; longitude: number }
const rad = (d: number) => (d * Math.PI) / 180
/** Straight-line distance on the globe. */
export function distanceKm(a: Point, b: Point) {
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
export const inDeliveryArea = (s: Pick<Settings, 'latitude' | 'longitude' | 'deliveryKm'>, p: Point) => distanceKm(s, p) <= s.deliveryKm
export const pointOf = (a?: Address): Point | undefined => (a?.latitude !== undefined && a.longitude !== undefined ? { latitude: a.latitude, longitude: a.longitude } : undefined)

/** Areas around the example branches with their rough middle: a place to start on the map. */
export const areas: (Point & { name: [en: string, ar: string] })[] = [
  { name: ['Mar Mikhael', 'مار مخايل'], latitude: 33.899, longitude: 35.526 }, { name: ['Hamra', 'الحمرا'], latitude: 33.8962, longitude: 35.4823 }, { name: ['Achrafieh', 'الأشرفية'], latitude: 33.8886, longitude: 35.5195 },
  { name: ['Badaro', 'بدارو'], latitude: 33.8757, longitude: 35.5162 }, { name: ['Bourj Hammoud', 'برج حمود'], latitude: 33.8937, longitude: 35.5405 }, { name: ['Jounieh', 'جونية'], latitude: 33.9808, longitude: 35.6178 }, { name: ['Batroun', 'البترون'], latitude: 34.2553, longitude: 35.6581 },
  { name: ['Jbeil', 'جبيل'], latitude: 34.1211, longitude: 35.6481 }, { name: ['Amchit', 'عمشيت'], latitude: 34.1458, longitude: 35.6419 }, { name: ['Tripoli', 'طرابلس'], latitude: 34.4367, longitude: 35.8497 }, { name: ['El Mina', 'الميناء'], latitude: 34.4486, longitude: 35.8156 },
]
export const nearestArea = (p: Point) => areas.reduce((best, a) => (distanceKm(a, p) < distanceKm(best, p) ? a : best))
