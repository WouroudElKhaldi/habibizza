import { cells, clamp, fbm, hex, mix3, noise, smooth } from './core.mjs'

// Sides and drinks, seen from above like the pizzas. A plate or glass, what is in it, and loose pieces on top.
const green = hex('#1F4D3A'), greenDark = hex('#0F2C20'), glaze = hex('#EFE4CC')
/** Glazed bowl: dark green outside, cream inside. `inside(x, y, deep)` paints the food. */
const bowl = (inside, fill = 76) => (x, y) => {
  const q = Math.hypot(x, y), d = 95 + 0.5 * noise(x / 30, y / 30, 3) - q; if (d <= -0.4) return null
  const a = smooth(-0.4, 0.4, d)
  if (d < 11) { const t = clamp(d / 11), n = fbm(x / 7, y / 7, 5, 4); return { a, h: 6 + Math.sin(Math.PI * t ** 0.8) * 5, c: mix3(mix3(green, greenDark, clamp(n * 0.6 + 0.2)), hex('#B98B4A'), smooth(0.86, 0.97, t) * 0.85), g: 0.75, p: 60 } }
  const wall = smooth(84, fill - 2, q), food = q < fill + 1.5 * noise(x / 6, y / 6, 8) ? inside(x, y, (fill - q) / fill) : null
  if (food) return { ...food, a, h: food.h - 2 }
  return { a, h: 8 - wall * 9, c: glaze.map((v) => v * (1 - 0.25 * wall)), g: 0.5, p: 50 }
}
/** Glass from above: clear rim, drink, ice. */
const glass = (drink, top) => (x, y) => {
  const q = Math.hypot(x, y), d = 80 - q; if (d <= -0.4) return null
  const a = smooth(-0.4, 0.4, d)
  if (d < 6.5) { const t = d / 6.5; return { a: a * 0.94, h: Math.sin(Math.PI * t) * 4 + 4, c: mix3(hex('#C9DAD2'), hex('#F6FBF8'), 0.5 + 0.5 * Math.sin(Math.atan2(y, x) * 2 + 0.8)), g: 0.95, p: 70 } }
  const f = top(x, y, q), shade = 1 - 0.35 * smooth(62, 74, q); return f ? { ...f, a } : { a, h: fbm(x / 18, y / 18, 4, 3) * 1.4, c: drink(x, y).map((v) => v * shade), g: 0.7, p: 60 }
}
const ice = (x, y, cx, cy, r, turn) => { const c = Math.cos(turn), s = Math.sin(turn), X = (x - cx) * c + (y - cy) * s, Y = -(x - cx) * s + (y - cy) * c, d = r - (Math.abs(X) ** 5 + Math.abs(Y) ** 5) ** 0.2; return d <= 0 ? null : { h: 3 + 3 * Math.sqrt(1 - (1 - clamp(d / 5)) ** 2) + fbm(X / 6, Y / 6, 9, 3), c: mix3(hex('#E8F1C8'), hex('#FFFFFF'), clamp(0.35 + fbm(X / 8, Y / 8, 2, 4))), g: 0.95, p: 50 } }
function lemon(x, y, cx, cy, r) {
  const X = x - cx, Y = y - cy, q = Math.hypot(X, Y), d = r - q; if (d <= 0) return null
  const an = Math.atan2(Y, X), wedge = Math.abs(Math.sin(an * 4)), pulp = smooth(0.12, 0.3, wedge) * smooth(r - 4, r - 5.5, q) * smooth(2, 4, q), n = fbm(an * 26, q / 6, 6, 4)
  let c = mix3(hex('#FFF6C8'), mix3(hex('#F6D23C'), hex('#FFEE8A'), clamp(0.5 + n)), pulp); c = mix3(c, hex('#EFC01E'), smooth(2.6, 1.6, d)); return { h: 6 + pulp * (1.2 + n) - smooth(1.4, 0, d) * 2, c, g: 0.75, p: 46 }
}
const cream = (white, shade, swirl) => (x, y, q) => { const n = fbm(x / 14, y / 14, 11, 4), u = (Math.hypot(x, y) + 5 * n * 2) / 17 - Math.atan2(y, x) / 6.2832, w = swirl * (0.5 + 0.5 * Math.cos(u * 6.2832)), f = fbm(x / 3, y / 3, 12, 3); void q; return { h: w * 3 + n * 2.6 + f * 0.05, c: mix3(white, shade, clamp(0.25 - w * 0.25 + n * 0.5)), g: 0.4, p: 26 } }

