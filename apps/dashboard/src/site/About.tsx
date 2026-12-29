'use client'
import { useRef, useState } from 'react'
import { halalFor, ingredient, priceOf, visibleProducts, type Product, type World } from '@/lib/api'
import { usePick, useT, useWorld } from '@/lib/store'
import { cx, HalalMark, Money, Pizza } from '@/ui'
import { Near } from '@/home/Near'
import { plainPick } from '@/orders/PickSheet'
import { halfOf, Site, Star } from './Frame'
import { dish, sliceRound, Slices } from './Slices'
import { Man, PriceUp, Toppings, useSeen, vars, Words } from './motion'

const isHalal = (p: Product) => halalFor(p).status === 'HALAL'
const around = [{ art: 'fresh-basil-1', x: 4, y: 12, z: 2, big: 1.2 }, { art: 'pickles-0', x: 96, y: 20, z: 3 }, { art: 'cherry-tomato-0', x: 2, y: 94, z: 3 }, { art: 'mint-1', x: 98, y: 104, z: 2, big: 1.2 }, { art: 'black-olives-0', x: 50, y: -4, z: 1, big: 0.8 }]
type Round = ReturnType<typeof sliceRound>
/** Where the toppings fly to when the last slice lands. */
const burst = ['fresh-basil-2', 'pickles-2', 'cherry-tomato-2', 'mint-2', 'black-olives-1', 'jalapeno-0', 'fresh-basil-3', 'shish-taouk-1']
/** Places on a pizza, spread like the seeds of a sunflower. */
const spots = (many: number) => Array.from({ length: many }, (_, i) => { const far = Math.sqrt((i + 0.6) / many) * 36, turn = i * 2.4; return vars({ '--n': i, '--bx': `${50 + far * Math.cos(turn)}%`, '--by': `${50 + far * Math.sin(turn)}%` }) })

export function About() {
  const t = useT(), w = useWorld(), naples = halfOf(w, false, isHalal), beirut = halfOf(w, true, isHalal), other = visibleProducts(w).find((p) => !isHalal(p)), round = sliceRound(w)
  return (
    <Site rise=".layers h2, .hello h2, .hello p, .promise h2, .promise-list li, .try, .site-end h2" hero={
      <main id="content" className="site-first home-in">
        <div className="home-say"><h1><span><Words text={t('Two kitchens,', 'مطبخان،')} /></span> <span><Words text={t('one oven.', 'وفرن واحد.')} from={2} /></span></h1>
          <p>{t('Habibizza is an Italian pizzeria and a Lebanese bakery that could not agree on the menu. So we kept both.', 'حبيبيتزا مطعم بيتزا إيطالي وفرن لبناني لم يتفقا على القائمة، فاحتفظنا بالاثنين.')}</p></div>
        {/* The logo puts itself together: first the man, then the word comes out from behind him. */}
        <Star><span className="site-logo-in" dir="ltr"><span className="man-hop"><img className="man-tassel" src="/brand/man-tassel.png" alt="" /><img src="/brand/man-body.png" alt="" /></span><span className="site-word"><img src="/brand/wordmark-light.png" alt="" /></span><Toppings bits={around} /></span></Star>
      </main>}>
      <div className="about">
        {round.all.length >= 4 && <Story {...round} />}
        {naples && beirut && <Layers naples={naples} beirut={beirut} />}
        <section className="hello" data-scroll="through">
          <div className="hello-row"><b aria-hidden="true">Ciao</b><Man /><b aria-hidden="true" lang="ar">أهلًا</b></div>
          <div className="home-in"><h2>{t('The one with the tarboosh', 'صاحب الطربوش')}</h2>
            <p>{t('A slice from Naples with a moustache and a hat from here. He is on the door, on the app and on the box. Go on, tap him.', 'قطعة من نابولي بشارب وطربوش من عندنا. تجده على الباب وفي التطبيق وعلى العلبة. جرّب، اضغط عليه.')}</p></div>
        </section>
        <section className="home-in promise"><h2>{t('What we promise', 'بماذا نعدك')}</h2>
          {naples && <Try w={w} pizza={naples} />}
          <ul className="promise-list">
            <li><b>{t('You see what you get', 'ما تراه هو ما يصلك')}</b><p>{t('Put something on the pizza and the picture changes with it. The app does the same, even on one half.', 'أضف شيئًا إلى البيتزا فتتغير الصورة معها. والتطبيق يفعل الشيء نفسه، حتى على نصف واحد.')}</p></li>
            <li><b>{t('One price, before you order', 'سعر واحد قبل أن تطلب')}</b><p>{t('The total is on the screen before anything goes into the oven.', 'ترى المجموع على الشاشة قبل أن يدخل أي شيء إلى الفرن.')}</p></li>
            <li>{other ? <><b>{t('We say what is in it', 'نقول لك ما فيها')}</b><p>{t('Halal, unless the dish carries a mark. The mark is the same on the menu, at your table and in the kitchen.', 'حلال، إلا الطبق الذي يحمل علامة. والعلامة نفسها في القائمة وعلى طاولتك وفي المطبخ.')}</p></> : <><b>{t('Everything is halal', 'كل شيء حلال')}</b><p>{t('Meat, sauces and cheese, on the whole menu.', 'اللحوم والصلصات والأجبان، في القائمة كلها.')}</p></>}
              <div className="marks" aria-hidden="true">{naples && <HalalMark halal={halalFor(naples)} />}{other && <HalalMark halal={halalFor(other)} />}</div></li>
          </ul></section>
        <LastQuestion w={w} round={round} />
      </div>
    </Site>
  )
}

