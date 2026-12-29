import { cells, clamp, fbm, hex, mix, mix3, noise, rand, seedOf, smooth } from './core.mjs'

/** Rim: width in units of 100. The pizza has radius 100. */
export const crusts = {
  'classic-hand-tossed': { rim: 12, high: 6.2, gold: '#E9A94E', dark: '#A65A1C', pale: '#F6D79C', char: 0.34 },
  'thin-and-crispy': { rim: 7.5, high: 3.6, gold: '#E3A048', dark: '#96501A', pale: '#F3D49C', char: 0.42 },
  'neapolitan-soft': { rim: 16, high: 9, gold: '#EDB869', dark: '#4A2712', pale: '#F8DFAF', char: 0.46 },
  'manakish-dough': { rim: 10, high: 4.6, gold: '#EDB765', dark: '#B26E2A', pale: '#FAE6BC', char: 0.26 },
  'whole-wheat': { rim: 11, high: 5.6, gold: '#B87D40', dark: '#6B3E18', pale: '#D9B27C', char: 0.36, bran: 1 },
  'gluten-free': { rim: 8.5, high: 4, gold: '#E2B06A', dark: '#A9712F', pale: '#F2DCB0', char: 0.22 },
  'charcoal-black-dough': { rim: 12, high: 6.2, gold: '#3B3532', dark: '#191513', pale: '#5E5650', char: 0.2 },
}
export function crust(key, baked) {
  const k = crusts[key], s = seedOf(key), gold = hex(k.gold), dark = hex(k.dark), pale = hex(k.pale), raw = key === 'charcoal-black-dough' ? hex('#4A4440') : key === 'whole-wheat' ? hex('#DDC39A') : hex('#F6EAD0'), black = hex('#1F120A')
  return (x, y) => {
    const r0 = Math.hypot(x, y), an = Math.atan2(y, x), ex = Math.cos(an), ey = Math.sin(an)
    const edge = 98.4 + 1.5 * noise(ex * 2.2 + 5, ey * 2.2, s) + 0.5 * noise(ex * 7, ey * 7, s + 1), a = smooth(edge + 0.35, edge - 0.35, r0)
    if (a <= 0) return null
    const w = k.rim * (1 + 0.16 * noise(ex * 3, ey * 3 + 9, s + 2)), t = clamp((edge - r0) / w), inside = edge - r0 > w
    // A rounded roll that falls steeply outside and gently inside.
    const roll = inside ? 0 : Math.sin(Math.PI * t ** 0.62) ** 0.8, bub = cells(x / 9, y / 9, s + 3), pop = roll * smooth(0.55, 0, bub[0]) * smooth(0, 0.18, bub[2] - bub[0]) * (bub[1] > 0.55 ? 1 : 0)
    const fine = fbm(x / 2.2, y / 2.2, s + 4, 3), h = roll * k.high + pop * (baked ? 1.5 : 0.7) + fine * (baked ? 0.32 : 0.14) + fbm(x / 11, y / 11, s + 5, 3) * 0.7
    if (!baked) return { a, h, c: mix3(raw, hex('#E8D3A8'), clamp(0.25 + fbm(x / 9, y / 9, s, 3) * 0.7 + (k.bran ? (cells(x / 1.6, y / 1.6, s)[0] < 0.2 ? 0.8 : 0) : 0))), g: 0.05, p: 8 }
    const n1 = fbm(x / 13, y / 13, s + 6, 4), n2 = fbm(x / 3.4, y / 3.4, s + 7, 3)
    // Heat: strongest on the shoulder of the roll and at the bottom edge, weakest next to the sauce.
    const heat = clamp(0.5 + n1 * 0.75 + n2 * 0.28 + (t < 0.2 ? (0.2 - t) * 2.2 : 0) - smooth(0.45, 1, t) * 0.75 + pop * 0.35)
    let c = mix3(pale, gold, smooth(0.08, 0.62, heat))
    c = mix3(c, dark, smooth(0.66, 1.12, heat) * 0.85)
    const spot = cells(x / 7.5 + n2 * 0.7, y / 7.5 + n1 * 0.6, s + 8), burnt = spot[1] < k.char * (0.5 + 0.5 * roll) && !inside ? smooth(0.52, 0.02, spot[0] + n2 * 0.2) : 0
    c = mix3(c, mix3(dark, black, k.char), burnt * 0.86)
    if (k.bran && cells(x / 1.5, y / 1.5, s + 9)[0] < 0.22) c = mix3(c, hex('#5B3414'), 0.5)
    const flour = smooth(0.35, 0.75, fbm(x / 5, y / 5, s + 10, 4)) * (key === 'thin-and-crispy' ? 0.1 : 0.26)
    c = mix3(c, hex('#FBE9C4'), key === 'charcoal-black-dough' ? flour * 0.4 : flour * 0.8)
    return { a, h, c, g: 0.09, p: 12 }
  }
}

