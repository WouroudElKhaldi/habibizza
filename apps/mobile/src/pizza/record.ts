import { BlendMode, ClipOp, FilterMode, MipmapMode, Skia, rect, type SkCanvas, type SkPicture } from '@shopify/react-native-skia'
import { layersOf, VIEW, type Clipped, type PieceLayer, type PizzaScene, type Prim } from '@hbz/pizza'
import { tokens } from '@hbz/tokens'
import { art } from './art'

export const BATCHES = 4
export type Batch = { art: SkPicture; shadow: SkPicture | null; angle: number }
const plain = Skia.Paint()
/** The same picture as a dark flat shape: the shadow of a piece in the air. */
const dark = Skia.Paint()
dark.setColorFilter(Skia.ColorFilter.MakeBlend(Skia.Color(tokens.color.text), BlendMode.SrcIn))
dark.setAlphaf(0.2)

export function drawPrim(canvas: SkCanvas, p: Prim, paint = plain) {
  const image = art(p.img)
  if (!image) return
  if (p.a) { canvas.save(); canvas.rotate(p.a, 0, 0) }
  canvas.drawImageRectOptions(image, rect(0, 0, image.width(), image.height()), rect(-p.u / 2, -p.u / 2, p.u, p.u), FilterMode.Linear, MipmapMode.Linear, paint)
  if (p.a) canvas.restore()
}
function record(draw: (c: SkCanvas) => void): SkPicture {
  const rec = Skia.PictureRecorder()
  draw(rec.beginRecording(rect(-VIEW, -VIEW, VIEW * 2, VIEW * 2)))
  return rec.finishRecordingAsPicture()
}
const half = (side: 'LEFT' | 'RIGHT') => rect(side === 'LEFT' ? -110 : 0, -110, 110, 220)
export const recordPrims = (prims: Prim[]) => record((c) => prims.forEach((p) => drawPrim(c, p)))
const drawClipped = (c: SkCanvas, list: Clipped[]) => list.forEach(({ side, prims }) => {
  c.save()
  if (side !== 'WHOLE') c.clipRect(half(side), ClipOp.Intersect, true)
  prims.forEach((p) => drawPrim(c, p))
  c.restore()
})
export const recordClipped = (list: Clipped[]) => record((c) => drawClipped(c, list))

function drawPieces(c: SkCanvas, l: PieceLayer, mine: PieceLayer['pieces'], paint = plain) {
  c.save()
  if (l.side !== 'WHOLE' && l.pieces.length === 1) c.clipRect(half(l.side), ClipOp.Intersect, true)
  mine.forEach((p) => { c.save(); c.translate(p.x, p.y); c.rotate(p.a, 0, 0); c.scale(p.s, p.s); p.prims.forEach((q) => drawPrim(c, q, paint)); c.restore() })
  c.restore()
}
export function recordLayer(l: PieceLayer): Batch[] {
  const single = l.pieces.length < BATCHES, hasShadow = l.pieces.length < 18 && !l.key.endsWith('drizzle') && l.key !== 'hot-honey'
  return Array.from({ length: single ? l.pieces.length : BATCHES }, (_, b) => {
    const mine = l.pieces.filter((_, i) => i % (single ? l.pieces.length : BATCHES) === b)
    // Batches come in turn from the two sides.
    return { art: record((c) => drawPieces(c, l, mine)), shadow: hasShadow ? record((c) => drawPieces(c, l, mine, dark)) : null, angle: (b % 2 ? 0 : Math.PI) + (b - 1.5) * 0.45 }
  })
}

/** One still picture of a whole pizza, as a data address. Its art must be loaded. */
export function stillUri(scene: PizzaScene, px: number, baked: boolean) {
  const surface = Skia.Surface.MakeOffscreen(px, px)
  if (!surface) return ''
  const c = surface.getCanvas(), l = layersOf(scene)
  c.translate(px / 2, px / 2); c.scale(px / VIEW, px / VIEW)
  const shade = Skia.Paint()
  shade.setImageFilter(Skia.ImageFilter.MakeDropShadowOnly(0, 3.4, 3.5, 3.5, Skia.Color(/* lint-ok: shadow inside the drawing */ 'rgba(40,24,10,0.34)'), null))
  const dough = baked ? l.doughBaked : l.dough
  dough.forEach((p) => drawPrim(c, p, shade)); dough.forEach((p) => drawPrim(c, p))
  drawClipped(c, l.sauce); drawClipped(c, baked ? l.cheeseBaked : l.cheese)
  l.toppings.forEach((t) => drawPieces(c, t, t.pieces))
  surface.flush()
  return 'data:image/png;base64,' + surface.makeImageSnapshot().encodeToBase64()
}
