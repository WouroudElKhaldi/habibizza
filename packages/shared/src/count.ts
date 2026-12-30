type Forms = readonly [one: string, two: string, few: string, many: string]
/** Arabic counts: one and two are words of their own, 3 to 10 take the plural, from 11 the singular again, and a round hundred the singular without its ending. */
export const counted = (n: number, [one, two, few, many]: Forms) => {
  const last = n % 100
  return n === 1 ? one : n === 2 ? two : `${n} ${last > 10 ? many : last > 2 ? few : many.replace(/ًا(?= |$)/, '')}`
}
export const persons: Forms = ['شخص واحد', 'شخصان', 'أشخاص', 'شخصًا'], guests: Forms = ['ضيف واحد', 'ضيفان', 'ضيوف', 'ضيفًا'], seats: Forms = ['مقعد واحد', 'مقعدان', 'مقاعد', 'مقعدًا'], results: Forms = ['نتيجة واحدة', 'نتيجتان', 'نتائج', 'نتيجة']
