'use client'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { Text } from '@/lib/api'
import { usePick, useT } from '@/lib/store'
import { Icon } from './icons'
import { cx } from '@/lib/format'

type Toast = { id: number; text: Text; tone: 'good' | 'bad'; undo?: () => void }
let current: Toast | null = null
let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined
const subs = new Set<() => void>()
const set = (t: Toast | null) => { current = t; subs.forEach((f) => f()) }
/** One at a time. Anything that can be undone stays 5 seconds. */
export function toast(t: Omit<Toast, 'id'>) {
  clearTimeout(timer)
  set({ ...t, id: ++seq })
  timer = setTimeout(() => set(null), 5000)
}

export function Toasts() {
  const t = useT(), say = usePick()
  const now = useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, () => current, () => null)
  const box = useRef<HTMLDivElement>(null)
  // A popover is drawn above open dialogs; showing it again puts it on top of a dialog opened later.
  useEffect(() => { const b = box.current; if (!b) return; if (b.matches(':popover-open')) b.hidePopover(); if (now) b.showPopover() }, [now])
  return (
    <div ref={box} popover="manual" className="toasts" role="status" aria-live="polite">
      {now && (
        <div key={now.id} className={cx('toast', now.tone === 'bad' && 'toast-bad')}>
          <Icon name={now.tone === 'bad' ? 'alert' : 'check'} />
          <span>{say(now.text)}</span>
          {now.undo && <button className="toast-undo" onClick={() => { now.undo?.(); set(null) }}><Icon name="undo" />{t('Undo', 'تراجع')}<i className="toast-time" /></button>}
        </div>
      )}
    </div>
  )
}
