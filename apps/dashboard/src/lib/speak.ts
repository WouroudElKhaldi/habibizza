/** The phone app and the table page keep their own language. This hands them the one of the page you come from. */
export function speak(lang: string) {
  try {
    sessionStorage.setItem('hbz-lang', lang)
    const key = Object.keys(localStorage).find((k) => k.startsWith('habibizza-me-')) ?? 'habibizza-me-4'
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? '{}'), lang }))
  } catch { /* private window: they keep their own language */ }
}
