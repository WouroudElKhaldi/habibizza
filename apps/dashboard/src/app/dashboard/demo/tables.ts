import type { World } from '@/lib/api'

/** The chosen table, or the first free one: at a table with guests you would first need their code. */
export function demoTable(w: World, id?: string) {
  const table = w.tables.find((x) => x.id === id) ?? w.tables.find((x) => !x.sessionId) ?? w.tables[0]
  if (!table) throw new Error('The demo has no tables')
  return table
}
