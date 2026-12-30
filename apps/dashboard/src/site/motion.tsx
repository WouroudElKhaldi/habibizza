'use client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { Text } from '@/lib/api'
import { useT, usePick } from '@/lib/store'
import { cx, Money } from '@/ui'

/** Values that the styles read. */
export const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * How far each part has been scrolled, as `--p` from 0 to 1 on every `data-scroll` element:
 * `out` while it leaves at the top, `through` from the lower edge to the upper one, `stage` while its inside stands still.
 * A wheel scrolls in steps, so the values glide after it for a moment instead of jumping with it.
 * Everything is moved by the reader's own scrolling, so nothing runs by itself. For people who asked for less motion
 * nothing is set, and the styles show the finished picture.
 */
export function useScrollParts(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = root.current
    if (!el || calm()) return
    el.dataset.motion = 'on'
    let frame = 0, last = 0
    const now = new WeakMap<HTMLElement, number>()
    const draw = (time: number) => {
      frame = 0
      const tall = innerHeight, parts = [...el.querySelectorAll<HTMLElement>('[data-scroll]')], glide = last ? 1 - Math.exp(-Math.min(50, time - last) / 55 /* milliseconds: soft, but never behind the hand */) : 1
      let moving = false
      // First read everything, then write: the browser measures the page only once.
      const seen = parts.map((x) => { const r = x.getBoundingClientRect(), how = x.dataset.scroll; return Math.max(0, Math.min(1, how === 'stage' ? (tall * 0.6 - r.top) / Math.max(1, r.height - tall * 0.4) /* starts a little before it stands still */ : how === 'out' ? -r.top / r.height : (tall - r.top) / (tall + r.height))) })
      parts.forEach((x, i) => {
        const to = seen[i] ?? 0, from = now.get(x) ?? to, next = Math.abs(to - from) < 0.0005 ? to : from + (to - from) * glide
        if (next !== to) moving = true
        if (now.get(x) !== next) { now.set(x, next); x.style.setProperty('--p', next.toFixed(4)) }
      })
      last = moving ? time : 0
      if (moving) ask()
    }
    const ask = () => { if (!frame) { last ||= performance.now() - 16; frame = requestAnimationFrame(draw) } }
    draw(0)
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask)
    const grown = new ResizeObserver(ask)
    grown.observe(el)
    return () => { removeEventListener('scroll', ask); removeEventListener('resize', ask); grown.disconnect(); cancelAnimationFrame(frame); delete el.dataset.motion }
  }, [root])
}
/** Things in the hero lean a little towards the mouse. */
export const lean = (e: React.PointerEvent<HTMLElement>) => {
  if (e.pointerType !== 'mouse') return
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', (((e.clientX - r.x) / r.width) * 2 - 1).toFixed(3)); e.currentTarget.style.setProperty('--my', (((e.clientY - r.y) / r.height) * 2 - 1).toFixed(3))
}

/** A headline that rises word by word. Never letter by letter: Arabic letters are joined. */
export function Words({ text, from = 0 }: { text: string; from?: number }) {
  return <>{text.split(' ').map((w, i) => <span key={i}>{i > 0 && ' '}<span className="word"><span style={vars({ '--n': i + from })}>{w}</span></span></span>)}</>
}

/** Where a topping hangs, in percent of the picture it belongs to. `z` is how near it is: near ones move more. */
type Bit = { art: string; x: number; y: number; z: number; big?: number }
export function Toppings({ bits }: { bits: Bit[] }) {
  return <span className="bits" aria-hidden="true">{bits.map((b, i) => <i key={i} style={vars({ '--x': `${b.x}%`, '--y': `${b.y}%`, '--z': b.z, '--big': b.big ?? 1, '--n': i })}><img src={`/pizza/piece/${b.art}.webp`} alt="" draggable={false} /></i>)}</span>
}

