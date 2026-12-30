import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, View, type HostInstance } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { allergensFor, halalFor, lineAvailable, priceOf, removable, visibleProducts, type Choice, type GroupKey, type Pick } from '@hbz/fixtures'
import { allergenNames, formatMoney, halalLabel, halalShort, type Text } from '@hbz/shared'
import { haptic, useSpringValue } from '../../src/motion'
import { direction } from '../../src/motion/dir'
import { defaultPick, findProduct, halalIn, isHalal, isPizza, nameOf, sceneFor, soldOut } from '../../src/menu/data'
import { crustName, SizeSwitch } from '../../src/menu/OrderCard'
import { IngredientPicture, ProductPicture } from '../../src/menu/pictures'
import { DetailsSheet } from '../../src/menu/sheets'
import { warmChoices } from '../../src/pizza/art'
import { PizzaCanvas } from '../../src/pizza/PizzaCanvas'
import { useApp } from '../../src/state/app'
import { useUi } from '../../src/state/ui'
import { Button, HalalMark, IconButton, Pill, Press, Stepper } from '../../src/ui/controls'
import { Icon } from '../../src/ui/Icon'
import { useFrame } from '../../src/ui/frame'
import { Card, Empty, Page } from '../../src/ui/layout'
import { rad, s, sp, sz, Txt, useColors, useScale } from '../../src/ui/theme'

type Step = 'size' | GroupKey | 'off'
const steps: [Step, Text][] = [['size', ['Size', 'الحجم']], ['crust', ['Crust', 'العجينة']], ['sauce', ['Sauce', 'الصلصة']], ['cheese', ['Cheese', 'الجبنة']], ['topping', ['Toppings', 'الإضافات']], ['extra', ['Finishing', 'اللمسة الأخيرة']], ['off', ['Take off', 'بدون']]]
const safeParse = (v?: string): Pick | undefined => { try { return v ? (JSON.parse(v) as Pick) : undefined } catch { return undefined } }

