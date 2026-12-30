'use client'
import { useMemo, useState } from 'react'
import { categories, halalFor, isOpen, sceneOf, type Pick, type Product } from '@hbz/fixtures'
import { Button, Dish, Empty, HalalMark, Icon, IconButton, Notice, Pill, PizzaArt } from '@hbz/ui'
import { counted } from '@hbz/shared'
import { useMoney, useSeat, useWords } from './context'
import { menuOf, plainPick, unavailable } from './data'
import { onlyWanted } from './filter'
import { memory } from './store'
import { opensAt } from './words'

type Filter = 'halal' | 'veggie' | 'spicy' | 'cheap'
/** As in the phone app. */
const CHEAP = 1200
export function Menu({ onOpen, onQuickAdd }: { onOpen: (p: Product) => void; onQuickAdd: (p: Product, pick: Pick) => void }) {
  const { world } = useSeat()
  const { t, tx } = useWords(), { main } = useMoney()
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState<Filter[]>([])
  const [category, setCategory] = useState(() => memory.get('category') ?? '')
  const flip = (f: Filter) => setOnly((l) => (l.includes(f) ? l.filter((x) => x !== f) : [...l, f]))
  const all = menuOf(world)
  const wanted = useMemo(() => onlyWanted(all, { query, halal: only.includes('halal'), veggie: only.includes('veggie'), spicy: only.includes('spicy'), ...(only.includes('cheap') ? { under: CHEAP } : {}) }), [all, query, only])
  const groups = categories.map((c) => ({ ...c, list: wanted.filter((p) => p.category === c.slug) }))
  const here = groups.find((c) => c.slug === category)
  const searching = query.trim() !== ''
  const shown = searching ? wanted : here?.list
  const visit = (slug: string) => { memory.set('category', slug); setCategory(slug); scrollTo(0, 0) }
  const clear = () => { setQuery(''); setOnly([]) }
  const closed = !isOpen(world)

  return (
    <section aria-label={t('Menu', 'القائمة')}>
      <div className="search">
        <Icon name="search" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('Search the menu', 'ابحث في القائمة')} placeholder={t('What are you craving?', 'ماذا تشتهي؟')} />
        {query && <IconButton icon="close" label={t('Clear search', 'مسح البحث')} onClick={() => setQuery('')} />}
      </div>
      <div className="pills" role="group" aria-label={t('Filters', 'تصفية')}>
        <Pill on={only.includes('halal')} onClick={() => flip('halal')}><Icon name="check" size="sm" />{t('Halal only', 'حلال فقط')}</Pill>
        <Pill on={only.includes('veggie')} onClick={() => flip('veggie')}><Icon name="leaf" size="sm" />{t('Veggie', 'نباتي')}</Pill>
        <Pill on={only.includes('spicy')} onClick={() => flip('spicy')}><Icon name="flame" size="sm" />{t('Spicy', 'حار')}</Pill>
        <Pill on={only.includes('cheap')} onClick={() => flip('cheap')}><Icon name="cash" size="sm" />{t('Up to', 'حتى')} <span className="ui-num">{main(CHEAP).replace(/[.٫]00/, '')}</span></Pill>
      </div>
      {closed && <Notice icon="clock" tone="warning">{t('The kitchen is closed now. You can look, but not send.', 'المطبخ مغلق الآن. يمكنك التصفح دون إرسال الطلب.')}{opensAt(world, t)}</Notice>}
      {here && !searching && <div className="section-head"><IconButton icon="back" label={t('All categories', 'كل الأقسام')} onClick={() => visit('')} /><h1>{tx(here.name)}</h1></div>}
      {!shown && all.length > 0 && <h1 className="section-title">{t('What are you in the mood for?', 'ماذا تشتهي اليوم؟')}</h1>}
      {searching && <h1 className="section-title">{t('Search results', 'نتائج البحث')}</h1>}
      {all.length === 0 ? <Empty title={t('The menu is empty at the moment', 'القائمة فارغة في الوقت الحالي')} text={t('Ask the waiter what the kitchen has today.', 'اسأل النادل عمّا يتوفر في المطبخ اليوم.')} />
        : (shown ?? wanted).length === 0
        ? <Empty title={t('Nothing matches', 'لا توجد نتائج')} text={t('Try another word or fewer filters.', 'جرّب كلمة أخرى أو قلّل عوامل التصفية.')} action={<Button look="dark" onClick={clear}>{t('Clear filters', 'مسح التصفية')}</Button>} />
        : shown ? <ul className="products">{shown.map((p) => <Card key={p.id} p={p} onOpen={onOpen} onQuickAdd={onQuickAdd} />)}</ul>
        : <ul className="categories" aria-label={t('Categories', 'الأقسام')}>{groups.filter((c) => c.list.length > 0).map((c) => <Category key={c.slug} name={tx(c.name)} list={c.list} onOpen={() => visit(c.slug)} />)}</ul>}
    </section>
  )
}

function Category({ name, list, onOpen }: { name: string; list: Product[]; onOpen: () => void }) {
  const { world } = useSeat()
  const { t } = useWords()
  const { main } = useMoney()
  const n = list.length, star = list.find((p) => !unavailable(world, p)) ?? list[0]
  const from = Math.min(...list.flatMap((p) => p.variants.map((v) => v.priceMinor)))
  if (!star) return null
  return (
    <li>
      <button type="button" onClick={onOpen}>
        <span className="product-art">{star.base.crust ? <PizzaArt scene={sceneOf(star)} /> : <Dish product={star} />}</span>
        <b>{name}</b>
        <small>{t(n === 1 ? '1 dish' : `${n} dishes`, counted(n, ['طبق واحد', 'طبقان', 'أطباق', 'طبقًا']))}</small>
        <span className="from"><small>{t('from', 'من')} </small><span className="ui-num">{main(from)}</span></span>
      </button>
    </li>
  )
}

function Card({ p, onOpen, onQuickAdd }: { p: Product; onOpen: (p: Product) => void; onQuickAdd: (p: Product, pick: Pick) => void }) {
  const { world } = useSeat()
  const { lang, t, tx } = useWords()
  const { main } = useMoney()
  const gone = unavailable(world, p)
  const pizza = !!p.base.crust
  const from = Math.min(...p.variants.map((v) => v.priceMinor))
  return (
    <li className={`product${gone ? ' gone' : ''}`}>
      <button type="button" className="product-open" disabled={gone} onClick={() => onOpen(p)}>
        <span className="product-art">{pizza ? <PizzaArt scene={sceneOf(p)} /> : <Dish product={p} />}</span>
        <span className="product-text">
          {p.badge && !gone && <em>{tx(p.badge)}</em>}
          <b>{tx(p.name)}</b>
          <span className="blurb">{tx(p.description)}</span>
          <span className="marks"><HalalMark halal={halalFor(p)} lang={lang} />{p.spice > 0 && <span className="spice"><Icon name="flame" size="sm" />{t('Spicy', 'حار')}</span>}</span>
          <span className="cost">{gone ? t('Sold out', 'نفد') : <>{p.variants.length > 1 && <small>{t('from', 'من')} </small>}<span className="ui-num">{main(from)}</span></>}</span>
        </span>
      </button>
      {!gone && <span className="product-add"><IconButton icon="plus" look="filled" label={t(`Add ${p.name[0]}`, `أضف ${p.name[1]}`)} onClick={() => (p.groups.length ? onOpen(p) : onQuickAdd(p, plainPick(p)))} /></span>}
    </li>
  )
}
