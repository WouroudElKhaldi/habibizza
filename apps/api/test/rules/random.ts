/** The same "random" numbers on every run, so that a failure can be looked at again. */
export function dice(seed: number) {
  let s = seed >>> 0
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
  const int = (from: number, to: number) => from + Math.floor(next() * (to - from + 1))
  const one = <T>(list: readonly T[]): T => { if (!list.length) throw new Error('Nothing to choose from'); return list[int(0, list.length - 1)] as T /* the list is not empty */ }
  const some = <T>(list: readonly T[], chance = 0.5) => list.filter(() => next() < chance)
  const mixed = <T>(list: readonly T[]) => list.map((x) => ({ x, at: next() })).sort((a, b) => a.at - b.at).map(({ x }) => x)
  return { int, one, some, mixed, yes: (chance = 0.5) => next() < chance }
}