export const sauces = {
  'tomato-sauce': { c: ['#B5210F', '#DE4420', '#7E1408'], pulp: 1, herb: ['#4B5B1E', 0.05] }, 'san-marzano-crushed': { c: ['#C02612', '#E8512A', '#8A170A'], pulp: 1.6, herb: ['#4B5B1E', 0.03] },
  'spicy-arrabbiata': { c: ['#AC1C0C', '#D8391A', '#6E0F06'], pulp: 1.2, herb: ['#F0B040', 0.12] }, 'vodka-sauce': { c: ['#E0713A', '#F29A62', '#B94A1E'], pulp: 0.6, herb: ['#8A2A10', 0.05] },
  barbecue: { c: ['#5E1F0C', '#8A3714', '#381006'], pulp: 0.5, herb: ['#1F0C05', 0.08] }, 'garlic-olive-oil': { c: ['#EACB7C', '#F6E2A6', '#C9A048'], pulp: 0.5, herb: ['#7C6A22', 0.1] },
  'white-cream-sauce': { c: ['#F6E8C6', '#FFF8E6', '#E4CB98'], pulp: 0.5, herb: ['#4A4A3A', 0.05] }, 'toum-garlic-sauce': { c: ['#F7EED6', '#FFFCF0', '#E3D3A8'], pulp: 0.6, herb: ['#B9A878', 0.03] },
  'basil-pesto': { c: ['#4F7A1E', '#7EA338', '#2D5210'], pulp: 1.7, herb: ['#D9C98A', 0.12] }, muhammara: { c: ['#A5341A', '#CB5A2C', '#6E1D0C'], pulp: 1.9, herb: ['#D8AE74', 0.2] },
  'zaatar-and-olive-oil': { c: ['#5C6526', '#89903E', '#383F12'], pulp: 2.2, herb: ['#EBD7A0', 0.24] }, 'pomegranate-molasses': { c: ['#9A3B22', '#BF6238', '#651F10'], pulp: 1.3, herb: ['#5A160A', 0.08] },
  'chocolate-hazelnut-spread': { c: ['#5A2C12', '#83471F', '#371807'], pulp: 0.35, herb: ['#C08A52', 0.02] },
}
export function sauce(key) {
  const k = sauces[key], s = seedOf(key), [mid, light, deep] = k.c.map(hex), herb = hex(k.herb[0])
  return (x, y) => {
    const r = Math.hypot(x, y), an = Math.atan2(y, x), edge = 88.5 + 2.6 * noise(Math.cos(an) * 3.2, Math.sin(an) * 3.2, s) + 1.6 * fbm(x / 5, y / 5, s + 1, 3), a = smooth(edge + 0.9, edge - 1.4, r)
    if (a <= 0) return null
    const n = fbm(x / 9, y / 9, s + 2, 5), f = fbm(x / 1.9, y / 1.9, s + 3, 3), lump = cells(x / 4.2 + n, y / 4.2, s + 4), pulp = smooth(0.6, 0, lump[0]) * k.pulp
    let c = mix3(mid, light, clamp(0.35 + n * 0.8 + pulp * 0.35)); c = mix3(c, deep, clamp(-n * 0.9 - f * 0.25 + smooth(edge - 7, edge, r) * 0.45))
    const sp = cells(x / 3.1, y / 3.1, s + 6)
    if (sp[1] < k.herb[1] * 2.2) c = mix3(c, herb, smooth(0.34, 0.16, sp[0]) * 0.9)
    return { a, h: n * 2.2 + f * 0.24 + pulp * 0.5 - smooth(edge - 4, edge + 1, r) * 1.6, c, g: 0.2 + 0.5 * smooth(0, 0.35, fbm(x / 6 + 50, y / 6, s + 8, 3)), p: 30 }
  }
}

