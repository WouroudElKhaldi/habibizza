import { randomBytes } from 'node:crypto'

/** The only source of time, so that tests can move it. */
export type Clock = () => Date
export const systemClock: Clock = () => new Date()

let last = 0, count = 0
/** UUID version 7: sortable by time, also for ids made within the same millisecond by this process. */
export function newId(clock: Clock = systemClock) {
  const now = clock().getTime()
  if (now > last) { last = now; count = randomBytes(2).readUInt16BE() & 0x7ff }
  // The 12 bits after the time count up. When they are full, or the clock went back, the id borrows the next millisecond.
  else if (++count > 0xfff) { last++; count = 0 }
  const b = randomBytes(16)
  b.writeUIntBE(last, 0, 6)
  b.writeUInt16BE(0x7000 | count, 6)
  b.writeUInt8((b.readUInt8(8) & 0x3f) | 0x80, 8)
  return b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}
/** When a version 7 id was made. */
export const timeOf = (id: string) => new Date(parseInt(id.replaceAll('-', '').slice(0, 12), 16))
