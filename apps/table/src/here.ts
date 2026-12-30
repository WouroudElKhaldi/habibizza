import { counted, guests } from '@hbz/shared'

/** How many are at the table, never who: the code on the table can be photographed. */
export function hereText(n: number, t: (en: string, ar: string) => string): string {
  if (n < 1) return t('This table is open.', 'هذه الطاولة مفتوحة.')
  return t(n === 1 ? '1 guest is already here.' : `${n} guests are already here.`,
    `${counted(n, guests)} هنا بالفعل.`)
}
