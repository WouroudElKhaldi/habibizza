import { expect, it } from 'vitest'
import { counted, persons, results } from '@hbz/shared'

it('Arabic changes the word with the number', () => {
  expect([1, 2, 3, 10, 11, 99, 100, 101, 103, 111].map((n) => counted(n, persons))).toEqual(['شخص واحد', 'شخصان', '3 أشخاص', '10 أشخاص', '11 شخصًا', '99 شخصًا', '100 شخص', '101 شخص', '103 أشخاص', '111 شخصًا'])
  expect([0, 1, 2, 5, 11, 100].map((n) => counted(n, results))).toEqual(['0 نتيجة', 'نتيجة واحدة', 'نتيجتان', '5 نتائج', '11 نتيجة', '100 نتيجة'])
  expect(counted(100, ['نوع واحد', 'نوعان', 'أنواع البيتزا', 'نوعًا من البيتزا'])).toBe('100 نوع من البيتزا')
})
