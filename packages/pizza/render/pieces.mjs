import { cells, clamp, fbm, hex, mix, mix3, noise, seedOf, smooth } from './core.mjs'

// Every piece is about 10 units big around 0,0. `v` is the variant number: another shape and another turn, same light.
const dome = (d, w) => { const t = clamp(d / w); return Math.sqrt(1 - (1 - t) ** 2) }
const wob = (x, y, s, amt, f = 1.6) => { const q = Math.hypot(x, y) || 1; return 1 + amt * noise((x / q) * f + 9, (y / q) * f, s) }
const speck = (c, x, y, s, size, share, col, amt = 0.9) => { const k = cells(x / size, y / size, s); return k[1] < share ? mix3(c, col, smooth(0.42, 0.2, k[0]) * amt) : c }
const out = (d, h, c, g = 0.25, p = 26) => (d <= -0.15 ? null : { a: smooth(-0.15, 0.2, d), h, c, g, p })

const salami = ({ r = 10, red = '#B3261A', light = '#D94B32', dark = '#6E100B', fat = '#F0A078', share = 0.22, fatSize = 1.7, cup = 2.4, gloss = 0.75 }) => { const [R, Li, D, F, K] = [red, light, dark, fat, '#3A0A06'].map(hex); return (x, y, s) => {
  const q = Math.hypot(x, y), d = r * wob(x, y, s, 0.07) - q, n = fbm(x / 4, y / 4, s, 4), f = fbm(x / 1.1, y / 1.1, s + 1, 3), rim = smooth(2.6, 0.4, d) * smooth(-0.1, 0.7, d)
  let c = mix3(R, Li, clamp(0.35 + n * 0.9)); c = mix3(c, D, clamp(-n * 0.8 - f * 0.3)); c = speck(c, x + n, y, s + 2, fatSize, share, F, 0.7); c = speck(c, x, y + n, s + 4, 0.9, 0.12, F, 0.5)
  c = mix3(c, K, rim * clamp(0.35 + noise(x / 3, y / 3, s + 5) * 0.8)); return out(d, dome(d, 0.8) * 1.1 + rim * cup + n * 0.8 + f * 0.22, c, gloss * clamp(0.45 + n * 1.3, 0.12, 1), 26)
} }
const leafShape = (w, len, tip = 1) => (x, y) => { const t = (y + len) / (2 * len); if (t <= 0 || t >= 1) return -1; return w * Math.sin(Math.PI * t ** (0.72 * tip)) ** 0.85 - Math.abs(x) }
const leaf = ({ w = 6.4, len = 11, a = '#2E7A32', b = '#0F4418', rib = '#8FC47A', pucker = 1.5, rough = 0 }) => { const [A, B, V] = [a, b, rib].map(hex), shape = leafShape(w, len); return (x0, y0, s) => {
  const bend = 0.018 * (((s % 7) - 3) || 1), x = x0 + bend * y0 * y0 * 0.35, y = y0, saw = rough * noise(y * 1.7, Math.sign(x) * 3, s), d = shape(x, y) + saw; if (d <= -0.2) return null
  const vein = Math.abs(((Math.abs(x) * 0.9 + y + 40) / 3.1) % 1 - 0.5) * 2, mid = smooth(0.7, 0.1, Math.abs(x)), n = fbm(x / 3, y / 3, s, 4), puff = (1 - vein ** 3) * pucker * smooth(0, 2.5, d)
  let c = mix3(B, A, clamp(0.42 + n * 0.75 + puff * 0.16)); c = mix3(c, V, mid * 0.55 + smooth(0.9, 1, vein) * 0.22); c = mix3(c, B, smooth(1.2, 0, d) * 0.5)
  return out(d, puff + Math.abs(x) * 0.42 - mid * 0.7 + n * 0.9 + 0.8 + noise(y / 4, 1, s) * 1.4, c, 0.38, 20)
} }
const chunk = ({ r = 9, light = '#F0C884', mid = '#D0923F', dark = '#7E4413', char = 0.35, flat = 0.8, h = 5, fibre = 1, gloss = 0.28 }) => { const [L, M, D, K] = [light, mid, dark, '#2B1206'].map(hex); return (x, y, s) => {
  const e = Math.hypot(x, y / flat), d = (r * wob(x, y, s, 0.17, 1.2) - e) * 0.9, n = fbm(x / 5, y / 5, s, 4), fi = fbm(x / 5.5, y / 1.1, s + 1, 4) * fibre, fa = cells(x / 5.2, y / 5.2, s + 2)
  if (d <= -0.2) return null
  let c = mix3(M, L, clamp(0.4 + n * 0.8 + fi * 0.45)); c = mix3(c, D, clamp(smooth(2.6, 0, d) * 0.6 - n * 0.5 - fi * 0.25)); const bar = smooth(0.55, 0.95, Math.sin(x * 0.75 + y * 0.3 + s)) * char; c = mix3(c, K, clamp(bar * (0.5 + n)))
  return out(d, dome(d, 4.5) * h + (1 - fa[0]) * 1.3 + fi * 0.75 + n, c, gloss * clamp(0.6 + n), 20)
} }
const band = ({ w = 2.2, len = 10, curve = 0.03, light, mid, dark, h = 1.8, ripple = 0.6, stripes = 0, fat = '#F6D9C0', gloss = 0.4, n: count = 1, gap = 5 }) => { const [L, M, D, F] = [light, mid, dark, fat].map(hex); return (x, y, s) => {
  let best = null
  for (let i = 0; i < count; i++) {
    const oy = (i - (count - 1) / 2) * gap, k = curve * (i % 2 ? -1 : 1) * (0.6 + ((s >> (i + 1)) % 5) / 5), sh = ((s >> (i * 2)) % 5) - 2, X = x - sh, Y = y - oy - k * X * X + 1.2 * noise(X / 5, i, s), W = w * (1 + 0.28 * noise(X / 3.5, i + 9, s + 1)), d = Math.min(W - Math.abs(Y), (len * (1 - 0.12 * i) - Math.abs(X)) * 0.9)
    if (d <= -0.2) continue
    const g = fbm(X / 4, Y / 1.2, s + i, 4), lay = 0.5 + 0.5 * Math.sin((Y / W) * stripes + noise(X / 4, i, s) * 2.4)
    let c = mix3(M, L, clamp(0.4 + g * 0.9)); if (stripes) c = mix3(c, F, smooth(0.62, 0.86, lay)); c = mix3(c, D, clamp(smooth(1, 0, d) * 0.55 - g * 0.5))
    const z = dome(d, W * 0.9) * h + Math.sin(X * 0.9 + s) * ripple + g * 0.7 + i * 0.8; if (!best || z > best.h) best = out(d, z, c, gloss, 24)
  }
  return best
} }
const ring = ({ r = 6, t = 2.4, light, mid, dark, inner, h = 2.4, gloss = 0.6, squash = 1, wobble = 0.05 }) => { const [L, M, D, I] = [light, mid, dark, inner ?? light].map(hex); return (x, y, s) => {
  const q = Math.hypot(x, y / squash) / wob(x, y, s, wobble), e = q - r, d = t / 2 - Math.abs(e); if (d <= -0.2) return null
  const n = fbm(x / 3, y / 3, s, 3); let c = mix3(M, L, clamp(0.35 + n * 0.7)); c = mix3(c, I, smooth(0.1, -t * 0.35, e) * 0.75); c = mix3(c, D, smooth(t * 0.15, t * 0.5, e) * 0.6); return out(d, dome(d, t / 2) * h + n * 0.3, c, gloss, 40)
} }
const slice = ({ r = 8.5, skin, flesh, wet, seed, rooms = 4, room = 0.62, gloss = 0.65, seeds = 0.5, core = 0.2, edge = 0.9, crinkle = 0 }) => { const [S, Fl, W, Se] = [skin, flesh, wet, seed].map(hex); return (x, y, s) => {
  const an = Math.atan2(y, x), q = Math.hypot(x, y), rr = r * wob(x, y, s, 0.05) + crinkle * Math.sin(an * 18), d = rr - q; if (d <= -0.2) return null
  const u = q / rr, sector = Math.abs(Math.sin((an * rooms) / 2 + s)), inRoom = smooth(0.24, 0.5, sector) * smooth(core, core + 0.12, u) * smooth(0.86, 0.76, u) * (room > 0 ? 1 : 0), n = fbm(x / 2.6, y / 2.6, s, 4)
  let c = mix3(Fl, W, inRoom * 0.85); c = mix3(c, mix3(Fl, [1, 1, 1], 0.35), clamp(n * 0.7) * (1 - inRoom)); const k = cells(x / 1.75, y / 1.75, s + 3), sd = k[1] < seeds ? smooth(0.44, 0.24, k[0]) * smooth(0.3, 0.7, inRoom + (room > 0 ? 0 : smooth(0.25, 0.5, u) * smooth(0.85, 0.7, u))) : 0
  c = mix3(c, Se, sd * 0.95); c = mix3(c, S, smooth(edge, edge * 0.45, d)); return out(d, dome(d, 1.1) * 1.7 - inRoom * 0.9 + sd * 0.6 + n * 0.35, c, gloss * (0.45 + inRoom * 0.8), 44)
} }
/** Many small things in one piece: crumbs, seeds, flakes. */
const scatter = ({ n = 8, r = 1.6, area = 8, cols, h = 1.4, long = 1, angular = 0.2, gloss = 0.2, dark = '#3A1A08', edge = 0.35, taper = 0 }) => { const C = cols.map(hex), K = hex(dark); return (x, y, s) => {
  let best = null
  for (let i = 0; i < n; i++) {
    const h1 = seedOf(`${s}/${i}`), a = (h1 % 628) / 100, q = Math.sqrt(((h1 >>> 9) % 1000) / 1000) * area, b = ((h1 >>> 5) % 628) / 100, X0 = x - Math.cos(a) * q, Y0 = y - Math.sin(a) * q; if (Math.abs(X0) > r * 2.4 * long || Math.abs(Y0) > r * 2.4 * long) continue
    const X = X0 * Math.cos(b) + Y0 * Math.sin(b), Y = -X0 * Math.sin(b) + Y0 * Math.cos(b), R = r * (0.7 + ((h1 >>> 13) % 100) / 170), e = Math.hypot(X / long, Y * (1 + (taper * X) / (R * long))), d = R * wob(X, Y, h1 % 9999, angular, 2) - e; if (d <= -0.12) continue
    const m = fbm(X / 1.3, Y / 1.3, h1 % 777, 3), z = dome(d, R * 0.85) * h + m * 0.4 + i * 0.05; if (best && best.h > z) continue
    let c = C[h1 % C.length]; c = mix3(c, mix3(c, [1, 1, 1], 0.4), clamp(m * 0.8)); c = mix3(c, K, clamp(smooth(R * 0.5, 0, d) * edge - m * 0.3)); best = { a: smooth(-0.12, 0.14, d), h: z, c, g: gloss, p: 28 }
  }
  return best
} }

