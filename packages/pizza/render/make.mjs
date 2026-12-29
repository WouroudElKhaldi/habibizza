// Draws every pizza part and saves it as WebP. Run: node packages/pizza/render/make.mjs [only-this-name]
// Nothing here is a photo or a copy: each part is a formula (see base.mjs and pieces.mjs) lit from the top left.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import sharp from 'sharp'
import { blur, clamp, fbm, noise, rand, render, seedOf, smooth } from './core.mjs'
import { cheeseBaked, cheeses, crust, crusts, pools, sauce, sauces, shreds } from './base.mjs'
import { dishes, pita } from './dishes.mjs'
import { drizzle, drizzles, pieces } from './pieces.mjs'

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '../art'), UNIT = 216, BIG = 880, ICON = 120, VARIANTS = 6
/** Width of the picture in pizza units. Keep equal to `u` in src/toppings.ts. */
const width = (k) => (k === 'egg' ? 44 : 32)
const cheeseKeys = [...Object.keys(cheeses), 'fior-di-latte']
const baseField = (kind, key) => ({ crust: () => crust(key, true), raw: () => crust(key, false), sauce: () => sauce(key), cheese: () => (key === 'fior-di-latte' ? pools(true) : cheeseBaked(key)), light: () => cheeseBaked(key, 0.26), cheeseraw: () => (key === 'fior-di-latte' ? pools(false) : shreds(key, BIG, UNIT)), drizzle: () => drizzle(key) })[kind]()
const look = { crust: { relief: 0.72, ao: 0.1 }, raw: { relief: 0.7, ao: 0.08 }, sauce: { relief: 0.75, ao: 0.2 }, cheese: { relief: 0.8, ao: 0.16 }, light: { relief: 0.8, ao: 0.16 }, cheeseraw: { relief: 0.6, ao: 0.3, aoR: 1.5 }, drizzle: { relief: 0.8, ao: 0.05 } }
const jobs = [
  ...Object.keys(crusts).flatMap((k) => [['crust', k], ['raw', k]]), ...Object.keys(sauces).map((k) => ['sauce', k]), ...cheeseKeys.flatMap((k) => [['cheese', k], ['cheeseraw', k]]), ...Object.keys(cheeses).map((k) => ['light', k]), ...Object.keys(drizzles).map((k) => ['drizzle', k]),
  ...Object.keys(dishes).map((k) => ['dish', k]),
  ...Object.keys(pieces).flatMap((k) => Array.from({ length: VARIANTS }, (_, v) => ['piece', k, v])), ...[...Object.keys(crusts), ...Object.keys(sauces), ...cheeseKeys, ...Object.keys(pieces), ...Object.keys(drizzles)].map((k) => ['icon', k]),
]
export const nameOf = ([kind, key, v]) => `${kind}/${key}${v === undefined ? '' : '-' + v}`

