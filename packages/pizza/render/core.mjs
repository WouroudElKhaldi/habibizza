// Tiny software renderer: every picture is a height field plus a colour field, lit from the top left.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export function rand(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export const seedOf = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
/** Smooth value noise, -1 to 1. */
export function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  return mix(mix(h2(xi, yi, s), h2(xi + 1, yi, s), u), mix(h2(xi, yi + 1, s), h2(xi + 1, yi + 1, s), u), v) * 2 - 1
}
export function fbm(x, y, s = 0, oct = 4) { let v = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { v += a * noise(x, y, s + i * 17); n += a; a *= 0.5; const nx = x * 1.62 + y * 1.18 + 3.1; y = y * 1.62 - x * 1.18 + 7.7; x = nx } return v / n }
/** Distance to the nearest random point (0 at the point), and that point's own number. */
export function cells(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y); let d = 9, id = 0, d2 = 9
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = xi + i, cy = yi + j, px = cx + h2(cx, cy, s), py = cy + h2(cx, cy, s + 5), q = Math.hypot(px - x, py - y); if (q < d) { d2 = d; d = q; id = h2(cx, cy, s + 9) } else if (q < d2) d2 = q }
  return [d, id, d2]
}
export function blur(src, w, h, r) { // three box passes
  let a = src, b = new Float32Array(w * h); r = Math.max(1, Math.round(r))
  for (let pass = 0; pass < 3; pass++) {
    const c = new Float32Array(w * h)
    for (let y = 0; y < h; y++) { let sum = 0; for (let x = -r; x <= r; x++) sum += a[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { b[y * w + x] = sum / (2 * r + 1); sum += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)] } }
    for (let x = 0; x < w; x++) { let sum = 0; for (let y = -r; y <= r; y++) sum += b[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { c[y * w + x] = sum / (2 * r + 1); sum += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x] } }
    a = c
  }
  return a
}
/** Bright parts roll off softly instead of turning flat white. */
const film = (v) => (v <= 0.78 ? v : 0.78 + 0.22 * (1 - Math.exp(-(v - 0.78) / 0.3)))
const L = (() => { const l = [-0.46, -0.58, 0.67], n = Math.hypot(...l); return l.map((v) => v / n) })(), H = (() => { const v = [L[0], L[1], L[2] + 1], n = Math.hypot(...v); return v.map((x) => x / n) })()
/**
 * field(x, y) gives { a, h, c: [r, g, b], g: gloss 0-1, p: polish } in pizza units. Returns RGBA.
 * ao: how dark hollows get. Two samples per axis keep edges clean.
 */
export function render({ px, unit, field, relief = 1, ao = 0.5, aoR = 3, ambient = 0.46, ss = 2, warm = 1 }) {
  const n = px * ss, A = new Float32Array(n * n), Z = new Float32Array(n * n), C = new Float32Array(n * n * 3), G = new Float32Array(n * n), P = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * unit, y = ((j + 0.5) / n - 0.5) * unit, f = field(x, y), k = j * n + i
    if (!f || f.a <= 0) continue
    A[k] = clamp(f.a); Z[k] = f.h; C[k * 3] = f.c[0]; C[k * 3 + 1] = f.c[1]; C[k * 3 + 2] = f.c[2]; G[k] = f.g ?? 0.2; P[k] = f.p ?? 24
  }
  const step = unit / n, low = blur(Z, n, n, aoR / step), out = new Uint8ClampedArray(px * px * 4), at = (i, j) => Z[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)]
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    let r = 0, g = 0, b = 0, al = 0
    for (let v = 0; v < ss; v++) for (let u = 0; u < ss; u++) {
      const I = i * ss + u, J = j * ss + v, k = J * n + I, a = A[k]
      if (!a) continue
      const dx = ((at(I + 1, J) - at(I - 1, J)) / (2 * step)) * relief, dy = ((at(I, J + 1) - at(I, J - 1)) / (2 * step)) * relief, q = 1 / Math.hypot(dx, dy, 1)
      const nl = (-dx * L[0] - dy * L[1] + L[2]) * q, nh = Math.max(0, (-dx * H[0] - dy * H[1] + H[2]) * q), hollow = clamp(1 - (low[k] - Z[k]) * ao, 0.35, 1.12)
      const d = (ambient + (1.34 - ambient) * Math.max(0, nl)) * hollow, sp = G[k] * nh ** P[k]
      // Shadows go warm, not grey: that is what food looks like.
      const sh = 1 - clamp(d), cr = C[k * 3] * (d + sh * 0.2 * warm), cg = C[k * 3 + 1] * (d + sh * 0.05 * warm), cb = C[k * 3 + 2] * (d - sh * 0.16 * warm)
      // The brightest channel sets how much light is held back, so cream stays cream.
      const top = Math.max(cr, cg, cb, 0.001), hold = film(top) / top
      r += film(cr * hold + sp * 0.8) * a; g += film(cg * hold + sp * 0.76) * a; b += film(cb * hold + sp * 0.68) * a; al += a
    }
    const o = (j * px + i) * 4
    if (al) { out[o] = (r / al) * 255; out[o + 1] = (g / al) * 255; out[o + 2] = (b / al) * 255; out[o + 3] = (al / (ss * ss)) * 255 }
  }
  return out
}
