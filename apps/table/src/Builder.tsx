'use client'
import { useState, type ReactNode } from 'react'
import { allergensFor, halalFor, ingredient, relatedTo, removable, sceneOf, type Amount, type Choice, type Group, type Line, type Option, type Pick, type Product } from '@hbz/fixtures'
import { allergenNames, halalOf } from '@hbz/shared'
import { Button, Dish, HalalMark, Icon, IngredientArt, Pill, PizzaArt, Segmented, Sheet, Stepper, TextField } from '@hbz/ui'
import { useMoney, useSeat, useWords } from './context'
import { menuOf, pickPrice, plainPick, unavailable } from './data'


export function Builder({ product, line, onSwitch, onClose, onDone }: { product: Product; line?: Line; onSwitch: (p: Product) => void; onClose: () => void; onDone: (pick: Pick, qty: number, note?: string) => void }) {
  const { world } = useSeat()
  const { lang, t, tx } = useWords()
  const { main, second } = useMoney()
  const [pick, setPick] = useState<Pick>(line?.pick ?? plainPick(product))
  const [qty, setQty] = useState(line?.qty ?? 1)
  const [note, setNote] = useState(line?.note ?? '')
  const patch = (p: Partial<Pick>) => setPick((old) => ({ ...old, ...p }))

  const other = world.products.find((p) => p.id === pick.other)
  const pizza = !!product.base.crust
  const halal = halalFor(product, pick, other)
  const allergens = allergensFor(product, pick, other)
  const size = product.variants.find((v) => v.code === pick.size)
  const total = pickPrice(world, pick) * qty
  const related = relatedTo(menuOf(world).filter((p) => !unavailable(world, p)), product).filter((p) => p.id !== product.id).slice(0, 5)
  const near = related.filter((p) => p.kind === 'PIZZA')
  // A second half chosen earlier stays in the list, even when it is not close.
  const partners = other && !near.some((p) => p.id === other.id) ? [other, ...near] : near
  const off = [...new Set([...removable(product), ...(other ? removable(other) : [])])]
  const flipRemoved = (key: string) => patch({ removed: pick.removed.includes(key) ? pick.removed.filter((k) => k !== key) : [...pick.removed, key] })
  const pairWith = (id?: string) => {
    const next = world.products.find((p) => p.id === id)
    const allowed = new Set([...removable(product), ...(next ? removable(next) : [])])
    // Two pizzas keep their own sauces, so a chosen sauce no longer applies.
    setPick(({ sauce, other: _, ...rest }) => ({ ...rest, removed: rest.removed.filter((k) => allowed.has(k)), ...(id ? { other: id } : sauce ? { sauce } : {}) }))
  }

  return (
    <Sheet full title={other ? `${tx(product.name)} + ${tx(other.name)}` : tx(product.name)} close={t('Close', 'إغلاق')} onClose={onClose}
      foot={<div className="buy"><Stepper value={qty} onChange={setQty} less={t('One less', 'أقل')} more={t('One more', 'أكثر')} /><Button price={main(total)} onClick={() => onDone(pick, qty, note.trim() || undefined)}>{line ? t('Save', 'حفظ') : t('Add', 'أضف')}</Button></div>}>
      <div className="stage">
        {pizza ? <PizzaArt scene={sceneOf(product, pick, other)} scale={size?.visualScale} label={tx(product.name)} /> : <Dish product={product} />}
        <div aria-live="polite"><HalalMark full halal={halal} lang={lang} /></div>
      </div>
      <p className="lead">{tx(product.description)}</p>
      <p className="allergens"><Icon name="warn" size="sm" /><span><b>{t('Allergens', 'مسببات الحساسية')}: </b>{allergens.length ? allergens.map((a) => { const n = allergenNames[a]; return n ? tx(n) : a }).join(t(', ', '، ')) : t('none listed', 'لا شيء مذكور')}</span></p>
      {second(total) && <p className="second"><span className="approx">≈ <span className="ui-num">{second(total)}</span></span></p>}

      {product.variants.length > 1 && <Block title={t('Size', 'الحجم')}><Segmented label={t('Size', 'الحجم')} value={pick.size} onChange={(k) => patch({ size: k })} options={product.variants.map((v) => ({ key: v.code, text: tx(v.name), hint: <span className="ui-num">{v.sizeLabel}</span> }))} /></Block>}

      {product.kind === 'PIZZA' && partners.length > 0 && (
        <Block title={t('Half and half', 'نصف ونصف')} hint={t('Choose a second pizza for the other half.', 'اختر بيتزا ثانية للنصف الآخر.')}>
          <div className="partners">
            <button type="button" aria-pressed={!other} onClick={() => pairWith()}><PizzaArt scene={sceneOf(product)} /><span>{t('One pizza', 'بيتزا واحدة')}</span></button>
            {partners.map((p) => <button type="button" key={p.id} aria-pressed={pick.other === p.id} onClick={() => pairWith(p.id)}><PizzaArt scene={sceneOf(p)} /><span>{tx(p.name)}</span><HalalMark halal={halalFor(p)} lang={lang} /></button>)}
          </div>
        </Block>
      )}

      {off.length > 0 && <Block title={t('Take off', 'بدون')} hint={t('Tap what you do not want.', 'اضغط على ما لا تريده.')}><div className="wrap">{off.map((k) => <Pill key={k} on={pick.removed.includes(k)} onClick={() => flipRemoved(k)}>{pick.removed.includes(k) ? <Icon name="close" size="sm" /> : <IngredientArt id={k} />}{t('No ', 'بدون ')}{t(ingredient(k).name, ingredient(k).nameAr)}</Pill>)}</div></Block>}

      {product.groups.filter((g) => !((other || product.base.split) && g.key === 'sauce')).map((g) => <GroupBlock key={g.id} g={g} product={product} pick={pick} patch={patch} />)}
      <Block title={t('Note for the kitchen', 'ملاحظة للمطبخ')}><TextField label={t('Anything we should know?', 'هل من شيء يجب أن نعرفه؟')} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} /></Block>
      {!line && related.length > 0 && <Block title={t('Similar', 'أطباق مشابهة')}><div className="partners">{related.map((p) => <button type="button" key={p.id} onClick={() => onSwitch(p)}><PizzaArt scene={sceneOf(p)} /><span>{tx(p.name)}</span><HalalMark halal={halalFor(p)} lang={lang} /></button>)}</div></Block>}
    </Sheet>
  )
}

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className="block"><h3>{title}</h3>{hint && <p>{hint}</p>}{children}</section>
}