/** Eight slices from eight pizzas fly in while you scroll, and make one round pizza. */
function Story({ beirut, naples, all }: Round) {
  const t = useT(), say = usePick(), [on, setOn] = useState<string>()
  return (
    <section className="story" data-scroll="stage"><div className="story-pin home-in">
      <div className="story-say"><h2>{t('Eight friends, eight different orders', 'ثمانية أصدقاء، ثمانية طلبات مختلفة')}</h2>
        {/* Naples stands on the left of the picture and counts from the bottom, so its names are listed the other way round. */}
        <ol style={vars({ '--rows': beirut.length })} onPointerLeave={() => setOn(undefined)}>{[...beirut, ...naples].map((p, i) => <li key={p.id} style={vars({ '--n': i })}><a href={dish(p)} className={cx(on === p.id && 'is-on')} onPointerEnter={() => setOn(p.id)} onFocus={() => setOn(p.id)} onBlur={() => setOn(undefined)}>{say(p.name)}</a></li>)}</ol>
        <p>{t('Here nobody has to give in. In the app, two of them fit on one dough.', 'هنا لا يتنازل أحد. وفي التطبيق يتسع العجين الواحد لاثنتين منها.')}</p></div>
      <div className="story-art" dir="ltr"><Slices pizzas={all} on={(p) => p.id === on} />
        <span className="story-burst" aria-hidden="true">{burst.map((a, i) => <img key={a} src={`/pizza/piece/${a}.webp`} alt="" style={vars({ '--turn': `${i * 45 + 20}deg` })} />)}</span></div>
    </div></section>
  )
}

/** Two buttons in one: Naples or Beirut. */
function Duo({ second, onPick, label }: { second?: boolean; onPick: (beirut: boolean) => void; label: string }) {
  const t = useT()
  return <div role="group" aria-label={label} className={cx('duo', second && 'is-second', second !== undefined && 'is-picked')}>{[t('Naples', 'نابولي'), t('Beirut', 'بيروت')].map((name, i) => <button key={name} type="button" aria-pressed={second !== undefined && second === !!i} onClick={() => onPick(!!i)}>{name}</button>)}</div>
}

