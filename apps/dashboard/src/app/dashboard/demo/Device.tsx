'use client'
import { useEffect, useRef, useState } from 'react'

/** A whole phone screen at its real size, made smaller to fit: nothing is cut off. Below `least` the page scrolls instead of the text getting too small. */
// lint-ok: the pixels of a real phone, which the frame shows smaller
const screen = { width: 375, height: 812 }, least = 0.72
/** A real phone shows no scrollbars. They would take room away from the page. */
function noScrollbars(frame: HTMLIFrameElement) {
  const page = frame.contentDocument
  if (page) page.head.append(Object.assign(page.createElement('style'), { textContent: '* { scrollbar-width: none !important }' }))
}
export function Device({ name, title, src }: { name: string; title: string; src: string }) {
  const box = useRef<HTMLDivElement>(null), [scale, setScale] = useState(least)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setScale(Math.min(1, Math.max(least, el.clientHeight / screen.height)))
    const seen = new ResizeObserver(fit)
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  return (
    <div ref={box} className="device-room">
      <div className="device" style={{ width: screen.width * scale, height: screen.height * scale }}>
        <iframe onLoad={(e) => noScrollbars(e.currentTarget)} name={name} title={title} src={src} style={{ ...screen, scale: String(scale) }} />
      </div>
    </div>
  )
}
