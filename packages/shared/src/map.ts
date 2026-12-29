// The numbers behind the map, for every app: no React, no phone code. A place on the world map is x and y from 0 to 1.
export type LatLng = { latitude: number; longitude: number }
export type Range = { z: number; x0: number; x1: number; y0: number; y1: number }

/** Another tile service needs a change here only. OpenStreetMap asks for: visible credit, only the tiles on the screen, never loading ahead. */
export const MAP = { tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', credit: '© OpenStreetMap contributors', creditUrl: 'https://www.openstreetmap.org/copyright', tile: 256, minZoom: 9, maxZoom: 19 } as const
export const tileUrl = (z: number, x: number, y: number) => MAP.tiles.replace('{z}', String(z)).replace('{x}', String(((x % 2 ** z) + 2 ** z) % 2 ** z)).replace('{y}', String(y))

export function toWorld(p: LatLng) {
  const s = Math.sin((Math.max(-85, Math.min(85, p.latitude)) * Math.PI) / 180)
  return { x: p.longitude / 360 + 0.5, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }
}
export const fromWorld = (x: number, y: number): LatLng => ({ latitude: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, longitude: (x - 0.5) * 360 })
/** How long some kilometres are on the world map near this place. */
export const worldLength = (at: LatLng, km: number) => km / (40075.017 * Math.cos((at.latitude * Math.PI) / 180))

/** Exactly the tiles that a window of w by h shows around x, y. */
export function tilesFor(x: number, y: number, zoom: number, w: number, h: number): Range {
  'worklet'
  const z = Math.max(0, Math.min(19, Math.round(zoom))), n = 2 ** z, px = 256 * 2 ** zoom, dx = w / 2 / px, dy = h / 2 / px
  return { z, x0: Math.floor((x - dx) * n), x1: Math.ceil((x + dx) * n) - 1, y0: Math.max(0, Math.floor((y - dy) * n)), y1: Math.min(n - 1, Math.ceil((y + dy) * n) - 1) }
}
export function tileList(r: Range) {
  const list: { key: string; url: string; x: number; y: number }[] = []
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) list.push({ key: `${r.z}/${x}/${y}`, url: tileUrl(r.z, x, y), x, y })
  return list
}
