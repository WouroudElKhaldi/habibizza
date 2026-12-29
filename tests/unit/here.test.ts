import { describe, expect, it } from 'vitest'
import { hereText } from '../../apps/table/src/here'

const en = (n: number) => hereText(n, (a) => a), ar = (n: number) => hereText(n, (_, b) => b)
describe('how many are at the table', () => {
  it('English', () => expect([0, 1, 2, 12].map(en)).toEqual(['This table is open.', '1 guest is already here.', '2 guests are already here.', '12 guests are already here.']))
  it('Arabic has its own word for one, two, a few and many', () => expect([1, 2, 3, 10, 11, 100].map(ar)).toEqual(['ضيف واحد هنا بالفعل.', 'ضيفان هنا بالفعل.', '3 ضيوف هنا بالفعل.', '10 ضيوف هنا بالفعل.', '11 ضيفًا هنا بالفعل.', '100 ضيف هنا بالفعل.']))
})
