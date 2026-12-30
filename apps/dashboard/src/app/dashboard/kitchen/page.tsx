'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { baseKeys, ingredient, ingredients, matches, nextStages, optionCatalog, product, type Order, type OrderLine, type Text } from '@/lib/api'
import { useCan, useLang, useNow, usePick, useSend, useSound, useT, useWorld } from '@/lib/store'
import { Connected } from '@/lib/connect'
import { kitchenSource } from '@/office/work-source'
import { clock, counted } from '@/lib/format'
import { followedOrder, useFollowed } from '@/lib/follow'
import { dishName, enteredStage, fulfilmentIcon, inKitchen, live, sides, slowest, stageName, whereTo } from '@/orders/order'
import { Allergens, Button, cx, Dialog, Empty, HalalMark, Icon, Pizza, Search, Segmented, Switch } from '@/ui'
import { halalOfLine } from '@/orders/Line'

const columns = [
  { key: 'new', name: ['New', 'جديد'], stages: ['QUEUED'], empty: ['Nothing waiting', 'لا شيء ينتظر'] },
  { key: 'oven', name: ['Oven', 'الفرن'], stages: ['OVEN'], empty: ['The oven is free', 'الفرن فارغ'] },
  { key: 'pack', name: ['Slice and pack', 'تقطيع وتغليف'], stages: ['SLICE', 'PACK'], empty: ['Nothing to slice', 'لا شيء للتقطيع'] },
  { key: 'ready', name: ['Ready', 'جاهز'], stages: ['READY'], empty: ['Nothing to hand over', 'لا شيء للتسليم'] },
] as const satisfies { key: string; name: Text; stages: string[]; empty: Text }[]

let audio: AudioContext | undefined
/** Two short notes, made here: no sound file to load, and it works offline. */
function ring() {
  if (!audio) return
  const at = audio.currentTime
  for (const [i, hz] of [784, 1175].entries()) {
    const o = audio.createOscillator(), g = audio.createGain()
    o.frequency.value = hz; g.gain.setValueAtTime(0.25, at + i * 0.16); g.gain.exponentialRampToValueAtTime(0.001, at + i * 0.16 + 0.4)
    o.connect(g).connect(audio.destination); o.start(at + i * 0.16); o.stop(at + i * 0.16 + 0.45)
  }
}

export default function KitchenPage() { return <Connected make={kitchenSource}><Kitchen /></Connected> }
function Kitchen() {
  const t = useT(), say = usePick(), w = useWorld(), now = useNow()
  const [stock, setStock] = useState(false), [col, setCol] = useState<string>('new'), [sound, setSound] = useSound(), [armed, setArmed] = useState(false)
  const orders = inKitchen(w, now).sort((a, b) => enteredStage(a) - enteredStage(b))
  const fresh = useFresh(orders.map((o) => o.id), () => { if (sound === 'on') ring() })
  const queue = useMemo(() => {
    const sum = new Map<string, { name: Text; n: number }>()
    for (const l of orders.flatMap(live)) if (l.stage === 'QUEUED') { const name = dishName(l), e = sum.get(name[0]) ?? { name, n: 0 }; e.n += l.qty; sum.set(name[0], e) }
    return [...sum.values()].sort((a, b) => b.n - a.n)
  }, [orders])
  // On a narrow screen one station shows at a time: stay with the order that is being followed.
  const mine = orders.find((o) => o.id === followedOrder()), station = mine && columns.find((c) => (c.stages as readonly string[]).includes(slowest(mine)))?.key
  useEffect(() => { if (station) setCol(station) }, [station])
  const out = w.soldOut.length + w.soldOutProducts.length
  const soundOn = sound === 'on' && armed
  return (
    <div className="kitchen">
      <div className="k-strip">
        <ul aria-label={t('Still to make', 'المتبقي للتحضير')}>{queue.length ? queue.map((q) => <li key={q.name[0]}><b className="num">{q.n} ×</b> {say(q.name)}</li>) : <li>{t('The queue is empty', 'لا طلبات بالانتظار')}</li>}</ul>
        <Button tone="dark" icon={soundOn ? 'sound' : 'mute'} aria-pressed={soundOn} onClick={() => { audio ??= new AudioContext(); void audio.resume(); setArmed(true); setSound(soundOn ? 'off' : 'on'); if (!soundOn) ring() }}>{soundOn ? t('Sound on', 'الصوت مفعّل') : t('Turn sound on', 'فعّل الصوت')}</Button>
        <Button tone="ember" icon="list" onClick={() => setStock(true)} {...(out ? { end: out } : {})}>{t('Sold out', 'نفد')}</Button>
      </div>
      <div className="k-tabs"><Segmented label={t('Station', 'المحطة')} value={col} onChange={setCol} options={columns.map((c) => ({ value: c.key, label: say(c.name), count: orders.filter((o) => (c.stages as readonly string[]).includes(slowest(o))).length }))} /></div>
      <div className="k-board">
        {columns.map((c) => {
          const list = orders.filter((o) => (c.stages as readonly string[]).includes(slowest(o)))
          return (
            <section key={c.key} className={cx('k-col', col === c.key && 'is-on')} aria-label={say(c.name)}>
              <h2>{say(c.name)}<span className="num">{list.length}</span></h2>
              {list.length ? list.map((o) => <Ticket key={o.id} o={o} now={now} fresh={fresh.has(o.id)} />) : <p className="k-none">{say(c.empty)}</p>}
            </section>
          )
        })}
      </div>
      {stock && <Stock onClose={() => setStock(false)} />}
    </div>
  )
}

