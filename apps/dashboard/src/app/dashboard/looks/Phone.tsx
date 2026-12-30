'use client'
import type { CSSProperties } from 'react'
import { colorsOf, type Theme } from '@hbz/tokens'
import { categories, halalFor, priceOf, visibleProducts, type HomeSection, type Look, type Product } from '@/lib/api'
import { usePick, useT, useWorld } from '@/lib/store'
import { cssColors } from '@/lib/theme-page'
import { plainPick } from '@/orders/PickSheet'
import { HalalMark, Icon, Money, Pizza } from '@/ui'

export type Tab = 'home' | 'menu'

/** A small still of the phone app in the draft colours: the same parts in the same order as the app's own first two pages. */
export function Phone({ look, theme, tab }: { look: Look; theme: Theme; tab: Tab }) {
  const t = useT(), say = usePick(), w = useWorld(), round = look.corners === 'round'
  const products = [...visibleProducts(w)].sort((a, b) => b.ratings - a.ratings), pizzas = products.filter((p) => p.kind === 'PIZZA'), star = pizzas.find((p) => p.slug === 'shish-taouk-toum') ?? pizzas[0]
  const best = pizzas.filter((p) => p !== star).slice(0, 6), lebanese = pizzas.filter((p) => p.category === 'lebanese' && p !== star)
  const style = { ...cssColors(colorsOf(look.tokens, theme)), '--phone-r': round ? 'var(--r-card)' : 'var(--r-md)', '--phone-b': round ? 'var(--r-full)' : 'var(--r-sm)' } as CSSProperties
  const tile = (p: Product) => <span key={p.id} className="ph-tile"><Pizza product={p} /><b>{say(p.name)}</b><HalalMark halal={halalFor(p)} /><Money minor={priceOf(w, plainPick(p))} /></span>
  const row = (title: string, list: Product[]) => list.length > 0 && <><b className="ph-title">{title}</b><div className="ph-row">{list.map(tile)}</div></>
  const section = (s: HomeSection) => {
    const title = say(s.title)
    switch (s.type) {
      case 'hero': return star && <div className="ph-hero"><small>{title}</small><b>{say(star.name)}</b><HalalMark halal={halalFor(star)} /><span className="ph-btn">{t('Add', 'أضف')} <Money minor={priceOf(w, plainPick(star))} /></span><span className="ph-hero-art"><Pizza product={star} /></span></div>
      case 'reorder': return best[0] && <div className="ph-usual"><Pizza product={best[0]} /><span><small>{title}</small><b>{say(best[0].name)}</b></span><i><Icon name="plus" size="sm" /></i></div>
      case 'categories': return <><b className="ph-title">{title}</b><div className="ph-row">{categories.map((k) => { const p = products.find((x) => x.category === k.slug); return p && <span key={k.slug} className="ph-cat"><Pizza product={p} /><small>{say(k.name)}</small></span> })}</div></>
      case 'best': return row(title, best)
      case 'collection': return row(title, lebanese)
      case 'banner': return <div className="ph-banner"><b>{title}</b><Icon name="tag" /></div>
      case 'builder': return <div className="ph-build"><b>{title}</b><Icon name="next" /></div>
    }
  }
  return (
    <figure className="phone-one">
      <div className="phone" style={style} tabIndex={0} role="group" aria-label={theme === 'dark' ? t('Preview of the phone app, dark', 'معاينة تطبيق الهاتف، داكن') : t('Preview of the phone app, light', 'معاينة تطبيق الهاتف، فاتح')}><div inert>
        {tab === 'home' ? <>
          <img src={theme === 'dark' ? '/brand/logo-light.png' : '/brand/logo.png'} alt="" />
          <div><b className="ph-hello">{t('Good evening', 'مساء الخير')}</b><small className="ph-where"><Icon name="scooter" size="sm" />{t(`${w.settings.prepMin + 5}–${w.settings.prepMin + 10} min`, `${w.settings.prepMin + 5}–${w.settings.prepMin + 10} دقيقة`)}</small></div>
          <span className="ph-search"><Icon name="search" size="sm" />{t('Search a pizza or a topping', 'ابحث عن بيتزا أو مكوّن')}</span>
          {look.sections.filter((s) => s.on).map((s) => <div key={s.id ?? s.type}>{section(s)}</div>)}
        </> : <>
          <b className="ph-hello">{t('Menu', 'القائمة')}</b><small className="muted">{t('What are you in the mood for?', 'ماذا تشتهي اليوم؟')}</small>
          {categories.map((k) => { const of = products.filter((p) => p.category === k.slug); return of[0] && <div key={k.slug} className="ph-kind"><span><b>{say(k.name)}</b><small>{t('from', 'من')} <Money minor={Math.min(...of.map((p) => priceOf(w, plainPick(p))))} /></small></span><Pizza product={of[0]} /></div> })}
        </>}
      </div></div>
      <figcaption>{theme === 'dark' ? t('Dark', 'داكن') : t('Light', 'فاتح')}</figcaption>
    </figure>
  )
}