export default function Builder() {
  const params = useLocalSearchParams<{ id: string; line?: string; pick?: string }>()
  const { t, lang, world, me, setMe, say } = useApp(), { add, openOrder } = useUi(), c = useColors(), k = useScale(), router = useRouter(), inset = useSafeAreaInsets(), { width, height, wide, side } = useFrame(), i = lang === 'ar' ? 1 : 0
  const product = findProduct(world, params.id), line = me.basket.find((l) => l.id === params.line)
  const [pick, setPick] = useState<Pick>(() => { const given = safeParse(params.pick); return line?.pick ?? (given && given.productId === params.id ? given : product ? defaultPick(product) : { productId: '', size: 'M', choices: [], removed: [] }) })
  const [qty, setQty] = useState(line?.qty ?? 1), [step, setStep] = useState<Step>('size'), [details, setDetails] = useState(false), pizzaRef = useRef<HostInstance | null>(null)
  // A wide screen: the pizza stays on one side and the choices scroll on the other, or it is simply bigger above them.
  const low = height < 500, plate = side ? Math.round(width * 0.42) : width, pane = side ? width - plate : width
  const size = low ? 72 : side ? Math.min(480, plate - sp.x12, height * 0.6) : wide ? Math.min(420, height * 0.32) : Math.max(150, Math.min(220, height * 0.27))
  const cell = pane >= 640 * k ? (pane - sp.x4 * 2 - sp.x2) / 2 : '100%'
  const scale = useSpringValue(product?.variants.find((v) => v.code === pick.size)?.visualScale ?? 1, 'box'), grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  const halvesFor = useMemo(() => visibleProducts(world).filter((p) => isPizza(p) && p.kind === 'PIZZA' && !p.base.split && p.id !== product?.id && (!me.halalOnly || halalFor(p).status === 'HALAL')), [world, product?.id, me.halalOnly])
  useEffect(() => { const id = setTimeout(() => warmChoices((product?.groups ?? []).flatMap((g) => g.options.map((o) => o.key))), 300); return () => clearTimeout(id) }, [product])
  const back = () => (router.canGoBack() ? router.back() : router.replace('/menu'))
  if (!product) return <Page title={t('Pizza', 'بيتزا')} onBack={back}><Empty title={t('This one is not on the menu', 'هذا الطبق ليس في القائمة')} text={t('It may have been taken off today.', 'ربما أُزيل اليوم.')} action={t('Back to menu', 'العودة إلى القائمة')} onAction={() => router.replace('/menu')} /></Page>

  const pizza = isPizza(product), other = findProduct(world, pick.other), scene = sceneFor(world, pick), money = (v: number) => formatMoney(v, world.settings.currency, lang)
  const missing = lineAvailable(world, pick)[0], out = soldOut(world, product), allergens = allergensFor(product, pick, other), halal = halalFor(product, pick, other)
  const save = () => {
    if (line) { setMe({ basket: me.basket.map((l) => (l.id === line.id ? { ...l, pick, qty } : l)) }); back(); openOrder(); return }
    const done = (from?: { x: number; y: number; size: number }) => { back(); setTimeout(() => add(pick, { qty, scene, from }), 60) }
    if (!pizzaRef.current) { done(); return }
    pizzaRef.current.measureInWindow((x, y) => done({ x, y, size }))
  }
  const change = (key: string, patch: Partial<Choice> | null) => setPick((p) => ({ ...p, choices: patch === null ? p.choices.filter((x) => x.key !== key) : p.choices.map((x) => (x.key === key ? { ...x, ...patch } : x)) }))
  const toggle = (group: GroupKey, key: string, max: number, inGroup: Set<string>) => {
    if (pick.choices.some((x) => x.key === key)) { change(key, null); return }
    // Limits are explained, never silent.
    if (pick.choices.filter((x) => inGroup.has(x.key)).length >= max) { haptic('error'); say(group === 'cheese' ? t(`${max} extra cheeses is as much as the crust can carry. Take one off first.`, `${max} أنواع جبنة هو أقصى ما تتحمله العجينة. أزل واحدة أولًا.`) : t(`${max} is the most that bakes evenly. Take one off first.`, `${max} هو الحد الأقصى لخبز متساوٍ. أزل واحدة أولًا.`)); return }
    setPick((p) => ({ ...p, choices: [...p.choices, { key, portion: 'WHOLE', intensity: 'NORMAL' }] }))
  }
  const surprise = () => {
    const pool = product.groups.filter((g) => g.key === 'topping' || g.key === 'extra').flatMap((g) => g.options).filter((o) => !world.soldOut.includes(o.key) && isHalal(o.key))
    const chosen = [...pool].sort(() => Math.random() - 0.5).slice(0, 3)
    setPick((p) => ({ ...p, removed: [], choices: chosen.map((o) => ({ key: o.key, portion: 'WHOLE', intensity: 'NORMAL' })) }))
    say(t(`Chef's mood: ${chosen.map((o) => o.name[0].toLowerCase()).join(', ')}`, `مزاج الشيف: ${chosen.map((o) => o.name[1]).join('، ')}`), () => setPick(pick))
  }
  const group = product.groups.find((g) => g.key === step), keys = new Set(group?.options.map((o) => o.key))
  const options = group?.options.filter((o) => !me.halalOnly || isHalal(o.key)) ?? [], hidden = (group?.options.length ?? 0) - options.length
  const count = (k: Step) => { const g = product.groups.find((x) => x.key === k); return k === 'off' ? pick.removed.length : g?.display === 'multiple' ? pick.choices.filter((x) => g.options.some((o) => o.key === x.key)).length : 0 }
  // A folded phone or one on its side: a small pizza that scrolls away, so the choices keep their room.
  const hero = (
    <View style={low && [s.row, { gap: sp.x3 }]}>
      <View style={[s.center, { height: size * 1.14 }]}><View ref={pizzaRef} collapsable={false} style={{ width: size, height: size }}><Animated.View style={grow}>{scene ? <PizzaCanvas scene={scene} size={size} plate /> : <ProductPicture product={product} size={size} />}</Animated.View></View></View>
      <View style={[s.wrap, low ? s.fill : { justifyContent: 'center', paddingHorizontal: sp.x4 }, { gap: sp.x2, minHeight: sp.x8, alignItems: 'center' }]} accessibilityLiveRegion="polite"><HalalMark halal={halal} />{allergens.length > 0 && <Txt v="caption" c="textMuted">{t('Contains: ', 'يحتوي على: ')}{allergens.map((a) => allergenNames[a]?.[i] ?? a).join(t(', ', '، '))}</Txt>}</View>
    </View>
  )
  return (
    <View style={[s.fill, { backgroundColor: c.bg, paddingTop: inset.top }]}>
      <View style={[s.row, { minHeight: sz.button, paddingHorizontal: sp.x2 }]}>
        <IconButton name="back" label={t('Back', 'رجوع')} onPress={back} />
        <Txt v="title" accessibilityRole="header" numberOfLines={1} style={s.fill}>{other ? t(`${product.name[0]} + ${other.name[0]}`, `${product.name[1]} + ${other.name[1]}`) : product.name[i]}</Txt>
        <IconButton name="info" label={t('Details and allergens', 'التفاصيل ومسببات الحساسية')} onPress={() => setDetails(true)} />
        {pizza && <IconButton name="swap" tone="filled" label={t('Surprise me', 'فاجئني')} onPress={surprise} />}
      </View>
      <View style={[s.fill, side && s.row, side && { alignItems: 'stretch' }]}>
      {!low && <View style={side && { width: plate, justifyContent: 'center', gap: sp.x4 }}>{hero}</View>}
      <View style={s.fill}>
      {pizza && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: sp.x1 }} contentContainerStyle={{ paddingHorizontal: sp.x4, paddingVertical: sp.x1, gap: sp.x2 }}>
        {steps.map(([k, label]) => <Pill key={k} title={label[i] + (count(k) ? ` · ${count(k)}` : '')} on={step === k} onPress={() => setStep(k)} />)}
      </ScrollView>}
      <ScrollView showsVerticalScrollIndicator={false} style={s.fill} contentContainerStyle={{ padding: sp.x4, gap: sp.x2 }}>
        {low && hero}
        {!pizza && <Txt v="bodyLg">{product.description[i]}</Txt>}
        {pizza && step === 'size' && <View style={{ gap: sp.x4 }}>
          <View style={{ alignItems: 'center' }}><SizeSwitch product={product} pick={pick} setPick={setPick} light width={Math.min(pane - sp.x4 * 2, 96 * 3 * k + 8)} /></View>
          {!product.base.split && <View style={{ gap: sp.x2 }}>
            <Txt v="label">{t('Half and half', 'نصف ونصف')}</Txt><Txt v="caption" c="textMuted">{t('Pick a second pizza for the right side. You pay for the dearer half.', 'اختر بيتزا ثانية للنصف الأيمن. تدفع سعر النصف الأغلى.')}</Txt>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -sp.x4 }} contentContainerStyle={{ gap: sp.x2, paddingHorizontal: sp.x4, paddingVertical: sp.x1 }}>
              {halvesFor.map((p) => { const on = pick.other === p.id; return <Press key={p.id} role="checkbox" checked={on} label={p.name[i]} disabled={soldOut(world, p)} onPress={() => setPick((x) => { const { other: _old, ...rest } = x; return on ? rest : { ...rest, other: p.id, removed: [] } })} style={{ width: 112 * k, padding: sp.x2, alignItems: 'center', gap: sp.x1, borderRadius: rad.lg, borderWidth: 2, borderColor: on ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }}><ProductPicture product={p} size={68} /><Txt v="caption" numberOfLines={3} style={{ textAlign: 'center', minHeight: 36 * k }}>{p.name[i]}</Txt></Press> })}
            </ScrollView>
          </View>}
        </View>}
        {group && step === 'sauce' && (other || product.base.split) ? <Card tone="peach"><Txt>{t('Each half keeps its own sauce. That is the point of two halves.', 'كل نصف يحتفظ بصلصته. هذه فكرة النصفين.')}</Txt></Card> : group && <View style={[s.wrap, { gap: sp.x2, alignItems: 'flex-start' }]}>{options.map((o) => {
          const single = group.display === 'single', chosen = pick.choices.find((x) => x.key === o.key), on = single ? (step === 'crust' ? pick.crust : pick.sauce) === o.key : !!chosen, off = world.soldOut.includes(o.key), h = halalIn(o.key), no = h.status === 'NOT_HALAL'
          const mine = single && (step === 'crust' ? product.base.crust : product.base.sauce) === o.key, name = step === 'crust' ? crustName(product, { ...pick, crust: o.key })[i] : o.name[i]
          // Large words on a small phone: the price goes under the name, so the name keeps its room.
          const tight = k > 1 && width < 400, cost = mine ? null : <Txt c="textMuted">{o.priceMinor ? `+${money(o.priceMinor)}` : t('Free', 'مجانًا')}</Txt>
          return (
            <View key={o.key} style={{ width: cell, borderRadius: rad.lg, borderWidth: 2, borderColor: on ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }}>
              <Press role={single ? 'radio' : 'checkbox'} checked={on} disabled={off} label={`${name}${no ? t(`, ${halalLabel(h)[0]}`, `، ${halalLabel(h)[1]}`) : ''}`} onPress={() => (single ? setPick((p) => ({ ...p, [step]: o.key })) : toggle(group.key, o.key, group.max, keys))} style={[s.row, { gap: sp.x3, padding: sp.x2, paddingEnd: sp.x4, minHeight: sz.button }]}>
                <IngredientPicture id={o.key} size={44} />
                <View style={s.fill}><Txt v="label">{name}</Txt>{tight && cost}{off ? <Txt v="caption" c="danger">{t('Sold out today', 'نفد اليوم')}</Txt> : no ? <Txt v="caption" c="nonHalal" w={700} words={halalShort(h)} /> : mine ? <Txt v="caption" c="textMuted">{t('Our recipe', 'وصفتنا')}</Txt> : null}</View>
                {!tight && cost}
                <View style={[s.center, { width: sp.x6, height: sp.x6, borderRadius: rad.full, backgroundColor: on ? c.brand : c.peach }]}><Icon name={on ? 'check' : 'plus'} size={16} stroke={3} color={on ? c.onBrand : c.brandInk} /></View>
              </Press>
              {chosen && <View style={[s.wrap, { gap: sp.x2, paddingHorizontal: sp.x3, paddingBottom: sp.x3 }]}>
                {group.halves && <Mini fixed label={t('Where', 'أين')} value={chosen.portion} options={[['LEFT', t('Left', 'يسار')], ['WHOLE', t('Whole', 'كاملة')], ['RIGHT', t('Right', 'يمين')]]} onChange={(portion) => change(o.key, { portion })} />}
                <Mini label={t('How much', 'الكمية')} value={chosen.intensity} options={[['LIGHT', t('Light', 'خفيف')], ['NORMAL', t('Normal', 'عادي')], ['EXTRA', t('Double', 'مضاعف')]]} onChange={(intensity) => change(o.key, { intensity })} />
              </View>}
            </View>)
        })}</View>}
        {hidden > 0 && <Txt v="caption" c="textMuted">{t(`"Halal only" is on. Hidden choices, not halal or not confirmed: ${hidden}.`, `"حلال فقط" مفعّل. الخيارات المخفية، غير الحلال أو غير المؤكدة: ${hidden}.`)}</Txt>}
        {step === 'off' && <View style={[s.wrap, { gap: sp.x2 }]}>{[...new Set([...removable(product), ...(other ? removable(other) : [])])].map((k) => { const gone = pick.removed.includes(k); return <View key={k} style={{ width: cell }}><Press role="checkbox" checked={gone} label={t(`No ${nameOf(k)[0]}`, `بدون ${nameOf(k)[1]}`)} onPress={() => setPick((p) => ({ ...p, removed: gone ? p.removed.filter((x) => x !== k) : [...p.removed, k] }))} style={[s.row, { gap: sp.x3, padding: sp.x2, paddingEnd: sp.x4, minHeight: sz.button, borderRadius: rad.lg, borderWidth: 2, borderColor: gone ? c.danger : c.border, backgroundColor: c.surfaceRaised }]}><IngredientPicture id={k} size={44} /><Txt v="label" style={[s.fill, gone && { textDecorationLine: 'line-through' }]}>{nameOf(k)[i]}</Txt><Txt v="label" c={gone ? 'danger' : 'brandInk'}>{gone ? t('Left out', 'بدون') : t('Take off', 'أزل')}</Txt></Press></View> })}</View>}
      </ScrollView>
      <View style={[s.wrap, { alignItems: 'center', gap: sp.x3, padding: sp.x4, paddingBottom: Math.max(inset.bottom, sp.x4), borderTopWidth: 1, borderColor: c.border, width: pane }]}>
        <Stepper keep qty={qty} name={product.name[i]} onChange={(n) => setQty(Math.max(1, Math.min(20, n)))} />
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150 * k }}><Button disabled={out || !!missing} title={out ? t('Sold out today', 'نفد اليوم') : missing ? t(`Out of ${missing[0]}`, `نفد ${missing[1]}`) : line ? t('Save', 'حفظ') : t('Add', 'أضف')} price={out || missing ? undefined : priceOf(world, pick) * qty} onPress={save} style={{ minHeight: sz.button }} /></View>
      </View>
      </View>
      </View>
      <DetailsSheet open={details} onClose={() => setDetails(false)} product={product} pick={pick} />
    </View>
  )
}
/** `fixed`: left stays left in Arabic too, like the pizza itself. */
function Mini<V extends string>({ label, value, options, onChange, fixed }: { fixed?: boolean; label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  const c = useColors(), look = { flexDirection: 'row', alignItems: 'center', borderRadius: rad.full, backgroundColor: c.peach, padding: 3 } as const
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} {...(fixed ? direction('ltr', look) : { style: look })}>{options.map(([v, text]) => <Press key={v} role="radio" checked={v === value} label={`${label}: ${text}`} onPress={() => onChange(v)} style={[s.center, { minHeight: sz.touch, paddingHorizontal: sp.x3, borderRadius: rad.full, backgroundColor: v === value ? c.brand : 'transparent' }]}><Txt v="caption" w={700} c={v === value ? 'onBrand' : 'text'}>{text}</Txt></Press>)}</View>
}
