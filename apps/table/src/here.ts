/** How many are at the table, never who: the code on the table can be photographed. */
export function hereText(n: number, t: (en: string, ar: string) => string): string {
  const last = n % 100
  if (n < 1) return t('This table is open.', 'هذه الطاولة مفتوحة.')
  return t(n === 1 ? '1 guest is already here.' : `${n} guests are already here.`,
    n === 1 ? 'ضيف واحد هنا بالفعل.' : n === 2 ? 'ضيفان هنا بالفعل.' : `${n} ${last >= 3 && last <= 10 ? 'ضيوف' : last >= 11 ? 'ضيفًا' : 'ضيف'} هنا بالفعل.`)
}