const drizzles = ['toum-drizzle', 'pomegranate-drizzle', 'hot-honey']
/** One pizza taken apart into what is really in its recipe. The other kitchen's pizza builds itself layer by layer. */
function Layers({ naples, beirut }: { naples: Product; beirut: Product }) {
  const t = useT(), say = usePick(), [second, setSecond] = useState(false), [on, setOn] = useState<string>(), box = useRef<HTMLDivElement>(null), seen = useSeen(box, 0.15), p = second ? beirut : naples
  const layers = [
    { key: p.base.crust, art: 'crust', kind: t('The dough', 'العجينة') },
    { key: p.base.sauce, art: 'sauce', kind: t('The sauce', 'الصلصة') },
    ...p.base.cheese.map((key) => ({ key, art: 'cheese', kind: t('The cheese', 'الجبنة') })),
    ...p.base.toppings.map((key) => ({ key, art: drizzles.includes(key) ? 'drizzle' : 'piece', kind: t('On top', 'فوقها') })),
  ].filter((x) => x.key)
  const count = vars({ '--count': layers.length })
  return (
    <section className="layers" data-scroll="through"><div className="home-in">
      <div className="layers-head"><h2>{t('Nothing to hide between the layers', 'لا شيء مخفي بين الطبقات')}</h2><Duo label={t('Which pizza', 'أي بيتزا')} second={second} onPick={(b) => { setSecond(b); setOn(undefined) }} /></div>
      <div ref={box} key={p.id} className={cx('stack3', on && 'is-picking')} style={count} aria-hidden="true">
        {seen && layers.map((l, i) => <span key={l.key} className={cx('layer', on === l.key && 'is-on')} style={vars({ '--i': i })}><span><span>{l.art === 'piece' ? spots(9).map((s, n) => <img key={n} className="bit" src={`/pizza/piece/${l.key}-${n % 6}.webp`} alt="" style={s} />) : <img src={`/pizza/${l.art}/${l.key}.webp`} alt="" />}</span></span></span>)}
      </div>
      <ul key={p.id + 'l'} className="layer-list" style={count}>{layers.map((l, i) => { const x = ingredient(l.key); return <li key={l.key}><button type="button" className={cx(on === l.key && 'is-on')} style={vars({ '--n': i })} aria-pressed={on === l.key} onClick={() => setOn(on === l.key ? undefined : l.key)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOn(l.key) }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOn(undefined) }}><b>{say([x.name, x.nameAr])}</b><span>{l.kind}</span></button></li> }).reverse()}</ul>
    </div></section>
  )
}

const tries = ['mushrooms', 'black-olives', 'jalapeno', 'fresh-tomato', 'sujuk']
/** The promise, to try out: a topping lands, the picture and the price change with it. */
function Try({ w, pizza }: { w: World; pizza: Product }) {
  const t = useT(), say = usePick(), [picked, setPicked] = useState<string[]>([]), [rain, setRain] = useState<{ key: string; id: number }>()
  const can = tries.filter((k) => !w.soldOut.includes(k) && !pizza.base.toppings.includes(k) && pizza.groups.some((g) => g.options.some((o) => o.key === k))).slice(0, 4)
  const pick = { ...plainPick(pizza), choices: picked.map((key) => ({ key, portion: 'WHOLE' as const, intensity: 'NORMAL' as const })) }
  const tap = (key: string) => { const off = picked.includes(key); setPicked(off ? picked.filter((k) => k !== key) : [...picked, key]); setRain(off ? undefined : { key, id: (rain?.id ?? 0) + 1 }) }
  return (
    <div className="try">
      <span className="try-pizza"><Near><Pizza product={pizza} pick={pick} /></Near>{rain && <span key={rain.id} className="try-rain" dir="ltr" aria-hidden="true">{spots(9).map((s, i) => <img key={i} src={`/pizza/piece/${rain.key}-${i % 6}.webp`} alt="" style={s} />)}</span>}</span>
      <div className="try-side"><b>{say(pizza.name)}</b><span role="status"><PriceUp minor={priceOf(w, pick)} /></span>
        <ul>{can.map((k) => { const x = ingredient(k); return <li key={k}><button type="button" aria-pressed={picked.includes(k)} onClick={() => tap(k)}><img src={`/pizza/piece/${k}-0.webp`} alt="" />{say([x.name, x.nameAr])}</button></li> })}</ul>
        <span className="only-read">{t('Tap a topping to put it on the pizza.', 'اضغط على إضافة لتضعها على البيتزا.')}</span></div>
    </div>
  )
}

/** Whoever answers sees that half turn to the top. */
function LastQuestion({ w, round }: { w: World; round: Round }) {
  const t = useT(), say = usePick(), [half, setHalf] = useState<boolean>(), mine = half === undefined ? [] : half ? round.beirut : round.naples, whole = round.all.length >= 4
  return (
    <section className="site-end" data-scroll="through"><div className="home-in">
      <h2>{t('So, which half are you?', 'وأنت، أي نصف أنت؟')}</h2>
      {whole && <Duo label={t('Your half', 'نصفك')} second={half} onPick={setHalf} />}
      {whole && <ul className="end-say" aria-live="polite">{mine.map((p, i) => <li key={p.id} style={vars({ '--n': i })}><a href={dish(p)}>{say(p.name)} <Money minor={priceOf(w, plainPick(p))} /></a></li>)}</ul>}
      <a className="btn btn-primary" href="/app">{t('Order now', 'اطلب الآن')}</a></div>
      {whole && <span className="end-pizza"><span style={vars({ '--turn': half === undefined ? 0 : half ? -90 : 90 })}><Slices pizzas={round.all} on={(p) => mine.includes(p)} /></span></span>}</section>
  )
}