/** Tickets that arrived while this screen was open. The first list never flashes. */
function useFresh(ids: string[], onNew: () => void) {
  const seen = useRef<Set<string> | null>(null), [fresh, setFresh] = useState<Set<string>>(new Set())
  const key = ids.join()
  useEffect(() => {
    const before = seen.current
    seen.current = new Set([...(before ?? []), ...ids])
    const added = before ? ids.filter((i) => !before.has(i)) : []
    if (!added.length) return
    setFresh(new Set(added)); onNew()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for ids; only arrivals matter
  }, [key])
  return fresh
}

function Ticket({ o, now, fresh }: { o: Order; now: number; fresh: boolean }) {
  const t = useT(), say = usePick(), [lang] = useLang(), w = useWorld(), act = useSend(), can = useCan(), [busy, setBusy] = useState(false)
  const left = Math.ceil((o.dueAt - now) / 60_000), follow = useFollowed<HTMLElement>(o.id, slowest(o))
  const age = slowest(o) === 'READY' ? 'ok' : left < 0 ? 'late' : left <= 5 ? 'soon' : 'ok'
  const movable = live(o).filter((l) => l.stage !== 'READY' && l.stage !== 'SERVED')
  const step = async (l: OrderLine) => {
    const on = nextStages(w, l).on, from = l.stage
    if (!on || busy) return
    setBusy(true)
    await act({ type: 'line.stage', orderId: o.id, lineId: l.id, stage: on }, [`${dishName(l)[0]}: ${stageName[on][0]}`, `${dishName(l)[1]}: ${stageName[on][1]}`], () => void act({ type: 'line.stage', orderId: o.id, lineId: l.id, stage: from }))
    setBusy(false)
  }
  const first = movable[0]
  const together = movable.length > 1 && first && movable.every((l) => l.stage === first.stage)
  const all = async () => {
    const moved = movable.map((l) => ({ l, from: l.stage, on: nextStages(w, l).on }))
    const undo = async () => { for (const m of moved) if (!(await act({ type: 'line.stage', orderId: o.id, lineId: m.l.id, stage: m.from }))) return }
    setBusy(true)
    // One after the other: when one is refused, the rest stays where it is.
    for (const [i, m] of moved.entries()) if (m.on && !(await act({ type: 'line.stage', orderId: o.id, lineId: m.l.id, stage: m.on }, i === moved.length - 1 ? [`Order ${o.number}: ${moved.length === 1 ? '1 dish' : `${moved.length} dishes`} moved on`, `الطلب ${o.number}: انتقل ${counted(moved.length, ['طبق واحد', 'طبقان', 'أطباق', 'طبقًا'])}`] : undefined, () => void undo()))) break
    setBusy(false)
  }
  return (
    <article ref={follow.ref} className={cx('ticket', `ticket-${age}`, fresh && 'ticket-new', follow.on && 'is-followed')}>
      <header>
        <Icon name={fulfilmentIcon[o.fulfilment]} size="lg" />
        <div><h3>{whereTo(o, t)}</h3><p className="mono">#{o.number}{o.round ? ` · ${t('round', 'جولة')} ${o.round}` : ''} · {clock(o.createdAt, lang)}</p></div>
        <p className="age">{slowest(o) === 'READY' ? <><Icon name="check" />{t('Ready', 'جاهز')}</> : left < 0 ? <><b className="num">{-left}</b>{t('min late', 'د تأخير')}</> : <><b className="num">{left}</b>{t('min left', 'د متبقية')}</>}</p>
      </header>
      {o.note && <p className="t-note"><bdi>“{o.note}”</bdi></p>}
      <ul>{live(o).map((l) => <Dish key={l.id} l={l} onStep={() => void step(l)} locked={busy || !can('kitchen.progress')} />)}</ul>
      {together && can('kitchen.progress') && <Button wide tone="ember" disabled={busy} onClick={() => void all()} icon="move">{t(`Move all ${movable.length} on`, `نقل الكل (${movable.length})`)}</Button>}
    </article>
  )
}

