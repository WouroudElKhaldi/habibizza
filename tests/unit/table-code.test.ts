import { describe, expect, it } from 'vitest'
import { viewOf } from '@hbz/fixtures'
import { seatOf, tableOf } from '../../apps/mobile/src/room/code'
import { evening, must } from './help'

const w = evening(), of = (text: string, here = 'beirut') => { const at = tableOf(w, text, here); return at && `${at.branch} ${at.table.token}` }

describe('the code on a table', () => {
  it('the address on the sign opens that table, whatever branch is on the screen', () => {
    expect(of('https://habibizza.example/t/tripoli-2')).toBe('tripoli tripoli-2')
    expect(of('http://localhost:3000/t/habibi-4/?a=1#x', 'jbeil')).toBe('beirut habibi-4')
  })
  it('the code alone works, with spaces around it', () => { expect(of('  jbeil-1 ')).toBe('jbeil jbeil-1') })
  it('a typed number is a table of the branch on the screen', () => {
    for (const b of ['beirut', 'tripoli', 'jbeil']) { const x = must(viewOf(w, b).tables[0]); expect(of(` ${x.number} `, b)).toBe(`${b} ${x.token}`) }
  })
  it('anything else is not ours', () => {
    for (const x of ['', '   ', '999', 'https://example.com/', 'https://habibizza.example/t/', 'https://habibizza.example/t/nobody-1', 'https://habibizza.example/t/4', '/t/%E0%A4%A', 'WIFI:S:cafe;;']) expect(of(x), x).toBeUndefined()
  })
})

describe('the way back to the table', () => {
  const branch = must(w.branches.find((b) => Object.values(viewOf(w, b.id).sessions).some((x) => x.status === 'OPEN' && x.guests.length))).id
  const party = must(Object.values(viewOf(w, branch).sessions).find((x) => x.status === 'OPEN' && x.guests.length)), me = must(party.guests[0]).id
  it('is there for a guest of an open party only', () => {
    expect(seatOf(w, party.id, me)?.table.id).toBe(party.tableId); expect(seatOf(w, party.id, me)?.branch).toBe(branch)
    expect(seatOf(w, party.id, 'stranger')).toBeUndefined(); expect(seatOf(w, '', '')).toBeUndefined()
  })
  it('goes away when the party has left', () => {
    const x = structuredClone(w); must(viewOf(x, branch).sessions[party.id]).status = 'CLOSED'
    expect(seatOf(x, party.id, me)).toBeUndefined()
  })
})
