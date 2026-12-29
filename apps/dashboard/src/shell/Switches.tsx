'use client'
import { useLang, useT } from '@/lib/store'
import { useTheme } from '@/lib/theme'
import { IconButton, Segmented } from '@/ui'

export function LangButton() {
  const [lang, setLang] = useLang(), other = lang === 'ar' ? 'en' : 'ar'
  return <button type="button" className="lang-btn" lang={other} onClick={() => setLang(other)}>{other === 'en' ? 'English' : 'العربية'}</button>
}
export function ThemeButton() {
  const t = useT(), { theme, flip } = useTheme()
  return <IconButton className="theme-btn" icon={theme === 'dark' ? 'sun' : 'moon'} label={theme === 'dark' ? t('Light colours', 'ألوان فاتحة') : t('Dark colours', 'ألوان داكنة')} onClick={flip} />
}
export function ThemeChoiceRow() {
  const t = useT(), { choice, choose } = useTheme()
  return <Segmented label={t('Colours', 'الألوان')} value={choice} onChange={choose} options={[{ value: 'system', label: t('Auto', 'تلقائي') }, { value: 'light', label: t('Light', 'فاتح') }, { value: 'dark', label: t('Dark', 'داكن') }]} />
}