function Dish({ l, onStep, locked }: { l: OrderLine; onStep: () => void; locked: boolean }) {
  const t = useT(), say = usePick(), w = useWorld()
  const p = product(w, l.pick.productId), other = product(w, l.pick.other), s = sides(l.pick), on = nextStages(w, l).on
  const changedBase = [l.pick.crust && l.pick.crust !== p?.base.crust ? l.pick.crust : '', l.pick.sauce && l.pick.sauce !== p?.base.sauce ? l.pick.sauce : ''].filter(Boolean).map(ingredient)
  const done = l.stage === 'READY' || l.stage === 'SERVED'
  const plus = (list: typeof s.whole) => list.map((c) => say(c.name) + (c.amount === 'EXTRA' ? ' ×2' : c.amount === 'LIGHT' ? ` (${t('light', 'خفيف')})` : '')).join(', ')
  return (
    <li className={cx('dish', done && 'dish-done')}>
      {!done && l.removed.map((r) => <p key={r[0]} className="no">{t(`NO ${r[0].toUpperCase()}`, `بدون ${r[1]}`)}</p>)}
      <div className="dish-main">
        {p && <Pizza product={p} pick={l.pick} {...(other ? { other } : {})} />}
        <div className="grow">
          <h4>{l.qty > 1 && <b className="qty num">{l.qty} ×</b>} {say(dishName(l))} {l.variantName[0] && <span className="size">{say(l.variantName)}</span>}</h4>
          {changedBase.map((i) => <p key={i.key} className="base">{say([i.name, i.nameAr])}</p>)}
          {s.whole.length > 0 && <p>+ {plus(s.whole)}</p>}
          {l.guestName && <p className="for">{t('for', 'لـ')} {l.guestName}</p>}
        </div>
      </div>
      {(other || s.left.length > 0 || s.right.length > 0) && (
        <dl className="halves">
          <div><dt><Half side="left" /><span className="sr">{t('Left half', 'النصف الأيسر')}</span></dt><dd>{[other && p ? say(p.name) : '', plus(s.left)].filter(Boolean).join(' + ') || t('as it is', 'كما هو')}</dd></div>
          <div><dt><Half side="right" /><span className="sr">{t('Right half', 'النصف الأيمن')}</span></dt><dd>{[other ? say(other.name) : '', plus(s.right)].filter(Boolean).join(' + ') || t('as it is', 'كما هو')}</dd></div>
        </dl>
      )}
      {l.note && <p className="t-note"><bdi>“{l.note}”</bdi></p>}
      <div className="wrap">{!l.halal && <HalalMark halal={halalOfLine(l)} />}{!done && <Allergens keys={l.allergens} />}</div>
      {on && !done && <button type="button" className="dish-go" disabled={locked} onClick={onStep}><span>{say(stageName[l.stage])}</span><Icon name="next" /><b>{say(stageName[on])}</b></button>}
      {done && <p className="dish-ok"><Icon name="check" />{say(stageName[l.stage])}</p>}
    </li>
  )
}
/** Half a circle is filled. Left stays left in Arabic too: it is a picture of the real pizza. */
const Half = ({ side }: { side: 'left' | 'right' }) => <svg className="half" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d={side === 'left' ? 'M12 2a10 10 0 0 0 0 20Z' : 'M12 2a10 10 0 0 1 0 20Z'} /></svg>

