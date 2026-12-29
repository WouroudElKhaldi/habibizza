'use client'
import { useEffect, useSyncExternalStore } from 'react'
import type { Theme, ThemeChoice } from '@hbz/tokens'
import { pageColor, THEME } from './theme-page'

const listeners = new Set<() => void>()
const device = () => matchMedia('(prefers-color-scheme: dark)')
const subscribe = (cb: () => void) => {
  const other = (e: StorageEvent) => { if (e.key === THEME || e.key === null) cb() }, d = device()
  listeners.add(cb); addEventListener('storage', other); d.addEventListener('change', cb)
  return () => { listeners.delete(cb); removeEventListener('storage', other); d.removeEventListener('change', cb) }
}
let kept: ThemeChoice | undefined // a private window cannot save: then the choice lasts until reload
const read = (): ThemeChoice => { try { const c = localStorage.getItem(THEME); return c === 'dark' || c === 'light' ? c : kept ?? 'system' } catch { return kept ?? 'system' } }
const deviceTheme = (): Theme => (device().matches ? 'dark' : 'light')

/** What the person chose, what is shown now, and how to change it. */
export function useTheme() {
  const choice = useSyncExternalStore(subscribe, read, () => 'system' as const)
  const own = useSyncExternalStore(subscribe, deviceTheme, () => 'light' as const)
  const theme: Theme = choice === 'system' ? own : choice
  const choose = (c: ThemeChoice) => { kept = c; try { localStorage.setItem(THEME, c) } catch { /* see kept */ } listeners.forEach((f) => f()) }
  // One button is enough: the other theme, and back to the device's own.
  return { choice, theme, choose, flip: () => { const next: Theme = theme === 'dark' ? 'light' : 'dark'; choose(next === own ? 'system' : next) } }
}
/** Keeps <html> on the shown theme after the first paint. */
export function useThemeOnPage() {
  const { theme } = useTheme()
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', pageColor[theme]))
  }, [theme])
}
