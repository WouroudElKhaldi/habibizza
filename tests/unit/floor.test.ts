import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { act, around, chairs, freePlace, guestFloors, keepIn, middle, moved, nameOf, placesToFind, planProblem, resized, rotated, sessionOf, spotKinds, spotOfTable, tablesByPlace, whereIs, type Action, type Floor, type Plan, type PlanTable, type Spot, type World } from '@hbz/fixtures'
import { blank, evening, must, NOW, refusal, run, staffWith, table } from './help'

type Save = Extract<Action, { type: 'plan.save' }>
const save = (w: World, o: Partial<Save> = {}): Save => ({ type: 'plan.save', by: staffWith(w, 'owner').id, version: w.plan.version, floors: w.plan.floors, tables: w.tables.map(({ id, number, seats }) => ({ id, number, seats })), ...o })
const spot = (o: Partial<Spot> = {}): Spot => ({ id: 's', kind: 'CUSTOM', x: 100, y: 100, w: 200, h: 100, turn: 0, ...o })
const without = (w: World, tableId: string): Pick<Save, 'floors' | 'tables'> => ({ floors: w.plan.floors.map((f) => ({ ...f, spots: f.spots.filter((s) => s.tableId !== tableId) })), tables: w.tables.filter((t) => t.id !== tableId) })
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => { expect(a.x).toBeCloseTo(b.x, 4); expect(a.y).toBeCloseTo(b.y, 4) }

describe('saving the plan', () => {
  it('a new floor with a new table: it has its own code and guests can sit down', () => {
    const w = blank(), roof: Floor = { id: 'roof', name: ['Roof', 'السطح'], w: 5000, h: 3000, spots: [spot({ id: 't', kind: 'TABLE', tableId: 'new' })] }
    const x = run(w, save(w, { floors: [...w.plan.floors, roof], tables: [...w.tables, { id: 'new', number: ' VIP شرفة ', seats: 40 }] }))
    const t = must(x.tables.find((y) => y.id === 'new'))
    expect(t).toMatchObject({ number: 'VIP شرفة', seats: 40 })
    expect(t.token, 'part of a web address').toMatch(/^habibi-VIP-[a-z0-9]+$/)
    expect(new Set(x.tables.map((y) => y.token)).size).toBe(x.tables.length)
    expect(whereIs(x, 'new')).toEqual(['Roof', 'السطح'])
    expect(must(sessionOf(run(x, { type: 'table.join', token: t.token, guestId: 'g', name: 'Lina' }), t.token)).table.id).toBe('new')
  })
  it('the codes on the other tables keep working', () => {
    const w = evening(), x = run(w, save(w))
    expect(x.tables).toEqual(w.tables)
    expect(x.plan).toEqual({ ...w.plan, version: w.plan.version + 1 })
  })
  it('there is no limit: 40 floors with 50 tables each', () => {
    const w = blank(), tables: PlanTable[] = Array.from({ length: 2000 }, (_, i) => ({ id: 'n' + i, number: 'N' + i, seats: 1 + (i % 30) }))
    const floors = Array.from({ length: 40 }, (_, f): Floor => ({ id: 'f' + f, name: [`Floor ${f}`, `طابق ${f}`], w: 4000, h: 4000, spots: tables.slice(f * 50, f * 50 + 50).map((t, i) => spot({ id: 's' + t.id, kind: 'TABLE', tableId: t.id, x: (i % 10) * 300, y: Math.floor(i / 10) * 300 })) }))
    const x = run(w, save(w, { floors, tables }))
    expect([x.plan.floors.length, x.tables.length]).toEqual([40, 2000])
  })
  it('a table with guests cannot disappear, an empty one can', () => {
    const { world: w } = table(blank(), 2), [one, two] = w.tables
    expect(refusal(w, save(w, without(w, must(one).id)))).toBe('TABLE_OCCUPIED')
    expect(run(w, save(w, without(w, must(two).id))).tables.map((t) => t.number)).not.toContain('2')
  })
  it('two people at once: the second one is told, nothing is lost unseen', () => {
    const w = blank(), first = run(w, save(w))
    expect(refusal(first, save(w))).toBe('VERSION_CONFLICT')
    expect(refusal(run(w, { type: 'table.save', by: staffWith(w, 'owner').id, table: { ...must(w.tables[0]), seats: 3 } }), save(w))).toBe('VERSION_CONFLICT')
  })
  it('a new number while guests sit there: kitchen and calls show it too', () => {
    const w = evening(), t = must(w.tables.find((x) => x.number === '5'))
    for (const x of [run(w, save(w, { tables: w.tables.map((y) => (y.id === t.id ? { ...y, number: 'Garden' } : y)) })), run(w, { type: 'table.save', by: staffWith(w, 'owner').id, table: { ...t, number: 'Garden' } })]) {
      const orders = x.orders.filter((o) => o.sessionId === t.sessionId), calls = x.calls.filter((c) => c.sessionId === t.sessionId)
      expect(orders.length * calls.length).toBeGreaterThan(0)
      expect(new Set([...orders, ...calls].map((o) => o.tableNumber))).toEqual(new Set(['Garden']))
    }
  })
  it('refuses what cannot be drawn or found again', () => {
    const w = blank(), [f] = w.plan.floors, floor = must(f), t = must(w.tables[0]), change = (o: Partial<Spot>): Partial<Save> => ({ floors: [{ ...floor, spots: [{ ...must(floor.spots[0]), ...o }, ...floor.spots.slice(1)] }, ...w.plan.floors.slice(1)] })
    const bad: Record<string, Partial<Save>> = {
      'no floor': { floors: [] }, 'no width': change({ w: 0 }), 'not a number': change({ x: NaN }), 'no name': { tables: w.tables.map((x) => (x.id === t.id ? { ...x, number: ' ' } : x)) }, 'the same number twice': { tables: w.tables.map((x) => (x.id === t.id ? { ...x, number: '2 ' } : x)) },
      'half a seat': { tables: w.tables.map((x) => (x.id === t.id ? { ...x, seats: 1.5 } : x)) }, 'a place without its table': { tables: w.tables.slice(1) }, 'one table in two places': { floors: [{ ...floor, spots: [...floor.spots, spot({ kind: 'TABLE', tableId: t.id })] }, ...w.plan.floors.slice(1)] },
    }
    for (const [name, o] of Object.entries(bad)) expect(refusal(w, save(w, o)), name).toBe('VALIDATION_FAILED')
  })
  it('only with the right to edit tables', () => { const w = blank(); expect(refusal(w, save(w, { by: staffWith(w, 'waiter').id }))).toBe('FORBIDDEN') })
})

