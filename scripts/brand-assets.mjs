// Cuts the owner's logo into the pieces the apps need. Run: node scripts/brand-assets.mjs
import sharp from 'sharp'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const logo = path.join(root, 'brand/habibizza-logo.png')
const { color } = JSON.parse(await readFile(path.join(root, 'packages/tokens/tokens.json'), 'utf8'))
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

const { data: whole, info } = await sharp(logo).raw().toBuffer({ resolveWithObject: true })
// The source has a faint haze around the shapes: push low alpha to zero, keep the edge soft.
const data = whole
for (let i = 3; i < data.length; i += 4) data[i] = data[i] < 40 ? 0 : Math.min(255, Math.round(((data[i] - 40) / 205) * 255))
const raw = { raw: { width: info.width, height: info.height, channels: 4 } }
// Two steps: sharp would trim before it extracts.
const cut = async (d, left, top, width, height) => sharp(await sharp(d, raw).extract({ left, top, width, height }).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer()

// On green, the green letters become cream; red parts stay.
const light = Buffer.from(data)
const [r, g, b] = hex(color.onBrand)
for (let i = 0; i < light.length; i += 4) if (light[i] < 110) { light[i] = r; light[i + 1] = g; light[i + 2] = b }

const mascot = await cut(data, 70, 255, 370, 480)
const word = await cut(data, 455, 380, 1025, 325)
const wordOnly = await cut(data, 455, 380, 1025, 245)
const wordLight = await cut(light, 455, 380, 1025, 325)
// The whole logo: the pizza man and the word, as the owner drew it.
const full = await cut(data, 70, 255, 1410, 480)
// The pizza man keeps his own colours, but his dark hat line and tassel would vanish on green: a thin cream edge goes behind him.
const greenAll = onGreen(), fullLight = await cut(greenAll, 60, 245, 1420, 500), mascotLight = await cut(greenAll, 60, 245, 385, 500)


function onGreen(data = whole, keep = 445) {
  const EDGE = 5, w = info.width, h = info.height, out = Buffer.from(keep === 445 ? light : data), split = 445 // left of this column stands the pizza man
  for (let y = 0; y < h; y++) for (let x = 0; x < split; x++) {
    const i = (y * w + x) * 4
    let near = 0
    for (let dy = -EDGE; dy <= EDGE; dy++) for (let dx = -EDGE; dx <= EDGE; dx++) {
      const yy = y + dy, xx = x + dx
      if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue
      near = Math.max(near, data[(yy * w + xx) * 4 + 3] * Math.min(1, Math.max(0, EDGE + 0.5 - Math.hypot(dx, dy))))
    }
    const a = data[i + 3] / 255, back = (near / 255) * (1 - a), all = a + back
    const over = (c, k) => (all ? Math.round((data[i + c] * a + k * back) / all) : 0)
    out[i] = over(0, r); out[i + 1] = over(1, g); out[i + 2] = over(2, b); out[i + 3] = Math.round(all * 255)
  }
  return out
}

// The tassel on its own, so it can swing on the website. Both pieces keep the same frame and lie exactly on each other.
const body = Buffer.from(data), tassel = Buffer.from(data)
for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
  const i = (y * info.width + x) * 4, isTassel = x >= 282 && x < 400 && y >= 255 && y < 363 && data[i] < 110
  if (isTassel) body[i + 3] = 0; else tassel[i + 3] = 0
}
const frame = (d) => sharp(d, raw).extract({ left: 60, top: 245, width: 385, height: 500 }).resize({ height: 450 }).png({ compressionLevel: 9, palette: true })
const parts = { 'man-body': frame(onGreen(body, 0)), 'man-tassel': frame(onGreen(tassel, 0)) }

const icon = async (bg, size, pad, out) => {
  const m = await sharp(mascot).resize({ height: Math.round(size * (1 - pad * 2)) }).png().toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } }).composite([{ input: m }]).png().toFile(out)
}
const dirs = ['apps/mobile/assets', 'apps/dashboard/public/brand', 'apps/table/public/brand'].map((d) => path.join(root, d))
for (const d of dirs) {
  await mkdir(d, { recursive: true })
  await sharp(mascot).resize({ height: 440 }).png({ compressionLevel: 9, palette: true }).toFile(path.join(d, 'mascot.png'))
  await sharp(mascotLight).resize({ height: 450 }).png({ compressionLevel: 9, palette: true }).toFile(path.join(d, 'mascot-light.png'))
  await sharp(word).resize({ width: 800 }).png({ palette: true }).toFile(path.join(d, 'wordmark.png'))
  await sharp(wordLight).resize({ width: 800 }).png({ palette: true }).toFile(path.join(d, 'wordmark-light.png'))
  await sharp(full).resize({ width: 1000 }).png({ palette: true }).toFile(path.join(d, 'logo.png'))
  await sharp(fullLight).resize({ width: 1000 }).png({ palette: true }).toFile(path.join(d, 'logo-light.png'))
  await icon(color.bg, 256, 0.1, path.join(d, 'icon-256.png'))
}
for (const [n, p] of Object.entries(parts)) await p.toFile(path.join(root, 'apps/dashboard/public/brand', n + '.png'))
const m = dirs[0]
await icon(color.bg, 1024, 0.12, path.join(m, 'icon.png'))
await icon({ r: 0, g: 0, b: 0, alpha: 0 }, 1024, 0.24, path.join(m, 'android-foreground.png'))
await icon(color.bg, 1284, 0.34, path.join(m, 'splash.png'))
for (const [n, buf] of Object.entries({ mascot, word, wordOnly, full, fullLight })) { const i = await sharp(buf).metadata(); console.log(n, i.width, i.height) }
