import type { ArtName } from './art-names'
import { VIEW, artOf, layersOf, type Clipped, type PizzaScene, type Prim } from './scene'

/** Still pizza pictures in a browser: painted once on a hidden canvas, then kept as one small picture. */
const images = new Map<string, Promise<HTMLImageElement>>()
function load(src: string) {
  const hit = images.get(src)
  if (hit) return hit
  const made = new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => { images.delete(src); no(new Error('no picture ' + src)) }; i.src = src })
  images.set(src, made)
  return made
}
const done = new Map<string, string>(), busy = new Map<string, Promise<string>>()
const nameOf = (scene: PizzaScene, px: number, baked: boolean) => JSON.stringify([scene, px, baked])
/** Few sizes, so that lists share pictures. */
const step = (px: number) => [128, 256, 384, 640].find((s) => s >= px) ?? 896

/** A picture that is ready now, or nothing. */
export const stillNow = (scene: PizzaScene, px: number, baked = true) => done.get(nameOf(scene, step(px), baked))
export function still(scene: PizzaScene, px: number, url: (name: ArtName) => string, baked = true): Promise<string> {
  const size = step(px), key = nameOf(scene, size, baked), ready = done.get(key)
  if (ready) return Promise.resolve(ready)
  const going = busy.get(key)
  if (going) return going
  const made = (async () => {
    const names = artOf(scene, !baked), pics = new Map(await Promise.all(names.map(async (n) => [n, await load(url(n))] as const)))
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d')
    canvas.width = canvas.height = size
    if (!g) throw new Error('no canvas')
    paint(g, size, scene, pics, baked)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', 0.9))
    if (!blob) throw new Error('no picture')
    const uri = URL.createObjectURL(blob)
    done.set(key, uri)
    if (done.size > 160) { const old = done.keys().next().value; if (old) { const u = done.get(old); done.delete(old); if (u) setTimeout(() => URL.revokeObjectURL(u), 30_000) } }
    return uri
  })()
  busy.set(key, made)
  void made.catch(() => undefined).then(() => busy.delete(key))
  return made
}

function paint(g: CanvasRenderingContext2D, size: number, scene: PizzaScene, pics: Map<ArtName, HTMLImageElement>, baked: boolean) {
  const l = layersOf(scene), k = size / VIEW
  g.imageSmoothingQuality = 'high'
  g.setTransform(k, 0, 0, k, size / 2, size / 2)
  const prim = (p: Prim) => { const i = pics.get(p.img); if (!i) return; if (p.a) { g.save(); g.rotate((p.a * Math.PI) / 180) } g.drawImage(i, -p.u / 2, -p.u / 2, p.u, p.u); if (p.a) g.restore() }
  const clip = (side: string, draw: () => void) => { g.save(); if (side !== 'WHOLE') { g.beginPath(); g.rect(side === 'LEFT' ? -110 : 0, -110, 110, 220); g.clip() } draw(); g.restore() }
  const clipped = (c: Clipped) => clip(c.side, () => c.prims.forEach(prim))
  // Soft shadow on the table.
  g.save(); g.shadowColor = 'rgba(40,24,10,.34)'; g.shadowBlur = 7 * k; g.shadowOffsetY = 3.4 * k; (baked ? l.doughBaked : l.dough).forEach(prim); g.restore()
  l.sauce.forEach(clipped);
  (baked ? l.cheeseBaked : l.cheese).forEach(clipped)
  l.toppings.forEach((t) => clip(t.pieces.length === 1 ? t.side : 'WHOLE', () => t.pieces.forEach((p) => { g.save(); g.translate(p.x, p.y); g.rotate((p.a * Math.PI) / 180); g.scale(p.s, p.s); p.prims.forEach(prim); g.restore() })))
}
