'use client'
import { useEffect, useRef, useState } from 'react'
import type { ThemeChoice } from '@hbz/tokens'
import type { World } from '@hbz/fixtures'
import { useWords } from './context'
import { memory } from './store'
import { useTheme } from './theme'

const pictures: Record<ThemeChoice, string> = {
  system: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 4v16M12 8h3.5M12 12h4M12 16h3.5',
  light: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
  dark: 'M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z',
}
const next: Record<ThemeChoice, ThemeChoice> = { system: 'light', light: 'dark', dark: 'system' }

/** Three quick taps on the logo open the demo panel. */
export function Header({ look, onDemo }: { look?: World['look']['live']['tokens']; onDemo?: () => void }) {
  const { lang, t, toggle } = useWords()
  const { choice, choose } = useTheme(look)
  // Someone who came from the phone app finds the way back.
  const [app, setApp] = useState(false)
  useEffect(() => setApp(memory.get('from') === 'app'), [])
  const [big, setBig] = useState(false)
  useEffect(() => setBig('big' in document.documentElement.dataset), [])
  const resize = () => { const { dataset } = document.documentElement; if (big) { delete dataset.big; memory.drop('big') } else { dataset.big = '1'; memory.set('big', '1') } setBig(!big) }
  const taps = useRef<number[]>([])
  const tap = () => {
    const now = Date.now()
    taps.current = [...taps.current.filter((x) => now - x < 900), now]
    if (taps.current.length >= 3) { taps.current = []; onDemo?.() }
  }
  const names: Record<ThemeChoice, string> = { system: t('like this device', 'مثل هذا الجهاز'), light: t('light', 'فاتح'), dark: t('dark', 'داكن') }
  return (<>
    {app && <a className="back-app" href="/app"><svg className="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{t('Back to the app', 'العودة إلى التطبيق')}</a>}
    <header className="top">
      <button type="button" className="logo" onClick={tap} aria-label="Habibizza"><img src="/brand/logo.png" alt="" /></button>
      {onDemo && <button type="button" className="demo-mark" onClick={onDemo}>{t('Demo', 'تجريبي')}</button>}
      <button type="button" className="switch" aria-pressed={big} onClick={resize} aria-label={t('Large text', 'نص كبير')}>{t('A+', 'أ+')}</button>
      <button type="button" className="switch" onClick={() => choose(next[choice])} aria-label={t(`Colours: ${names[choice]}. Change to ${names[next[choice]]}`, `الألوان: ${names[choice]}. التغيير إلى ${names[next[choice]]}`)}><svg className="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={pictures[choice]} /></svg></button>
      <button type="button" className="switch" onClick={toggle} lang={lang === 'ar' ? 'en' : 'ar'} aria-label={t('العربية', 'English')}>{t('ع', 'EN')}</button>
    </header>
  </>)
}