const flesh = hex('#F0DAB4'), tan = hex('#94602C'), gill = hex('#3E2210'), toast = hex('#BE7F3A')
function mushroom(x, y, s) {
  const k = 1 + 0.12 * noise(s, 2, 1), X = x / k, Y = (y + 1.5) / k, side = Math.abs(X)
  const cap = Math.min(9.6 * wob(X, Y, s, 0.05) - Math.hypot(X, Y * 1.12), 3.4 + 0.045 * X * X * (side > 5 ? -0.5 : 1) - Y + 0.5 * noise(X / 3, 3, s)), sw = 2.3 + 0.018 * Math.max(0, Y - 2) ** 2, stem = Math.min(sw - side, 9.6 - Y, Y + 2), d = Math.max(cap, stem); if (d <= -0.2) return null
  const n = fbm(x / 3.2, y / 3.2, s, 4), g = Math.exp(-(((Y - (2.1 - 0.05 * X * X)) / 0.95) ** 2)) * smooth(2.1, 3.1, side) * smooth(8.6, 7.2, side)
  let c = mix3(flesh, toast, clamp(0.26 + n * 0.85 + smooth(2.6, 0.2, d) * 0.4)); c = mix3(c, tan, smooth(0.9, 0.2, d) * 0.7); c = mix3(c, gill, g * clamp(0.75 + 0.4 * Math.sin(X * 5))); c = speck(c, x, y, s + 5, 1.5, 0.1, hex('#6B4A22'), 0.75)
  return out(d, dome(d, 1.3) * 1.8 - g * 1.5 + n * 0.6 + 0.2 * smooth(3, 0, Math.abs(side - 2.4)), c, 0.26, 20)
}
function sheetMeat({ base, light, deep, fat, folds, size = 11, fatEdge = 0, gloss = 0.38 }) { const [B, L, D, F] = [base, light, deep, fat].map(hex); return (x, y, s) => {
  const wx = x + 2.5 * noise(x / 6, y / 6, s), wy = y + 2.5 * noise(x / 6 + 9, y / 6, s), e = (Math.abs(wx / size) ** 3.2 + Math.abs(wy / (size * 0.74)) ** 3.2) ** (1 / 3.2), d = (1 - e) * size * 0.8; if (d <= -0.2) return null
  const n = fbm(x / 7, y / 7, s, 3), u = (wx * 0.8 + wy * 0.5 + n * 2.4) / folds, fold = Math.abs((u % 1 + 1) % 1 - 0.5) * 2, z = (1 - Math.abs(fold * 2 - 1)) ** 0.8, f = fbm(x / 5, y / 1.3, s + 2, 3)
  let c = mix3(B, L, clamp(0.3 + z * 0.4 + n * 0.6)); c = mix3(c, D, clamp(0.4 - z) * 0.7); c = mix3(c, F, clamp(smooth(0.25, 0.6, f) * 0.45 + fatEdge * smooth(2.4, 0.8, d))); return out(d, dome(d, 0.7) * 0.8 + z * 1.25 + n * 1.6, c, gloss, 24)
} }
function rocket(x0, y0, s) {
  const y = y0, x = x0 + 0.02 * y * y * ((s % 2) * 2 - 1), t = (y + 11) / 22; if (t < 0 || t > 1.02) return null
  const lobes = t < 0.62 ? 3.4 * smooth(0, 0.5, t + 0.2) * (0.35 + 0.65 * Math.abs(Math.sin(t * 13 + s))) * smooth(0.64, 0.5, t) + 0.1 : 0.42, tip = t < 0.3 ? 4.2 * Math.sin((t / 0.3) * Math.PI * 0.62) : 0, d = Math.max(lobes, tip * 0.95, 0.4) - Math.abs(x); if (d <= -0.2) return null
  const n = fbm(x / 2.5, y / 2.5, s, 4), mid = smooth(0.6, 0.1, Math.abs(x)); let c = mix3(hex('#1E5A1E'), hex('#4F9A34'), clamp(0.4 + n)); c = mix3(c, hex('#B9D98A'), mid * 0.75); return out(d, dome(d, 1.4) * 0.9 + n * 1.3 + Math.abs(x) * 0.3, c, 0.3, 20)
}
function artichoke(x, y, s) {
  const an = Math.atan2(x, -(y - 8)), q = Math.hypot(x, y - 8), d = Math.min((0.62 - Math.abs(an)) * q * 0.9, 17 * wob(x, y, s, 0.05, 3) - 1.4 * Math.abs(Math.sin(an * 9)) - q, q - 1.4); if (d <= -0.2) return null
  const layer = ((q + 3 * Math.abs(an) * 4) / 3.6) % 1, n = fbm(x / 3, y / 3, s, 4); let c = mix3(hex('#C9C178'), hex('#EFE6B4'), clamp(0.45 + n - layer * 0.4)); c = mix3(c, hex('#7C6A2A'), smooth(0.75, 1, layer) * 0.7 + smooth(1.2, 0, d) * 0.35); return out(d, dome(d, 2) * 1.6 + layer * 1.7 + n * 0.5, c, 0.34, 26)
}
function rod(x, y, s) { // two chips of potato
  let best = null
  for (const [ox, oy, a] of [[-0.5, -2.4, 0.18], [0.8, 2.6, -0.22]]) { const X = (x - ox) * Math.cos(a) + (y - oy) * Math.sin(a), Y = -(x - ox) * Math.sin(a) + (y - oy) * Math.cos(a) + 0.02 * X * X, d = Math.min(9.5 - Math.abs(X), 2 - Math.abs(Y)); if (d <= -0.2) continue; const n = fbm(X / 3, Y / 1.4, s + ox, 4); let c = mix3(hex('#F0B544'), hex('#FBDD8A'), clamp(0.45 + n)); c = mix3(c, hex('#A8641C'), clamp(smooth(7.6, 9.6, Math.abs(X)) * 0.7 + smooth(0.8, 0, d) * 0.5)); const z = smooth(-0.1, 0.9, d) * 2.4 + n * 0.5 + oy * 0.2; if (!best || z > best.h) best = out(d, z, c, 0.3, 22) }
  return best
}
function pineapple(x, y, s) { const q = Math.hypot(x, y + 10), an = Math.atan2(x, y + 10), d = Math.min((0.55 - Math.abs(an)) * q, 18 * wob(x, y, s, 0.02) - q, q - 5); if (d <= -0.2) return null; const n = fbm(an * 22, q / 5, s, 4); let c = mix3(hex('#F3BE2C'), hex('#FFE679'), clamp(0.45 + n)); c = mix3(c, hex('#A85F12'), clamp(smooth(1.4, 0, d) * 0.75 + fbm(x / 3, y / 3, s) * 0.3)); return out(d, dome(d, 1.6) * 2.4 + n * 0.8, c, 0.55, 36) }
function strawberry(x, y, s) { const Y = y + 1, w = 8.4 * Math.sqrt(clamp(1 - ((Y + 2.2) / 11) ** 2)) * (Y > 0 ? 1 - Y * 0.035 : 1), d = Math.min(w - Math.abs(x), 10 - Y, Y + 9 - 1.2 * Math.exp(-(x * x) / 6)); if (d <= -0.2) return null; const n = fbm(x / 3, y / 3, s, 4), u = Math.hypot(x / 1.0, Y / 1.5), ray = Math.abs(Math.sin(Math.atan2(Y, x) * 9)); let c = mix3(hex('#FBD3C4'), hex('#E8483C'), smooth(1, 5.2, u + ray * 0.9)); c = mix3(c, hex('#B3121A'), smooth(2.2, 0.4, d)); const k = cells(x / 2.1, y / 2.1, s); if (d < 2.8 && k[1] < 0.6) c = mix3(c, hex('#F7D77A'), smooth(0.3, 0.16, k[0])); return out(d, dome(d, 1.4) * 2 + n * 0.5, c, 0.6, 40) }
function banana(x, y, s) { const q = Math.hypot(x, y), d = 7.6 * wob(x, y, s, 0.04) - q; if (d <= -0.2) return null; const an = Math.atan2(y, x), n = fbm(x / 3, y / 3, s, 4), star = smooth(3.4, 0.6, q + 1.4 * Math.abs(Math.sin(an * 1.5 + s))); let c = mix3(hex('#FBEDB6'), hex('#EFD27E'), clamp(0.3 + n)); c = mix3(c, hex('#D8B45A'), star * 0.6); const k = cells(x / 1.1, y / 1.1, s); if (q < 3 && k[1] < 0.35) c = mix3(c, hex('#5B3A16'), smooth(0.36, 0.2, k[0])); return out(d, dome(d, 1) * 1.7 - star * 0.4 + n * 0.3, c, 0.35, 26) }
function egg(x, y, s) { const q = Math.hypot(x, y), d = 17 * wob(x, y, s, 0.16, 1.4) - q; if (d <= -0.2) return null; const n = fbm(x / 6, y / 6, s, 4), yo = 6.4 - Math.hypot(x - 1.5, y + 1); let c = mix3(hex('#FFFDF6'), hex('#F3E6C6'), clamp(n * 0.8 + smooth(2.6, 0, d) * 0.5)); c = mix3(c, hex('#B56B24'), smooth(1.1, 0, d) * clamp(0.35 + n)); if (yo > 0) c = mix3(hex('#F29A1A'), hex('#FFC23A'), clamp(yo / 6 + n * 0.3)); return out(d, dome(d, 2.6) * 1.8 + n * 1.2 + (yo > 0 ? dome(yo, 5.5) * 4 : 0), c, yo > 0 ? 0.85 : 0.4, yo > 0 ? 60 : 28) }
function shaving(x, y, s) { const X = x + noise(y / 4, 1, s), d = Math.min(9.5 - Math.abs(X), 3.9 * (1 + 0.3 * noise(X / 3, 4, s)) - Math.abs(y + 0.05 * X * X - 2)); if (d <= -0.2) return null; const n = fbm(x / 5, y / 1.3, s, 4); return out(d, dome(d, 0.4) * 0.6 + 2.2 * Math.cos(X / 6) + n * 0.5, mix3(hex('#F3DDA2'), hex('#FFF5D6'), clamp(0.5 + n)), 0.16, 16) }
function halloumi(x, y, s) { const d = Math.min(8.6 - Math.abs(x), 5.6 - Math.abs(y), 12 - Math.abs(x) - Math.abs(y)) + 0.4 * noise(x / 2, y / 2, s); if (d <= -0.2) return null; const n = fbm(x / 3, y / 3, s, 4), bar = smooth(0.5, 0.95, Math.sin((x + y * 0.35) * 1.05 + 1)) * smooth(0.3, 1.6, d); let c = mix3(hex('#FFF7E2'), hex('#F0CF92'), clamp(0.3 + n + smooth(2, 0, d) * 0.5)); c = mix3(c, hex('#8A4A16'), bar * clamp(0.75 + n)); return out(d, smooth(0, 1.4, d) * 2.8 - bar * 0.5 + n * 0.5, c, 0.3, 24) }
function gorgonzola(x, y, s) { const d = 8 * wob(x, y, s, 0.26, 2) - Math.hypot(x, y); if (d <= -0.2) return null; const n = fbm(x / 3, y / 3, s, 4), v = smooth(0.13, 0.02, Math.abs(fbm(x / 4.5, y / 4.5, s + 4, 3))); let c = mix3(hex('#FFFBEC'), hex('#F0DFAE'), clamp(0.3 + n)); c = mix3(c, hex('#4E6F86'), v * 0.85); return out(d, dome(d, 3) * 2 + n * 1.2 - v * 0.6, c, 0.4, 28) }
function walnut(x, y, s) { const d = (7.4 * wob(x, y, s, 0.12, 2.4) - Math.hypot(x, y / 0.85)) * 0.9; if (d <= -0.2) return null; const f = Math.abs(fbm(x / 3, y / 3, s, 4)), mid = smooth(0.9, 0.1, Math.abs(x)); let c = mix3(hex('#6B3F19'), hex('#C99A5C'), clamp(f * 3.4)); c = mix3(c, hex('#4A280D'), mid * 0.6); return out(d, dome(d, 3) * 2.6 + clamp(f * 4) * 1.6 - mid * 1.3, c, 0.2, 18) }
function almond(x, y, s) { const d = leafShape(5.8, 9.4, 1.35)(x, y); if (d <= -0.2) return null; const n = fbm(x / 1.4, y / 5, s, 4); let c = mix3(hex('#FBE9C6'), hex('#E3B87A'), clamp(0.3 + n + smooth(1.6, 0, d) * 0.4)); c = mix3(c, hex('#8E5320'), smooth(0.75, 0.2, d) * 0.9); return out(d, dome(d, 0.8) * 1.1 + n * 0.35, c, 0.22, 20) }

