'use client'
import { useEffect, useState } from 'react'
import { colorsOf, type ThemeChoice } from '@hbz/tokens'
import type { World } from '@hbz/fixtures'
import { HERE, KEY } from './theme-page'

const read = (): ThemeChoice => { const c = sessionStorage.getItem(HERE) ?? localStorage.getItem(KEY); return c === 'dark' || c === 'light' ? c : 'system' }
const kebab = (k: string) => '--' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

/** Follows the device, this person's choice in any window, and the look the owner published. */
export function useTheme(look?: World['look']['live']['tokens']) {
  const [choice, setChoice] = useState<ThemeChoice>('system')
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const device = matchMedia('(prefers-color-scheme:dark)')
    const follow = () => { setChoice(read()); setDark(device.matches) }
    const other = (e: StorageEvent) => { if (e.key === KEY) follow() }
    follow()
    device.addEventListener('change', follow)
    addEventListener('storage', other)
    return () => { device.removeEventListener('change', follow); removeEventListener('storage', other) }
  }, [])
  const theme = choice === 'system' ? (dark ? 'dark' : 'light') : choice
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  useEffect(() => {
    if (!ready) return
    const html = document.documentElement, colours = colorsOf(look ?? {}, theme)
    html.dataset.theme = theme
    for (const [k, v] of Object.entries(colours)) html.style.setProperty(kebab(k), v)
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', colours.bg))
  }, [ready, theme, look])
  return { choice, choose: (c: ThemeChoice) => { sessionStorage.removeItem(HERE); localStorage.setItem(KEY, c); setChoice(c) } }
}