const greetings: Text[] = [['Ahlan, habibi!', 'أهلًا حبيبي!'], ['Ciao!', 'تشاو!'], ['Half and half?', 'نصف ونصف؟'], ['Shall we eat?', 'نأكل؟']]
/** The man from the logo. He hops in, his tassel swings, and he answers when somebody taps him. */
export function Man({ className }: { className?: string }) {
  const t = useT(), say = usePick(), [hi, setHi] = useState(0), word = greetings[(hi - 1) % greetings.length]
  return (
    <button type="button" className={cx('man', className)} onClick={() => setHi(hi + 1)} aria-label={t('Say hello to the pizza man', 'سلّم على صاحب الطربوش')}>
      <span key={hi} className={cx('man-hop', hi > 0 && 'is-hello')}><img className="man-tassel" src="/brand/man-tassel.png" alt="" draggable={false} /><img src="/brand/man-body.png" alt="" draggable={false} /></span>
      {hi > 0 && <span key={`h${hi}`} className="man-hearts" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <svg key={i} viewBox="0 0 24 24" style={vars({ '--n': i })}><path d="M12 21C5 15 2 11.500 2 7.500A5 5 0 0 1 12 6a5 5 0 0 1 10 1.500C22 11.500 19 15 12 21Z" /></svg>)}</span>}
      <span role="status" className="man-says">{word && <b key={hi}>{say(word)}</b>}</span>
    </button>
  )
}

/** True from the moment it is on screen. Whoever wants less motion gets it at once. */
export function useSeen(ref: RefObject<HTMLElement | null>, much = 0.5) {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const look = new IntersectionObserver((all) => { if (all.some((x) => x.isIntersecting)) { setSeen(true); look.disconnect() } }, { threshold: calm() ? 0 : much })
    look.observe(el)
    return () => look.disconnect()
  }, [ref, much])
  return seen
}

/** Counts to the price once it is on screen, and on to the next one when it changes. Screen readers only get the price. */
export function PriceUp({ minor }: { minor: number }) {
  const ref = useRef<HTMLSpanElement>(null), seen = useSeen(ref, 1), last = useRef(0), [shown, setShown] = useState(minor)
  useEffect(() => {
    if (!seen) return
    if (calm()) { setShown(minor); return }
    let frame = 0
    const from = last.current, start = performance.now(), long = 500 /* milliseconds */
    const step = (now: number) => { const k = Math.min(1, Math.max(0, (now - start) / long)); last.current = k < 1 ? Math.round((from + (minor - from) * (1 - (1 - k) ** 3)) / 25) * 25 : minor; setShown(last.current); if (k < 1) frame = requestAnimationFrame(step) }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [seen, minor])
  return <span ref={ref} className="price-up"><span aria-hidden="true"><Money minor={seen ? shown : minor} /></span><span className="only-read"><Money minor={minor} /></span></span>
}

/** A phone number that rolls in, one figure after the other. */
export function Digits({ text }: { text: string }) {
  return <bdi dir="ltr" className="num"><span className="only-read">{text}</span><span className="digits" aria-hidden="true">{[...text].map((c, i) => <span key={i} className="word"><span style={vars({ '--n': i })}>{c === ' ' ? '\u00a0' : c}</span></span>)}</span></bdi>
}

const tastes: Text[] = [['Zaatar', 'زعتر'], ['Basil', 'ريحان'], ['Sujuk', 'سجق'], ['Mozzarella', 'موزاريلا'], ['Toum', 'توم'], ['Olives', 'زيتون'], ['Sumac', 'سماق'], ['Tomato', 'طماطم'], ['Halloumi', 'حلوم'], ['Parmesan', 'بارميزان']]
/** Two bands of flavours that slide against each other while you scroll past. */
export function Ribbon() {
  const say = usePick(), row = (list: Text[]) => [...list, ...list].map((x, i) => <span key={i}>{say(x)}</span>)
  return <div className="ribbon" data-scroll="through" aria-hidden="true"><p>{row(tastes)}</p><p>{row([...tastes].reverse())}</p></div>
}