describe('reading the plan', () => {
  it('the example has every table once, in the room, and nothing on top of a table', () => {
    const w = blank()
    expect(planProblem(w.plan.floors, w.tables)).toBeUndefined()
    for (const t of w.tables) expect(spotOfTable(w.plan, t.id), t.number).toBeDefined()
    for (const f of w.plan.floors) {
      for (const s of f.spots) expect(keepIn(f, s), nameOf(s)[0]).toBe(s)
      const solid = f.spots.filter((s) => s.kind !== 'ZONE').map(around)
      solid.forEach((a, i) => solid.slice(i + 1).forEach((b) => expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, `${f.name[0]} ${JSON.stringify([a, b])}`).toBe(false)))
    }
  })
  it('says where a table stands: the area around it, or the floor', () => {
    const w = blank(), at = (n: string) => whereIs(w, must(w.tables.find((t) => t.number === n)).id)?.[0]
    expect([at('1'), at('9')]).toEqual(['Ground floor', 'Terrace'])
    expect(tablesByPlace(w).map((g) => [g.place?.[0], g.tables.length])).toEqual([['Ground floor', 8], ['Terrace', 4]])
    const loose = { ...w, tables: [{ id: 'x', number: 'X', seats: 2, token: 'x' }, ...w.tables] }
    expect(tablesByPlace(loose).at(-1)).toMatchObject({ place: undefined, tables: [{ number: 'X' }] })
  })
  it('a turned area still holds only what is really inside it', () => {
    const plan = (x: number, y: number): Plan => ({ version: 1, floors: [{ id: 'f', name: ['Hall', 'صالة'], w: 1000, h: 1000, spots: [spot({ kind: 'ZONE', x: 300, y: 450, w: 400, h: 100, turn: 90, name: ['Garden', 'حديقة'] }), spot({ id: 't', kind: 'TABLE', tableId: 't', x: x - 5, y: y - 5, w: 10, h: 10 })] }] })
    expect(whereIs({ plan: plan(500, 320) }, 't')?.[0]).toBe('Garden')
    expect(whereIs({ plan: plan(320, 500) }, 't')?.[0]).toBe('Hall')
  })
  it('guests never read the name of a room for staff', () => {
    const w = blank(), plan: Plan = { version: 1, floors: [{ ...must(w.plan.floors[0]), spots: [spot({ kind: 'OFFICE', staffOnly: true, name: ['Safe with the cash', 'الخزنة'], tone: 'red' })] }] }
    expect(JSON.stringify(guestFloors(plan))).not.toMatch(/Safe|الخزنة|OFFICE/)
    expect(JSON.stringify(guestFloors(w.plan))).not.toContain('STORAGE')
    expect(placesToFind(guestFloors(w.plan)).map((p) => p.name[0])).toEqual(expect.arrayContaining(['Toilets', 'Entrance', 'Bar', 'Juice bar', 'Stairs']))
    expect(placesToFind(w.plan.floors, 1)[0]).toMatchObject({ name: ['Toilets', 'الحمامات'], spots: [{ floor: 1 }, { floor: 0 }] })
  })
  it('one language is enough for a name', () => { expect(nameOf(spot({ name: ['Aquarium', ''] }))).toEqual(['Aquarium', 'Aquarium']); expect(nameOf(spot({ name: ['', ' '] }))).toEqual(spotKinds.CUSTOM.name) })
})