function GroupBlock({ g, product, pick, patch }: { g: Group; product: Product; pick: Pick; patch: (p: Partial<Pick>) => void }) {
  const { world } = useSeat()
  const { lang, t, tx } = useWords()
  const { main } = useMoney()
  const keys = new Set(g.options.map((o) => o.key))
  const mine = pick.choices.filter((c) => keys.has(c.key))
  const full = mine.length >= g.max
  const out = (o: Option) => world.soldOut.includes(o.key)
  const extra = (o: Option) => (o.priceMinor ? <span className="ui-num">+{main(o.priceMinor)}</span> : null)
  const mark = (o: Option) => { const h = halalOf([ingredient(o.key).tags]); return h.status === 'HALAL' ? null : <HalalMark halal={h} lang={lang} /> }

  if (g.display === 'single') {
    const base = g.key === 'crust' ? product.base.crust : product.base.sauce
    const now = (g.key === 'crust' ? pick.crust : pick.sauce) ?? base
    const known = keys.has(base)
    return (
      <Block title={tx(g.name)} hint={t('Choose 1', 'اختر واحدة')}>
        <div className="wrap">
          {!known && base && <Pill on={now === base} onClick={() => patch({ [g.key]: undefined })}><IngredientArt id={base} />{t(ingredient(base).name, ingredient(base).nameAr)}</Pill>}
          {!known && !base && g.key === 'sauce' && <Pill on={!pick.sauce} onClick={() => patch({ sauce: undefined })}>{t('As on the menu', 'كما في القائمة')}</Pill>}
          {g.options.map((o) => <Pill key={o.id} on={now === o.key} disabled={out(o)} onClick={() => patch({ [g.key]: o.key === base ? undefined : o.key })}><IngredientArt id={o.key} />{tx(o.name)} {out(o) ? t('Sold out', 'نفد') : extra(o)}{mark(o)}</Pill>)}
        </div>
      </Block>
    )
  }
  const set = (key: string, c?: Partial<Choice>) => {
    const had = pick.choices.find((x) => x.key === key)
    if (!c) return patch({ choices: pick.choices.filter((x) => x.key !== key) })
    patch({ choices: had ? pick.choices.map((x) => (x.key === key ? { ...x, ...c } : x)) : [...pick.choices, { key, portion: 'WHOLE', intensity: 'NORMAL', ...c }] })
  }
  const popular = (o: Option) => product.popularExtras.includes(o.key) ? 0 : 1
  return (
    <Block title={tx(g.name)} hint={full ? t(`That is the most: ${g.max}. Take one off to change.`, `هذا هو الحد الأقصى: ${g.max}. أزل واحدة للتغيير.`) : t(`Up to ${g.max} · ${mine.length} chosen`, `حتى ${g.max} · اخترت ${mine.length}`)}>
      <ul className="toppings">
        {[...g.options].sort((a, b) => popular(a) - popular(b)).map((o) => {
          const c = mine.find((x) => x.key === o.key)
          return (
            <li key={o.id} className={c ? 'on' : ''}>
              <button type="button" aria-pressed={!!c} disabled={out(o) || (full && !c)} onClick={() => set(o.key, c ? undefined : {})}>
                <i>{c && <Icon name="check" size="sm" />}</i><IngredientArt id={o.key} /><span>{tx(o.name)}{mark(o)}</span><small>{out(o) ? t('Sold out', 'نفد') : extra(o) ?? t('Free', 'مجانًا')}</small>
              </button>
              {c && (
                <div className="tune">
                  <Segmented<Amount> label={t(`How much ${o.name[0]}`, `كمية ${o.name[1]}`)} value={c.intensity} onChange={(k) => set(o.key, { intensity: k })} options={[{ key: 'LIGHT', text: t('Light', 'خفيف') }, { key: 'NORMAL', text: t('Normal', 'عادي') }, { key: 'EXTRA', text: t('Extra', 'مضاعف') }]} />
                  {/* The pizza never mirrors, so its halves keep their real side in Arabic too. */}
                  {g.halves && <div dir="ltr"><Segmented<Choice['portion']> label={t(`Where to put ${o.name[0]}`, `مكان ${o.name[1]}`)} value={c.portion} onChange={(k) => set(o.key, { portion: k })} options={[{ key: 'LEFT', text: t('Left half', 'النصف الأيسر') }, { key: 'WHOLE', text: t('Whole', 'كاملة') }, { key: 'RIGHT', text: t('Right half', 'النصف الأيمن') }]} /></div>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Block>
  )
}
