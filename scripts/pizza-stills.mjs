// Finished pictures of the pizzas on the menu, so that a phone shows them at once instead of painting them itself.
// Run it after a change to the menu in packages/fixtures or to the pizza artwork: node scripts/pizza-stills.mjs
// A pizza without a picture here, for example one with extra olives, is still painted on the phone.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { runnerImport } from 'vite'

const root = join(import.meta.dirname, '..'), out = join(root, 'apps/mobile/assets/pizzas'), load = async (name) => (await runnerImport(join(root, `packages/${name}/src/index.ts`), { logLevel: 'error' })).module
const { hash, layersOf, VIEW } = await load('pizza'), { seedWorld, sceneOf } = await load('fixtures')
/** The first is for lists, the second for everything bigger. */
const SIZES = [192, 720]

const parts = new Map()
/** The drawing below cannot read WebP, so each part goes in as PNG. */
async function part(name) {
  if (!parts.has(name)) parts.set(name, 'data:image/png;base64,' + (await sharp(join(root, 'packages/pizza/art', name + '.webp')).png().toBuffer()).toString('base64'))
  return parts.get(name)
}
/** The same order and places as `paint` in packages/pizza/src/web.ts and `stillUri` in the phone app. */
async function draw(scene) {
  const l = layersOf(scene), many = async (list, f) => (await Promise.all(list.map(f))).join('')
  const prim = async (p) => `<image href="${await part(p.img)}" x="${-p.u / 2}" y="${-p.u / 2}" width="${p.u}" height="${p.u}"${p.a ? ` transform="rotate(${p.a})"` : ''}/>`
  const clip = (side, inside) => (side === 'WHOLE' ? inside : `<g clip-path="url(#${side})">${inside}</g>`)
  const clipped = async (c) => clip(c.side, await many(c.prims, prim))
  const layer = async (t) => clip(t.pieces.length === 1 ? t.side : 'WHOLE', await many(t.pieces, async (p) => `<g transform="translate(${p.x} ${p.y}) rotate(${p.a}) scale(${p.s})">${await many(p.prims, prim)}</g>`))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1440" viewBox="${-VIEW / 2} ${-VIEW / 2} ${VIEW} ${VIEW}"><defs><clipPath id="LEFT"><rect x="-110" y="-110" width="110" height="220"/></clipPath><clipPath id="RIGHT"><rect x="0" y="-110" width="110" height="220"/></clipPath><filter id="shade" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3.4" stdDeviation="3.5" flood-color="rgb(40,24,10)" flood-opacity="0.34"/></filter></defs><g filter="url(#shade)">${await many(l.doughBaked, prim)}</g>${await many(l.sauce, clipped)}${await many(l.cheeseBaked, clipped)}${await many(l.toppings, layer)}</svg>`
}

rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true })
const rows = []
for (const p of seedWorld(Date.now()).products.filter((x) => x.base.crust)) {
  const scene = sceneOf(p), big = await sharp(Buffer.from(await draw(scene)), { unlimited: true }).png().toBuffer()
  for (const px of SIZES) await sharp(big).resize(px, px).webp({ quality: 82, alphaQuality: 90, effort: 5 }).toFile(join(out, `${p.slug}-${px}.webp`))
  rows.push(`  ${hash(JSON.stringify(scene))}: [${SIZES.map((px) => `require('../../assets/pizzas/${p.slug}-${px}.webp')`).join(', ')}], // ${p.slug}`)
}
writeFileSync(join(root, 'apps/mobile/src/pizza/stills.ts'), `// Made by scripts/pizza-stills.mjs. The number is the hash of the scene, so a pizza that changed never shows an old picture.\n/* eslint-disable @typescript-eslint/no-require-imports */\nexport const SMALL = ${SIZES[0]}\nexport const stills: Record<number, [small: number, big: number] | undefined> = {\n${rows.join('\n')}\n}\n`)
console.log(`${rows.length} pizzas, ${rows.length * SIZES.length} pictures`)
