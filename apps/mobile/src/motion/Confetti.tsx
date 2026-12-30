import './webColors'
import { useEffect, useMemo, useState } from 'react'
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia'
import { cancelAnimation, useDerivedValue, useSharedValue } from 'react-native-reanimated'
import { rng } from '@hbz/pizza'
import { tokens } from '@hbz/tokens'
import { ms, timing, useReducedMotion } from './anim'
import { canDraw } from './graphics'

const BITS = 50
const C = tokens.color
/** Paper bits thrown out of a point, then gravity. One draw call. Change `run` to throw again; 0 is nothing. */
export function Confetti({ run, width, height, x = width / 2, y = height / 2, speed = 1 }: { run: number; width: number; height: number; x?: number; y?: number; speed?: number }) {
  const reduced = useReducedMotion()
  const t = useSharedValue(0)
  const [ended, setEnded] = useState(0)
  const bits = useMemo(() => {
    const r = rng(run + 11), colors = [C.gold, C.tomato, C.sealLight, C.onBrand, C.ember].map((c) => Skia.Color(c))
    return Array.from({ length: BITS }, (_, i) => {
      const a = r() * Math.PI * 2, v = 110 + r() * 210
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 150, spin: (r() - 0.5) * 900, turn: r() * 360, w: 4 + r() * 5, h: 2 + r() * 3, color: colors[i % colors.length] ?? Skia.Color(C.gold) }
    })
  }, [run])
  useEffect(() => {
    if (!run || reduced) return
    t.value = 0
    t.value = timing(1, ms.confetti / speed, 'linear')
    const id = setTimeout(() => setEnded(run), ms.confetti / speed + 50)
    return () => { clearTimeout(id); cancelAnimation(t) }
  }, [run, reduced, speed, t])
  const picture = useDerivedValue(() => createPicture((canvas) => {
    'worklet'
    if (t.value <= 0 || t.value >= 1) return
    const s = t.value * 1.4, paint = Skia.Paint(), drag = (1 - Math.exp(-2.2 * s)) / 2.2
    for (const b of bits) {
      paint.setColor(b.color)
      paint.setAlphaf(Math.min(1, (1 - t.value) * 4))
      canvas.save()
      canvas.translate(x + b.vx * drag, y + b.vy * drag + 230 * s * s)
      canvas.rotate(b.turn + b.spin * s, 0, 0)
      // Paper turning over: it gets thin and wide again.
      canvas.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(s * 7 + b.turn)))
      canvas.drawRect(Skia.XYWHRect(-b.w / 2, -b.h / 2, b.w, b.h), paint)
      canvas.restore()
    }
  }, Skia.XYWHRect(0, 0, width, height)))
  if (!run || reduced || !canDraw || ended === run) return null
  return <Canvas colorSpace="srgb" pointerEvents="none" style={{ position: 'absolute', top: 0, /* lint-ok: a drawing over the whole screen */ left: 0, width, height }}><Picture picture={picture} /></Canvas>
}