describe('moving, turning, resizing', () => {
  const side = fc.integer({ min: 10, max: 800 }), any = fc.record({ x: fc.integer({ min: -3000, max: 3000 }), y: fc.integer({ min: -3000, max: 3000 }), w: side, h: side, turn: fc.integer({ min: -360, max: 360 }) }).map(spot)
  it('nothing leaves the room, however it is turned', () => fc.assert(fc.property(any, (s) => {
    const b = around(keepIn({ w: 1200, h: 1200 }, s))
    expect(Math.min(b.x, b.y)).toBeGreaterThan(-0.02); expect(Math.max(b.x + b.w, b.y + b.h)).toBeLessThan(1200.02)
  })))
  it('a group keeps its shape and stops at the wall together', () => fc.assert(fc.property(fc.array(any.map((s) => keepIn({ w: 2000, h: 2000 }, s)), { minLength: 1, maxLength: 5 }), fc.integer({ min: -5000, max: 5000 }), fc.integer({ min: -5000, max: 5000 }), (list, dx, dy) => {
    const out = moved({ w: 2000, h: 2000 }, list, dx, dy), step = { x: must(out[0]).x - must(list[0]).x, y: must(out[0]).y - must(list[0]).y }
    out.forEach((s, i) => { near({ x: s.x - must(list[i]).x, y: s.y - must(list[i]).y }, step); const b = around(s); expect(Math.min(b.x, b.y)).toBeGreaterThan(-0.03); expect(Math.max(b.x + b.w, b.y + b.h)).toBeLessThan(2000.03) })
  })))
  it('the corner across stays where it is, also when turned', () => fc.assert(fc.property(any, fc.constantFrom(-1, 1), fc.constantFrom(-1, 1), fc.integer({ min: -900, max: 900 }), fc.integer({ min: -900, max: 900 }), (s, sx, sy, dx, dy) => {
    const corner = (q: Spot) => { const m = middle(q), c = rotated((-sx * q.w) / 2, (-sy * q.h) / 2, q.turn); return { x: m.x + c.x, y: m.y + c.y } }, r = resized(s, sx as 1, sy as 1, dx, dy, 5)
    near(corner(r), corner(s)); expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(10)
  })))
  it('a chair for everyone, around the table', () => fc.assert(fc.property(side, side, fc.integer({ min: 1, max: 60 }), fc.boolean(), (w, h, seats, round) => {
    const list = chairs({ x: 0, y: 0, w, h, round }, seats)
    expect(list).toHaveLength(seats)
    expect(new Set(list.map((c) => `${c.x.toFixed(2)} ${c.y.toFixed(2)}`)).size).toBe(seats)
    if (!round) for (const c of list) expect(Math.abs(c.x) > w / 2 || Math.abs(c.y) > h / 2).toBe(true)
  })))
  it('two people face each other on the long sides', () => expect(chairs({ x: 0, y: 0, w: 120, h: 80 }, 2)).toEqual([{ x: 0, y: -47 }, { x: 0, y: 47 }]))
})
it('the clock and the world stay as they are when a plan is refused', () => { const w = blank(); expect(act(w, save(w, { version: 99 }), NOW).world).toBe(w) })
it('a new thing never lands on another one while there is room, and a full floor still takes it', () => {
  let f: Floor = { id: 'f', name: ['F', 'F'], w: 1000, h: 800, spots: [spot({ id: 'zone', kind: 'ZONE', x: 0, y: 0, w: 1000, h: 800 })] }
  for (let i = 0; i < 12; i++) f = { ...f, spots: [...f.spots, freePlace(f, spot({ id: `n${i}`, x: 400, y: 350, w: 180, h: 100 }))] }
  const [, ...list] = f.spots
  for (const a of list) for (const b of list) if (a !== b) expect(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h).toBe(true)
  const full = { ...f, spots: [spot({ id: 'all', x: 0, y: 0, w: 1000, h: 800 })] }
  expect(freePlace(full, spot({ id: 'n', x: 400, y: 350 }))).toMatchObject({ x: 400, y: 350 })
})