const png = (buf, px) => sharp(Buffer.from(buf.buffer), { raw: { width: px, height: px, channels: 4 } }).png().toBuffer()
/** A soft dark edge below the piece: it lies on the cheese instead of floating over it. */
function grounded(buf, px, unit) {
  const k = px / unit, a = new Float32Array(px * px); for (let i = 0; i < a.length; i++) a[i] = buf[i * 4 + 3] / 255
  const wide = blur(a, px, px, 0.75 * k), dx = Math.round(0.55 * k), dy = Math.round(0.8 * k), res = new Uint8ClampedArray(buf.length)
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const i = y * px + x, s = 0.58 * (wide[clamp(y - dy, 0, px - 1) * px + clamp(x - dx, 0, px - 1)]), p = a[i], al = p + s * (1 - p), o = i * 4
    if (al > 0) { const q = [46, 14, 5]; for (let c = 0; c < 3; c++) res[o + c] = (buf[o + c] * p + q[c] * s * (1 - p)) / al; res[o + 3] = al * 255 }
  }
  return res
}
function piece(key, v, px = width(key) * 4.5) {
  const f = pieces[key] ?? pita, unit = width(key), a = (v / VARIANTS) * Math.PI * 2 + 0.35, c = Math.cos(a), s = Math.sin(a), seed = (seedOf(key) % 9973) + v * 37
  px = Math.round(px); return [grounded(render({ px, unit, relief: 0.8, ao: 0.12, aoR: 2, field: (x, y) => f(x * c + y * s, -x * s + y * c, seed) }), px, unit), px]
}
async function icon(key) {
  if (crusts[key]) { const f = crust(key, true); return png(render({ px: ICON, unit: 204, field: f, relief: 0.7, ao: 0.1, ss: 3 }), ICON) }
  if (pieces[key]) {
    const spread = key === 'egg' ? [[0, 0, 1, 0]] : [[-0.17, -0.16, 0.72, 0], [0.18, 0.14, 0.72, 2], [0.16, -0.2, 0.5, 4]].slice(0, ['fresh-basil', 'mint', 'rocket', 'prosciutto-crudo', 'cooked-ham', 'turkey-ham', 'pork-bacon', 'artichoke'].includes(key) ? 2 : 3)
    const parts = await Promise.all(spread.map(async ([x, y, k, v]) => { const w = Math.round(ICON * k * 1.12), [b, px] = piece(key, v, w); return { input: await png(b, px), left: Math.round(ICON / 2 + x * ICON - w / 2), top: Math.round(ICON / 2 + y * ICON - w / 2) } }))
    const pad = 40; return sharp({ create: { width: ICON + pad * 2, height: ICON + pad * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts.map((p) => ({ ...p, left: p.left + pad, top: p.top + pad }))).png().toBuffer().then((b) => sharp(b).extract({ left: pad, top: pad, width: ICON, height: ICON }).png().toBuffer())
  }
  // Sauces, cheeses and drizzles: a spoonful.
  const f = drizzles[key] ? null : sauces[key] ? sauce(key) : key === 'fior-di-latte' ? null : cheeseBaked(key, -0.6), g = drizzles[key] ? drizzle(key) : null, milk = pools(false), s = seedOf(key + 'i'), unit = 64
  const buf = render({ px: ICON, unit, relief: 0.8, ao: 0.1, ss: 3, field: (x, y) => {
    const q = Math.hypot(x, y), d = 25 * (1 + 0.1 * noise((x / (q || 1)) * 1.6 + 4, (y / (q || 1)) * 1.6, s)) - q; if (d < -0.3) return null
    const lift = 5 * Math.sqrt(1 - (1 - clamp(d / 9)) ** 2)
    if (g) { const z = g(x + 40, y + 8); return z ? { ...z, h: z.h } : null }
    if (!f) { void milk; return { a: smooth(-0.3, 0.4, d), h: lift * 1.6 + fbm(x / 9, y / 9, s, 3) * 2, c: [1, 0.975, 0.91], g: 0.45, p: 26 } }
    const z = f(x, y); return z ? { ...z, a: smooth(-0.3, 0.4, d), h: z.h + lift } : { a: smooth(-0.3, 0.4, d), h: lift, c: [1, 0.86, 0.6], g: 0.4, p: 26 }
  } })
  return png(g ? buf : grounded(buf, ICON, unit), ICON)
}
async function dish(key) {
  const px = 640, { field, tops, at = [0, 0], light = 0.46 } = dishes[key], R = rand(seedOf(key)), parts = [{ input: await png(render({ px, unit: UNIT, field, relief: 0.8, ao: 0.06, aoR: 5, ambient: light }), px), left: 0, top: 0 }]
  for (const [k, n, size, far] of tops) for (let i = 0; i < n; i++) {
    const w = Math.round((width(k) * size * px) / UNIT), a = i * 2.4 + R() * 0.8, q = far * Math.sqrt((i + 0.5) / n), [b, p] = piece(k, i % VARIANTS, Math.min(w, 420))
    parts.push({ input: await png(b, p), left: Math.round(px / 2 + ((at[0] + Math.cos(a) * q) * px) / UNIT - p / 2), top: Math.round(px / 2 + ((at[1] + Math.sin(a) * q) * px) / UNIT - p / 2) })
  }
  return sharp({ create: { width: px, height: px, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).png().toBuffer()
}
async function run([kind, key, v]) {
  let input
  if (kind === 'dish') input = await dish(key)
  else if (kind === 'icon') input = await icon(key)
  else if (kind === 'piece') { const [b, px] = piece(key, v); input = await png(b, px) }
  else input = await png(render({ px: BIG, unit: UNIT, field: baseField(kind, key), ...look[kind] }), BIG)
  await sharp(input).webp({ quality: kind === 'piece' || kind === 'icon' ? 86 : 80, alphaQuality: 90, effort: 4 }).toFile(join(out, nameOf([kind, key, v]) + '.webp'))
}

if (isMainThread) {
  const only = process.argv[2], list = only ? jobs.filter((j) => nameOf(j).includes(only)) : jobs, t = Date.now()
  if (!only) rmSync(out, { recursive: true, force: true })
  for (const k of new Set(jobs.map((j) => j[0]))) mkdirSync(join(out, k), { recursive: true })
  // Big ones first, so that no worker is left alone with a slow one at the end.
  let next = 0; const n = Math.min(list.length, Math.max(2, availableParallelism() - 2))
  await Promise.all(Array.from({ length: n }, () => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url)); const give = () => (next < list.length ? w.postMessage(list[next++]) : w.terminate().then(ok)); w.on('message', give); w.on('error', no); give() })))
  const names = jobs.map(nameOf)
  writeFileSync(join(here, '../src/art-names.ts'), `// Made by render/make.mjs.\nexport const artNames = ${JSON.stringify(names)} as const\nexport type ArtName = (typeof artNames)[number]\n`)
  writeFileSync(join(here, '../../../apps/mobile/src/pizza/files.ts'), `// Made by packages/pizza/render/make.mjs. Metro needs every file written out.\nimport type { ArtName } from '@hbz/pizza'\n/* eslint-disable @typescript-eslint/no-require-imports */\nexport const files: Record<ArtName, number> = {\n${names.map((x) => `  '${x}': require('../../../../packages/pizza/art/${x}.webp'),`).join('\n')}\n}\n`)
  for (const app of ['dashboard', 'table']) { const to = join(here, '../../../apps', app, 'public/pizza'); if (!only) rmSync(to, { recursive: true, force: true }); cpSync(out, to, { recursive: true }) }
  console.log(`${list.length} pictures, ${n} workers, ${((Date.now() - t) / 1000).toFixed(0)} s`)
} else parentPort.on('message', async (job) => { await run(job); parentPort.postMessage(1) })
