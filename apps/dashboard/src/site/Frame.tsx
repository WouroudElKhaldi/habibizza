'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef, ViewTransition, type ReactNode } from 'react'
import { colorsOf } from '@hbz/tokens'
import { isOpen, type Text, type World } from '@/lib/api'
import { speak } from '@/lib/speak'
import { useLang, useNow, usePick, useT, useWorld } from '@/lib/store'
import { useTheme } from '@/lib/theme'
import { cssColors } from '@/lib/theme-page'
import { useRise } from '@/home/useRise'
import { LangButton, ThemeButton } from '@/shell/Switches'
import { lean, useScrollParts } from './motion'
import '@/home/home.css'
import './site.css'
import './motion.css'

const links: { href: string; name: Text }[] = [
  { href: '/', name: ['Home', 'الرئيسية'] },
  { href: '/about', name: ['About us', 'من نحن'] },
  { href: '/contact', name: ['Contact us', 'اتصل بنا'] },
]

/** Top, colours and footer of the public website: Home, About us, Contact us. `rise` names the parts that arrive while scrolling. */
export function Site({ hero, rise, children }: { hero: ReactNode; rise: string; children: ReactNode }) {
  const t = useT(), w = useWorld(), [lang] = useLang(), { theme } = useTheme(), page = useRef<HTMLDivElement>(null)
  useScrollParts(page)
  useRise(page, rise)
  return (
    // The next page opens from the middle like a pizza; the logo and the links stay where they are.
    <ViewTransition enter="page-open" exit="page-leave" default="none">
    {/* A tap that leaves for the phone app or a table takes the language along. */}
    <div className="home" ref={page} style={cssColors(colorsOf(w.look.live.tokens, theme))} onClickCapture={() => speak(lang)}>
      <a className="skip" href="#content">{t('Skip to the content', 'انتقل إلى المحتوى')}</a>
      <div className="home-hero" data-scroll="out" onPointerMove={lean}>
        <header className="home-top home-in">
          <ViewTransition name="site-logo" share="stay" default="none"><Link href="/" className="home-logo"><img src="/brand/logo-light.png" alt={t('Habibizza, home', 'حبيبيتزا، الرئيسية')} /></Link></ViewTransition>
          <ViewTransition name="site-links" share="stay" default="none"><Links label={t('Pages', 'الصفحات')} mark /></ViewTransition>
          <span className="home-switches"><LangButton /><ThemeButton /></span>
        </header>
        {hero}
      </div>
      {children}
      <footer className="home-foot"><div className="home-in">
        <img src="/brand/logo-light.png" alt="" />
        <Links label={t('Pages, again', 'الصفحات مرة أخرى')} />
        <p><span>{t('This is a demo. Orders and money are pretend.', 'هذه نسخة تجريبية. الطلبات والمال غير حقيقيين.')}</span> <Link href="/dashboard">{t('For staff', 'للموظفين')}</Link></p>
      </div></footer>
    </div>
    </ViewTransition>
  )
}
function Links({ label, mark }: { label: string; mark?: boolean }) {
  const say = usePick(), path = usePathname()
  return <nav aria-label={label}>{links.map((l) => <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined}>{mark && path === l.href && <ViewTransition name="site-here" share="stay" default="none"><i className="here" /></ViewTransition>}<span>{say(l.name)}</span></Link>)}</nav>
}

/** The big picture at the top. Between two pages the old one flies to the place of the new one and becomes it. */
export const Star = ({ children }: { children: ReactNode }) => <ViewTransition name="site-star" share="star" default="none"><span className="star">{children}</span></ViewTransition>

/** When the restaurant is open, in words. */
export function useHours() {
  const t = useT(), w = useWorld(), now = useNow(), s = w.settings, open = isOpen(w, now)
  const clock = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
  // The server knows every day of the week, the pretend restaurant one time for all of them.
  const { today, everyDay } = w.hours ?? { today: [[s.openHour * 60, s.closeHour * 60]], everyDay: true }
  const times = (to: string, and: string) => today.map(([a = 0, b = 0]) => `${clock(a)} ${to} ${clock(b)}`).join(` ${and} `), allDay = today.some(([a = 0, b = 0]) => b - a >= 1440)
  const hours = allDay && everyDay ? t('Open day and night', 'مفتوح ليلًا ونهارًا') : !today.length ? t('Closed today', 'مغلق اليوم') : allDay ? t('Open all day today', 'مفتوح طوال اليوم') : everyDay ? t(`Every day, ${times('to', 'and')}`, `كل يوم من ${times('إلى', 'ومن')}`) : t(`Today, ${times('to', 'and')}`, `اليوم من ${times('إلى', 'ومن')}`)
  return { open, now: open ? t('Open now', 'مفتوح الآن') : t('Closed right now', 'مغلق الآن'), hours }
}
/** A half must be a whole recipe of its own, so pizzas that already have two sides stay out. */
export const halfOf = (w: World, lebanese: boolean, fits: (p: World['products'][number]) => boolean) => w.products.find((p) => p.kind === 'PIZZA' && !w.hidden.includes(p.id) && (p.category === 'lebanese') === lebanese && !p.base.split && fits(p))
