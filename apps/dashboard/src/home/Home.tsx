'use client'
import { useState, type ReactNode } from 'react'
import { IngredientArt } from '@hbz/ui'
import { counted, branchName, halalFor, lineAvailable, openBranches, priceOf, sceneOf, visibleProducts, type Product, type World } from '@/lib/api'
import { plainPick } from '@/orders/PickSheet'
import { useLang, usePick, useT, useWorld } from '@/lib/store'
import { Empty, HalalMark, Icon, Money, Pizza, cx } from '@/ui'
import { Site, Star, useHours } from '@/site/Frame'
import { Ribbon, Toppings, Words } from '@/site/motion'
import { Where } from '@/site/Where'
import Link from 'next/link'
import { HeroPizza } from './HeroPizza'
import { Near } from './Near'
import { dish, sliceRound, Slices } from '@/site/Slices'

/** Where a pizza is changed; `dish` shows it with its closest relatives. */
const build = (p: Product) => `/app/build/${encodeURIComponent(p.slug)}`
const inStock = (w: World, p: Product) => !lineAvailable(w, plainPick(p)).length
const isHalal = (p: Product) => halalFor(p).status === 'HALAL'

/** What the front page shows. All of it follows the menu, stock, looks and offers that the staff change. */
function pickDishes(w: World) {
  const pizzas = visibleProducts(w).filter((p) => p.kind === 'PIZZA')
  const isNew = pizzas.find((p) => p.badge?.[0] === 'New')
  // Most ordered first; the kitchen's own "Best seller" mark goes before the count.
  const best = [...pizzas].sort((a, b) => Number(b.badge?.[0] === 'Best seller') - Number(a.badge?.[0] === 'Best seller') || b.ratings - a.ratings).slice(0, 4)
  return { pizzas, isNew, best, lebanese: pizzas.filter((p) => p.category === 'lebanese' && !best.includes(p) && p !== isNew), notHalal: visibleProducts(w).filter((p) => !isHalal(p)) }
}

/** Around the pizza at the top: Italy on one side, Lebanon on the other. */
const rain = [{ art: 'fresh-basil-0', x: 1, y: 24, z: 3, big: 1.3 }, { art: 'cherry-tomato-1', x: -5, y: 58, z: 2 }, { art: 'black-olives-2', x: 10, y: 88, z: 1, big: 0.8 }, { art: 'mushrooms-0', x: 26, y: 5, z: 1, big: 0.8 }, { art: 'pickles-1', x: 97, y: 30, z: 3, big: 1.1 }, { art: 'mint-0', x: 102, y: 62, z: 2, big: 1.3 }, { art: 'sujuk-2', x: 88, y: 91, z: 1 }, { art: 'jalapeno-1', x: 74, y: 4, z: 2, big: 0.8 }]

