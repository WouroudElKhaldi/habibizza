'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import { dirOf, formatMoney, pick, toLbp, translator, type Lang, type T, type Text } from '@hbz/shared'
import type { Action, ErrorCode, Guest, Result, Session, Table, World } from '@hbz/fixtures'
import { memory } from './store'

export type Seat = {
  world: World; table: Table; session: Session; me: Guest
  /** Sends a change. A refusal is shown as a message unless the caller handles that code itself. */
  send: (a: Action, handled?: ErrorCode[]) => Result
  say: (text: string, undo?: () => void) => void
}
export const SeatContext = createContext<Seat | null>(null)
export function useSeat() {
  const s = useContext(SeatContext)
  if (!s) throw new Error('No seat at the table')
  return s
}

export type Words = { lang: Lang; t: T; tx: (text: Text) => string; toggle: () => void }
export const WordsContext = createContext<Words | null>(null)
export function useWords() {
  const w = useContext(WordsContext)
  if (!w) throw new Error('No language')
  return w
}
export function useLanguage(): Words {
  const [lang, setLang] = useState<Lang>('en')
  useEffect(() => { if ((memory.get('lang') ?? navigator.language).startsWith('ar')) setLang('ar') }, [])
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = dirOf(lang) }, [lang])
  return { lang, t: translator(lang), tx: (x) => pick(lang, x), toggle: () => { const next = lang === 'ar' ? 'en' : 'ar'; memory.set('lang', next); setLang(next) } }
}

/** Main currency, and the same amount in the second one. */
export function useMoney() {
  const { world } = useSeat()
  const { lang } = useWords()
  const s = world.settings
  return {
    main: (minor: number) => formatMoney(minor, s.currency, lang),
    second: (minor: number) => (s.secondCurrency === 'LBP' && s.currency === 'USD' ? formatMoney(toLbp(minor, s.rate), 'LBP', lang) : ''),
  }
}