function Stock({ onClose }: { onClose: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), act = useSend(), [q, setQ] = useState('')
  const uses = useMemo(() => {
    const n = new Map<string, number>()
    for (const p of w.products) for (const k of p.base.crust ? [p.base.crust, ...baseKeys(p)] : []) n.set(k, (n.get(k) ?? 0) + 1)
    for (const [k] of Object.values(optionCatalog).flat()) if (!n.has(k)) n.set(k, 0)
    return n
  }, [w.products])
  const keys = [...uses.keys()].filter((k) => ingredients.has(k)).map(ingredient).filter((i) => matches(q, i.name, i.nameAr)).sort((a, b) => Number(w.soldOut.includes(b.key)) - Number(w.soldOut.includes(a.key)) || (uses.get(b.key) ?? 0) - (uses.get(a.key) ?? 0) || a.name.localeCompare(b.name))
  const dishes = w.products.filter((p) => matches(q, ...p.name))
  const [tab, setTab] = useState<'things' | 'dishes'>('things')
  return (
    <Dialog wide title={t('What is sold out?', 'ما الذي نفد؟')} sub={t('Switch it off once. The phone app, the tables and the till stop selling it at once.', 'أوقفه مرة واحدة فيتوقف بيعه فورًا في التطبيق والطاولات والصندوق.')} onClose={onClose}>
      <Segmented label={t('Kind', 'النوع')} value={tab} onChange={setTab} options={[{ value: 'things', label: t('Ingredients', 'المكونات'), count: w.soldOut.length }, { value: 'dishes', label: t('Whole dishes', 'أطباق كاملة'), count: w.soldOutProducts.length }]} />
      <Search value={q} onChange={setQ} label={t('Find by name', 'ابحث بالاسم')} />
      <div className="stock">
        {tab === 'things' && keys.map((i) => { const off = w.soldOut.includes(i.key), n = uses.get(i.key) ?? 0; return <Switch key={i.key} on={!off} onChange={(v) => void act({ type: 'stock.set', key: i.key, off: !v }, v ? [`${i.name} is back`, `عاد ${i.nameAr}`] : [`${i.name} is sold out everywhere`, `نفد ${i.nameAr} في كل مكان`], () => void act({ type: 'stock.set', key: i.key, off: v }))} label={say([i.name, i.nameAr])} hint={off ? <span className="danger">{t('Finished', 'نفد')}</span> : n ? t(n === 1 ? 'in 1 dish' : `in ${n} dishes`, `في ${counted(n, ['طبق واحد', 'طبقين', 'أطباق', 'طبقًا'])}`) : t('extra only', 'إضافة فقط')} /> })}
        {tab === 'dishes' && dishes.map((p) => { const off = w.soldOutProducts.includes(p.id); return <Switch key={p.id} on={!off} onChange={(v) => void act({ type: 'product.stock', productId: p.id, off: !v }, v ? [`${p.name[0]} is back`, `عاد ${p.name[1]}`] : [`${p.name[0]} is sold out everywhere`, `نفد ${p.name[1]} في كل مكان`], () => void act({ type: 'product.stock', productId: p.id, off: v }))} label={say(p.name)} hint={off && <span className="danger">{t('Finished', 'نفد')}</span>} /> })}
      </div>
      {(tab === 'things' ? keys : dishes).length === 0 && <Empty icon="search" title={t('Nothing with that name.', 'لا شيء بهذا الاسم.')} />}
    </Dialog>
  )
}