export const cheeses = {
  mozzarella: { white: '#FFE9B8', yellow: '#FBC655', orange: '#E58420', brown: '#8A3D10', cover: 0.76, tint: '#FFFBEF' }, akkawi: { white: '#FFF0CC', yellow: '#F7CE72', orange: '#DF9236', brown: '#8A4716', cover: 0.78, tint: '#FFFDF5' },
  cheddar: { white: '#FFC95A', yellow: '#F6A02A', orange: '#DB6C14', brown: '#7A3009', cover: 0.7, tint: '#FFB84A' }, fontina: { white: '#FBDD92', yellow: '#EFB64A', orange: '#CF7C22', brown: '#77380F', cover: 0.62, tint: '#FFEFC2' },
  'vegan-mozzarella': { white: '#F8E7BC', yellow: '#EFC670', orange: '#D79440', brown: '#8C531F', cover: 0.62, tint: '#FAF1DA' },
}
/** Melted and browned. Thin places let the sauce shine through, thick ones stay creamy, blisters burn first. */
export function cheeseBaked(key, less = 0) {
  const k = { ...cheeses[key], cover: cheeses[key].cover - less }, s = seedOf(key + '!'), W = hex(k.white), Y = hex(k.yellow), O = hex(k.orange), B = hex(k.brown)
  return (x, y) => {
    const r = Math.hypot(x, y); if (r > 92) return null
    const an = Math.atan2(y, x), wob = fbm(x / 16, y / 16, s, 4), mid = fbm(x / 6.5, y / 6.5, s + 1, 3), fine = fbm(x / 1.9, y / 1.9, s + 2, 2)
    const edge = 85 + 4 * noise(Math.cos(an) * 3, Math.sin(an) * 3, s + 3) + 3.5 * mid, thick = k.cover - 0.24 + wob * 0.62 + mid * 0.42 - smooth(edge - 8, edge, r) * 0.55, body = smooth(-0.1, 0.24, thick)
    if (body <= 0) return null
    const heat = clamp(0.56 - thick * 0.42 + fbm(x / 10 + 40, y / 10, s + 4, 3) * 1.05 + fine * 0.06)
    let c = mix3(W, Y, smooth(0.12, 0.42, heat)); c = mix3(c, O, smooth(0.4, 0.78, heat) * 0.9)
    const b1 = cells(x / 5.4 + mid * 0.5, y / 5.4 + fine * 0.2, s + 5), b2 = cells(x / 2.7, y / 2.7 + fine * 0.3, s + 6), near = smooth(0.2, 0.55, heat)
    const blister = Math.max(b1[1] < 0.3 + near * 0.3 ? smooth(0.36, 0.1, b1[0]) : 0, b2[1] < 0.1 + near * 0.32 ? smooth(0.34, 0.12, b2[0]) * 0.85 : 0)
    c = mix3(c, O, clamp(blister * 1.4) * 0.6); c = mix3(c, B, blister ** 1.6 * (0.45 + near * 0.5))
    return { a: body * (0.8 + 0.2 * smooth(0.05, 0.3, thick)), h: body * 1.3 + mid * 1.45 + fine * 0.03 + blister * 0.3 + wob * 2.6, c, g: 0.5 + 0.35 * smooth(0.1, 0.5, heat), p: 26 }
  }
}
/** Pools instead of a blanket: fior di latte. */
export function pools(baked) {
  const s = 77, R = rand(4242), list = []
  for (let tries = 0; list.length < 13 && tries < 900; tries++) { const a = R() * 6.283, q = Math.sqrt(R()) * 74, m = 11 + R() * 7, p = { x: Math.cos(a) * q, y: Math.sin(a) * q, m }; if (list.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > (o.m + m) * 0.92)) list.push(p) }
  const W = hex('#FFF3D6'), Y = hex('#FBDC94'), O = hex('#E9A048'), B = hex('#8C4414')
  return (x, y) => {
    const n = fbm(x / 7, y / 7, s, 3), f = fbm(x / 2.4, y / 2.4, s + 1, 2), wx = x + n * 5, wy = y + fbm(x / 6 + 30, y / 6, s, 4) * 5; let v = 0
    for (const p of list) { const d = Math.hypot(wx - p.x, wy - p.y) / (p.m * (baked ? 1.16 : 0.94)); if (d < 1) v = Math.max(v, 1 - d) }
    const a = smooth(0, baked ? 0.1 : 0.05, v); if (a <= 0) return null
    if (!baked) return { a, h: Math.sqrt(clamp(v * 1.7)) * 3.2 + f * 0.25 + n * 0.5, c: mix3(W, hex('#F3E9D2'), clamp(0.2 + n)), g: 0.3, p: 30 }
    const heat = clamp(0.62 - v * 1.6 + n * 0.8 + f * 0.2), b = cells(x / 4.6, y / 4.6, s + 4), bl = b[1] < 0.26 + heat * 0.25 ? smooth(0.4, 0.1, b[0]) : 0
    let c = mix3(W, Y, smooth(0.15, 0.6, heat)); c = mix3(c, O, smooth(0.55, 1, heat) * 0.75); c = mix3(c, B, bl * (0.2 + heat * 0.6))
    return { a: a * mix(0.8, 1, smooth(0, 0.2, v)), h: Math.sqrt(clamp(v * 1.5)) * 3 + n * 1.25 + f * 0.03 + bl * 0.25, c, g: 0.6, p: 28 }
  }
}
/** Raw shreds: thousands of little curved sticks lying across each other. */
export function shreds(key, px, unit) {
  const k = cheeses[key], R = rand(seedOf(key + 'raw')), n = px, Z = new Float32Array(n * n), V = new Float32Array(n * n), T = hex(k.tint), D = mix3(T, hex('#D9C08C'), 0.55)
  for (let i = 0; i < 2300; i++) {
    const a = R() * 6.283, q = Math.sqrt(R()) * 84, x = Math.cos(a) * q, y = Math.sin(a) * q, dir = R() * 6.283, len = 5 + R() * 9, bend = (R() - 0.5) * 0.16, w = 0.75 + R() * 0.45, z = 0.6 + R() * 2.6, v = R()
    let cx = x, cy = y, d = dir
    for (let t = 0; t < len; t += 0.35) {
      const I = (cx / unit + 0.5) * n, J = (cy / unit + 0.5) * n, W = (w / unit) * n
      for (let j = Math.floor(J - W); j <= J + W; j++) for (let ii = Math.floor(I - W); ii <= I + W; ii++) { if (ii < 0 || j < 0 || ii >= n || j >= n) continue; const e = Math.hypot(ii - I, j - J) / W; if (e > 1) continue; const h = z + Math.sqrt(1 - e * e) * w * 1.5; if (h > Z[j * n + ii]) { Z[j * n + ii] = h; V[j * n + ii] = v } }
      cx += Math.cos(d) * 0.35; cy += Math.sin(d) * 0.35; d += bend * 0.35
    }
  }
  return (x, y) => { const i = Math.floor((x / unit + 0.5) * n), j = Math.floor((y / unit + 0.5) * n), z = Z[j * n + i]; return z ? { a: 1, h: z, c: mix3(T, D, V[j * n + i] * 0.6), g: 0.12, p: 14 } : null }
}
void mix