export function Home() {
  const t = useT(), say = usePick(), w = useWorld(), [lang] = useLang(), { open, now: openNow, hours } = useHours()
  const { settings: s, look } = w, { pizzas, isNew, best, lebanese, notHalal } = pickDishes(w)
  const section = (type: string) => look.live.sections.find((x) => x.type === type && x.on)
  const banner = w.hours || w.promos.some((p) => p.active && !p.code && !(p.endsAt && p.endsAt < Date.now())) ? section('banner') : undefined
  const top = section('best'), saj = section('collection'), builder = section('builder')
  const own = builder ? pizzas.find((p) => p.slug === 'margherita') ?? pizzas[0] : undefined
  const round = sliceRound(w).all, [slice, setSlice] = useState<string>(), picked = round.find((p) => p.id === slice)
  const steps = [
    [t('Scan the code on your table', 'امسح الرمز على طاولتك'), t('Your phone camera is enough. No app, no account.', 'كاميرا هاتفك تكفي. بلا تطبيق وبلا حساب.')],
    [t('Order together', 'اطلبوا معًا'), t('Everyone chooses on their own phone and it all lands in one order.', 'كل واحد يختار من هاتفه، ويصل كل شيء في طلب واحد.')],
    s.payTable === 'END' ? [t('Pay when you are finished', 'ادفعوا عند الانتهاء'), t('One bill for the table, or everyone pays their own part.', 'فاتورة واحدة للطاولة، أو يدفع كل واحد حصته.')] : [t('Pay when you order', 'ادفعوا عند الطلب'), t('Together, or everyone pays their own part.', 'معًا، أو يدفع كل واحد حصته.')],
  ]
  return (
    <Site rise=".home section h2, .home section li, .home-head p, .home-trio > a, .home-halal > div > p, .home-visit > *" hero={
        <main id="content" className="home-first home-in">
          <div className="home-say">
            <h1><span><Words text={t('Half Naples,', 'نصف نابولي،')} /></span> <span><Words text={t('half Beirut.', 'نصف بيروت.')} from={2} /></span></h1>
            <p>{t('Italian classics and Lebanese favourites, even on the same pizza. For everyone who can never choose.', 'كلاسيكيات إيطالية ونكهات لبنانية، حتى على البيتزا نفسها. لكل من يحتار في الاختيار.')}</p>
            <div className="home-go"><a className="btn btn-primary" href="/app">{t('Order now', 'اطلب الآن')}</a><a className="btn home-ghost" href="/app/restaurant">{t('I am at a table', 'أنا في المطعم')}</a></div>
            <p className="home-open"><i className={cx(open && 'is-open')} />{openNow}<span>{open ? t(`Ready in about ${s.prepMin} minutes`, `يجهز خلال ${counted(s.prepMin, ['دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة'])} تقريبًا`) : hours}</span></p>
          </div>
          {round.length >= 4 ? (
            <div className="home-pair">
              <Star><span className="hero-slices"><Slices pizzas={round} on={(p) => p.id === slice} onPick={(p) => setSlice(p.id)} /></span></Star><Toppings bits={rain} />
              <span className="home-halves" dir="ltr"><b lang={lang}>{t('Naples', 'نابولي')}</b><b lang={lang}>{t('Beirut', 'بيروت')}</b></span>
              {picked ? <a className="home-this" href={dish(picked)}><span key={picked.id}>{say(picked.name)} <Money minor={priceOf(w, plainPick(picked))} /><Icon name="next" size="sm" /></span></a> : <span className="home-this">{t('Eight pizzas in one. Pick a slice.', 'ثماني بيتزات في واحدة. اختر قطعة.')}</span>}
            </div>
          ) : pizzas[0] && <a className="home-pair" href={dish(pizzas[0])}><Star><HeroPizza scene={sceneOf(pizzas[0])} /></Star><Toppings bits={rain} /><span className="home-this">{say(pizzas[0].name)} <Money minor={priceOf(w, plainPick(pizzas[0]))} /><Icon name="next" size="sm" /></span></a>}
        </main>}>

      <section id="menu" className="home-in home-best">
        <div className="home-head"><h2>{top ? say(top.title) : t('What everyone orders', 'ما يطلبه الجميع')}</h2><a className="home-more" href="/app/pizzas">{t('See the whole menu', 'القائمة كاملة')}<Icon name="next" size="sm" /></a></div>
        {best.length ? <ul className="home-cards">{best.map((p) => <li key={p.id}><Dish p={p} /></li>)}</ul> : <Empty mascot title={t('The menu is being written. Come back soon.', 'القائمة قيد التحضير. عد إلينا قريبًا.')} />}
      </section>

      <Ribbon />

      {lebanese.length > 0 && <section className="home-saj"><div className="home-in">
        <div className="home-head"><h2>{saj ? say(saj.title) : t('From here', 'من هنا')}</h2><p>{t('Zaatar, sujuk, sumac: what a Lebanese oven was always for.', 'زعتر وسجق وسماق: لهذا وُجد الفرن اللبناني.')}</p></div>
        <ul className="home-rows">{lebanese.map((p) => <li key={p.id}><Dish p={p} row /></li>)}{lebanese.length % 2 === 1 && <li className="home-rest"><a className="home-more" href="/app/pizzas?category=lebanese">{t('All of them in the app', 'كلها في التطبيق')}<Icon name="next" size="sm" /></a></li>}</ul>
      </div></section>}

      {(isNew || banner || own) && <section className="home-in home-trio" aria-label={t('New and offers', 'الجديد والعروض')}>
        {isNew && <a className="home-new" href={dish(isNew)}><span><small>{say(isNew.badge ?? ['New', 'جديد'])}</small><b>{say(isNew.name)}</b><span>{say(isNew.description)}</span><span className="home-price"><Money minor={priceOf(w, plainPick(isNew))} /><HalalMark halal={halalFor(isNew)} /></span></span><Near><Pizza product={isNew} /></Near></a>}
        {banner && <a className="home-offer" href="/app"><b>{say(banner.title)}</b><span>{t('Comes off by itself. No code needed.', 'يُخصم تلقائيًا، بلا رمز.')}</span></a>}
        {own && builder && <a className="home-own" href={build(own)}><b>{say(builder.title)}</b><span>{t('Two halves, any topping, your rules.', 'نصفان، وأي إضافة، وأنت تقرر.')}</span><span className="home-things">{['sujuk', 'halloumi', 'jalapeno', 'mint', 'black-olives', 'cherry-tomato'].filter((k) => !w.soldOut.includes(k)).slice(0, 5).map((k) => <IngredientArt key={k} id={k} />)}</span></a>}
      </section>}

      <section id="table" className="home-table"><div className="home-in">
        <h2>{t('At a table? Order from your own phone.', 'على الطاولة؟ اطلبوا من هواتفكم.')}</h2>
        <ol>{steps.map(([title, text]) => <li key={title}><b>{title}</b><span>{text}</span></li>)}</ol>
        <div className="home-go"><a className="btn btn-primary" href="/app/restaurant"><Icon name="qr" /><span>{t('Find my table', 'اعثر على طاولتي')}</span></a></div>
      </div></section>

      <section id="halal" className="home-in home-halal">
        <div><h2>{notHalal.length ? t('Halal, unless we say otherwise.', 'حلال، إلا ما نقول إنه غير ذلك.') : t('Everything here is halal.', 'كل ما لدينا حلال.')}</h2>
          <p>{notHalal.length ? t('A few pizzas contain pork or alcohol. They carry this mark everywhere: here, in the app, at your table and in the kitchen.', 'بعض البيتزا يحتوي على لحم خنزير أو كحول. تحمل هذه العلامة في كل مكان: هنا وفي التطبيق وعلى طاولتك وفي المطبخ.') : t('Meat, sauces and cheese, on the whole menu.', 'اللحوم والصلصات والأجبان، في القائمة كلها.')}</p></div>
        {notHalal.length > 0 && <ul>{notHalal.map((p) => <li key={p.id}><Near><Pizza product={p} /></Near><b>{say(p.name)}</b><HalalMark halal={halalFor(p)} /></li>)}</ul>}
      </section>

      <section id="visit" className="home-in home-visit">
        {openBranches(w).length > 1 && <div className="home-branches"><h2>{t('One menu, in every branch.', 'القائمة نفسها في كل فروعنا.')}</h2><Where /><Link className="home-more" href="/contact">{t(`Map and phone of ${branchName(w)[0]}`, `خريطة وهاتف ${branchName(w)[1]}`)}<Icon name="next" size="sm" /></Link></div>}
        <Fact title={t('Hours', 'الدوام')}><b>{hours}</b><span>{openNow}</span></Fact>
        <Fact title={t('Delivery', 'التوصيل')}><b>{t(`Within ${s.deliveryKm} km`, `ضمن ${s.deliveryKm} كم`)}</b><span>{t('The app tells you at once whether we reach your street.', 'يخبرك التطبيق فورًا إن كنا نصل إلى شارعك.')}</span></Fact>
        <Fact title={t('Costs', 'الكلفة')}><b>{t('Delivery', 'التوصيل')} <Money minor={s.deliveryFeeMinor} /></b><span>{t('Orders from', 'الطلب ابتداءً من')} <Money minor={s.minOrderMinor} />. {t('Pickup is free.', 'والاستلام مجاني.')}</span></Fact>
      </section>

    </Site>
  )
}

function Dish({ p, row }: { p: Product; row?: boolean }) {
  const t = useT(), say = usePick(), w = useWorld(), ready = inStock(w, p)
  return (
    <a className={cx('home-dish', row && 'is-row', !ready && 'is-out')} href={dish(p)}>
      <Near><Pizza product={p} /></Near>
      <span className="home-words"><b>{say(p.name)}</b><span>{say(p.description)}</span>
        <span className="home-price">{ready ? <Money minor={priceOf(w, plainPick(p))} /> : <em>{t('Sold out today', 'نفد اليوم')}</em>}<HalalMark halal={halalFor(p)} short={!!row} /></span></span>
    </a>
  )
}
const Fact = ({ title, children }: { title: string; children: ReactNode }) => <div><h2>{title}</h2><p>{children}</p></div>