/** Toasted flat bread, torn. Only for the salad. */
export function pita(x, y, s) {
  const w = 1.2 * noise(x / 4, y / 4, s), d = Math.min(7.5 - y, 0.86 * x + 0.5 * y + 7.5, -0.86 * x + 0.5 * y + 7.5) + w; if (d <= -0.2) return null
  const n = fbm(x / 4, y / 4, s, 4), k = cells(x / 5, y / 5, s + 2), b = smooth(0.5, 0.1, k[0]) * (k[1] > 0.5 ? 1 : 0.2)
  let c = mix3(hex('#F3D08C'), hex('#D9953F'), clamp(0.35 + n + b * 0.35 + smooth(1.8, 0, d) * 0.5)); c = mix3(c, hex('#8A4A14'), clamp(b * 0.5 + n * 0.4) * 0.8)
  return { a: smooth(-0.2, 0.2, d), h: Math.sqrt(1 - (1 - clamp(d / 1.6)) ** 2) * 1.4 + b * 1.1 + n * 1.2, c, g: 0.12, p: 14 }
}

export const dishes = {
  fattoush: { field: bowl((x, y) => { const n = fbm(x / 9, y / 9, 21, 4), k = cells(x / 14 + n, y / 14, 22), v = Math.abs(fbm(x / 5, y / 5, 23, 4)); return { h: n * 5 + (1 - k[0]) * 4 + v * 3, c: mix3(mix3(hex('#2F6B22'), hex('#7DB342'), clamp(0.4 + n)), hex('#C9DE8A'), smooth(0.08, 0.01, v) * 0.5), g: 0.35, p: 24 } }), tops: [['rocket', 13, 2.6, 58], ['fresh-tomato', 5, 1.9, 50], ['pickles', 6, 1.9, 54], ['red-onion', 5, 2, 48], ['pita', 9, 1.9, 58], ['mint', 5, 1.9, 44], ['sumac', 16, 1.8, 58]] },
  'toum-dip': { field: bowl(cream(hex('#FFFBEE'), hex('#F3E6C2'), 1), 78), light: 0.62, tops: [['mint', 2, 2.3, 9], ['sumac', 9, 1.7, 48]] },
  'mint-lemonade': { field: glass((x, y) => mix3(hex('#C8DA6A'), hex('#EDF2A6'), clamp(0.5 + fbm(x / 22, y / 22, 31, 4))), (x, y) => lemon(x, y, 20, 18, 34) ?? ice(x, y, -30, -20, 19, 0.4) ?? ice(x, y, -20, 32, 17, 1.1) ?? ice(x, y, 24, -34, 16, 0.8)), tops: [['mint', 5, 2.6, 26]], at: [-14, -14] },
  ayran: { field: glass(() => hex('#FFFDF6'), (x, y) => { const k = cells(x / 7, y / 7, 41), k2 = cells(x / 3.4, y / 3.4, 42), n = fbm(x / 16, y / 16, 43, 4), b = (k[1] < 0.5 ? smooth(0.5, 0.36, k[0]) - smooth(0.36, 0.1, k[0]) * 0.6 : 0) + (k2[1] < 0.4 ? smooth(0.45, 0.2, k2[0]) * 0.5 : 0); return { h: n * 2 + b * 0.75, c: mix3(hex('#FFFDF6'), hex('#F3EAD4'), clamp(0.15 + n * 0.4)), g: 0.4, p: 30 } }), light: 0.66, tops: [['mint', 3, 2.4, 10], ['oregano', 6, 1.6, 44]] },
}