const greens = (cols, n, r, area) => scatter({ n, r, area, cols, h: 0.8, long: 1.35, angular: 0.5, gloss: 0.22, dark: '#0F3312' })
export const pieces = {
  'beef-pepperoni': salami({}), 'pork-pepperoni': salami({ red: '#BE2C1C', light: '#E25A3A', fat: '#F6B48C' }), 'spicy-salami': salami({ r: 10.4, red: '#A51E18', light: '#C8392A', dark: '#5C0B0A', fat: '#F7D8C4', share: 0.42, fatSize: 2.3, cup: 1.3 }), sujuk: salami({ r: 9.4, red: '#84261A', light: '#A84526', dark: '#430D08', fat: '#D98A52', share: 0.32, cup: 2 }),
  'prosciutto-crudo': sheetMeat({ base: '#B23A3C', light: '#E08078', deep: '#7A1A22', fat: '#FBE3D8', folds: 9, fatEdge: 0.95, size: 12 }), 'cooked-ham': sheetMeat({ base: '#E69A98', light: '#F9CFC8', deep: '#B9615F', fat: '#FCE6DE', folds: 13 }), 'turkey-ham': sheetMeat({ base: '#E3AE94', light: '#F7D9C4', deep: '#AE7356', fat: '#FBEADC', folds: 13 }),
  'pork-bacon': band({ w: 3.1, len: 11, light: '#D0523C', mid: '#A32A1C', dark: '#521008', fat: '#F4CDA4', stripes: 5.5, ripple: 1.3, curve: 0.02, gloss: 0.6 }), 'barbecue-chicken': chunk({ light: '#C97A38', mid: '#8E4416', dark: '#4A1A06', gloss: 0.6 }), 'grilled-chicken': chunk({ light: '#E9B768', mid: '#BC7A2E', dark: '#6A360E', char: 0.8 }), 'shish-taouk': chunk({ light: '#EDAE48', mid: '#C06F1A', dark: '#6E340A', char: 0.75 }),
  'chicken-shawarma': band({ n: 3, gap: 4.8, w: 2.1, len: 9.4, light: '#DDA25A', mid: '#A8642A', dark: '#54270B', curve: 0.03, ripple: 0.7 }), 'lahm-bi-ajin-mince': scatter({ n: 13, r: 2, area: 9, cols: ['#7E331C', '#A2512E', '#5E2212', '#B8653A'], h: 1.8, angular: 0.4, gloss: 0.4 }), 'ground-beef': scatter({ n: 7, r: 2.7, area: 7, cols: ['#6E3A20', '#8C5230', '#54290F'], h: 2.4, angular: 0.45, gloss: 0.35 }),
  mushrooms: mushroom, 'red-onion': ring({ r: 6.8, t: 1.9, light: '#D99CC2', mid: '#A34480', dark: '#5F1B4C', inner: '#F6E4EF', h: 1.7, gloss: 0.55, squash: 0.86, wobble: 0.1 }), 'caramelised-onion': band({ n: 3, gap: 4, w: 1.25, len: 9, light: '#E0A04A', mid: '#A9641E', dark: '#5C2C08', curve: 0.06, ripple: 0.4, gloss: 0.75 }),
  'green-pepper': band({ w: 2.3, len: 9.4, light: '#8CC94E', mid: '#3F8A25', dark: '#1C4E12', curve: 0.055, h: 2.2, gloss: 0.8, ripple: 0.2 }), 'black-olives': ring({ r: 5.6, t: 5, light: '#4A3B42', mid: '#231A20', dark: '#0C080B', inner: '#5C4A44', h: 3.4, gloss: 0.8 }), 'green-olives': ring({ r: 5.6, t: 5, light: '#BCC25A', mid: '#87913A', dark: '#4E5718', inner: '#D8DA92', h: 3.4, gloss: 0.75 }),
  'cherry-tomato': slice({ r: 8.6, skin: '#A8150E', flesh: '#E5432E', wet: '#F07A3E', seed: '#F9DE9C', rooms: 3 }), 'fresh-tomato': slice({ r: 9.8, skin: '#B01C10', flesh: '#E8543A', wet: '#EE7E48', seed: '#F9E2A8', rooms: 6, core: 0.3 }), jalapeno: slice({ r: 7.4, skin: '#1F6A1E', flesh: '#A9D06A', wet: '#6FA03A', seed: '#FBF1C8', rooms: 4, edge: 1.6, seeds: 0.4 }), pickles: slice({ r: 8.4, skin: '#4E6B1C', flesh: '#B9C25C', wet: '#C9CF78', seed: '#EEF0BC', rooms: 3, edge: 1.1, crinkle: 0.35, seeds: 0.45 }),
  sweetcorn: scatter({ n: 6, r: 2.7, area: 7.4, cols: ['#FFCB2E', '#F7B416', '#FFDC5C'], h: 2.6, long: 1.15, angular: 0.12, gloss: 0.7, dark: '#A86708', taper: 0.25 }), artichoke, 'french-fries': rod, pineapple, strawberry, banana, egg, parmesan: shaving, gorgonzola, halloumi, feta: scatter({ n: 6, r: 3, area: 7, cols: ['#FFFEFA', '#F6F0E0'], h: 2.6, angular: 0.28, gloss: 0.25, dark: '#D9C08C' }),
  'fresh-basil': leaf({}), mint: leaf({ w: 5.4, len: 10, a: '#3E9A4E', b: '#17552C', rib: '#B6E0A8', pucker: 1.9, rough: 0.7 }), rocket, parsley: greens(['#3A8A2E', '#246A20', '#5BA844'], 9, 1.7, 7.5), coriander: greens(['#4A9A3A', '#2B7028', '#6CB650'], 7, 2.1, 7.5),
  oregano: scatter({ n: 12, r: 0.75, area: 10, cols: ['#5E6E2A', '#424F1A', '#7C8A3E'], h: 0.5, long: 1.7, angular: 0.4 }), sumac: scatter({ n: 18, r: 0.75, area: 10, cols: ['#8A1430', '#A62440', '#5E0A1E'], h: 0.6 }), 'chili-flakes': scatter({ n: 10, r: 0.95, area: 10, cols: ['#C8200F', '#9A1408', '#E8A33A', '#D9401C'], h: 0.6, long: 1.4, angular: 0.6, gloss: 0.4 }),
  'sesame-seeds': scatter({ n: 9, r: 1.15, area: 10, cols: ['#FBEBC4', '#EFD59C', '#E3BE7C'], h: 0.9, long: 1.7, angular: 0.05, dark: '#8E5F24', taper: 0.25 }), 'pine-nuts': scatter({ n: 4, r: 2, area: 8, cols: ['#F9E4B2', '#EBC885', '#D9A65A'], h: 2, long: 1.9, angular: 0.05, gloss: 0.4, dark: '#7E4C16', taper: 0.28 }), walnuts: walnut, almonds: almond, 'icing-sugar': scatter({ n: 40, r: 0.75, area: 13, cols: ['#FFFFFF'], h: 0.3, angular: 0.5, dark: '#F0E8E0' }), 'chili-oil': scatter({ n: 4, r: 2.6, area: 8, cols: ['#D8400E', '#E8641A'], h: 0.7, angular: 0.35, gloss: 0.9, dark: '#8E1E04' }),
}
/** Drizzles are one picture for the whole pizza. */
export const drizzles = { 'hot-honey': ['#E08A12', '#F9BE46', '#8E4A06', 1.5], 'toum-drizzle': ['#FBF4DF', '#FFFFFF', '#D8C79A', 2.2], 'pomegranate-drizzle': ['#5E0D1E', '#9A2338', '#2C040C', 1.5] }
export function drizzle(key) { const [m, l, d, w] = drizzles[key], [M, L, D] = [m, l, d].map(hex), s = seedOf(key); return (x, y) => {
  const q = Math.hypot(x, y); if (q > 84) return null
  // A hand going to and fro over the pizza.
  const g = 21, X = x * 0.86 - y * 0.5 + 5 * noise(x / 22, y / 22, s), Y = x * 0.5 + y * 0.86 + 4.5 * noise(x / 19, y / 19, s + 1); let e = 99
  for (let k = -6; k <= 6; k++) e = Math.min(e, Math.abs(Y - (k + ((k & 1 ? -1 : 1) * X) / 176) * g) * 0.985)
  const W = w * (1 + 0.5 * noise(x / 9, y / 9, s + 2)) * smooth(82, 74, q), dd = W - e; if (dd <= -0.2) return null
  const n = fbm(x / 4, y / 4, s, 3); return { a: smooth(-0.2, 0.25, dd) * 0.96, h: dome(dd, W) * 2.1 + n * 0.3, c: mix3(mix3(M, L, clamp(0.4 + n)), D, smooth(0.7, 0, dd) * 0.55), g: 0.85, p: 52 }
} }
void mix
