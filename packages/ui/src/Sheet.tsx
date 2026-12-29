import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { IconButton } from './controls'

/** Native dialog: focus stays inside, Escape and a tap outside close it. `locked` while money is moving. */
export function Sheet({ title, close, onClose, locked, full, foot, children }: { title: string; close: string; onClose: () => void; locked?: boolean; full?: boolean; foot?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  // Closed before React removes it, so the browser gives the focus back to the button that opened it.
  useLayoutEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} className={`ui-sheet${full ? ' ui-sheet-full' : ''}`} aria-label={title} onCancel={(e) => { e.preventDefault(); if (!locked) onClose() }} onClick={(e) => { if (e.target === e.currentTarget && !locked) onClose() }}>
      <div className="ui-sheet-box">
        <header><h2>{title}</h2>{!locked && <IconButton icon="close" label={close} onClick={onClose} />}</header>
        <div className="ui-sheet-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  )
}
