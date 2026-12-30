import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, ScrollView, View, type HostInstance, type ScrollViewInstance } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { categories, halalFor, isOpen, lineAvailable, relatedTo, visibleProducts, type Pick, type Product } from '@hbz/fixtures'
import { categoryIcon, defaultPick, findProduct, isPizza, sceneFor, soldOut, useProducts } from '../../src/menu/data'
import { DOCK } from '../../src/menu/Dock'
import { Hero, OPTIONS, type Swipe } from '../../src/menu/Hero'
import { OrderCard } from '../../src/menu/OrderCard'
import { CrustSheet, DetailsSheet } from '../../src/menu/sheets'
import { ms } from '../../src/motion'
import { useApp } from '../../src/state/app'
import { useUi } from '../../src/state/ui'
import { IconButton, Pill, Skeleton } from '../../src/ui/controls'
import { Icon } from '../../src/ui/Icon'
import { FORM, PHONE, useFrame } from '../../src/ui/frame'
import { Empty, Page, Trouble } from '../../src/ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../../src/ui/theme'

const TOP = 52

/** One pizza at a time. Only what belongs together stands side by side: one category, or a pizza with its closest relatives. */
export default function PizzaPage() {
  const { id, category } = useLocalSearchParams<{ id?: string; category?: string }>()
  const { t, world } = useApp(), router = useRouter()
  // An old link must never open another pizza instead.
  if (id && world.demo.screen === 'normal' && !findProduct(world, id)) return <Page title={t('Pizza', 'بيتزا')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/menu'))}><Empty title={t('This one is not on the menu', 'هذا الطبق ليس في القائمة')} text={t('It may have been taken off today.', 'ربما أُزيل اليوم.')} action={t('Back to menu', 'العودة إلى القائمة')} onAction={() => router.replace('/menu')} /></Page>
  return <Options key={id ?? category} id={id} category={category} />
}
function Options({ id, category }: { id?: string; category?: string }) {
  const { t, lang, world, me, setMe, dispatch } = useApp(), { add, grow, growTo } = useUi()
  const c = useColors(), router = useRouter(), inset = useSafeAreaInsets(), { width, height, wide, side } = useFrame()
  const i = lang === 'ar' ? 1 : 0
  const chosen = findProduct(world, id), cat = category ?? chosen?.category ?? 'classic', title = categories.find((k) => k.slug === cat)?.name[i]
  const found = useProducts({ category: cat, halal: me.halalOnly })
  const list = useMemo(() => (chosen ? relatedTo(visibleProducts(world), chosen).filter((p) => p.id === chosen.id || !me.halalOnly || halalFor(p).status === 'HALAL') : found.filter(isPizza)), [chosen, found, world, me.halalOnly])
  const [at, setAt] = useState(0), [shown, setShown] = useState(0), [picks, setPicks] = useState<Record<string, Pick>>({}), [sheet, setSheet] = useState<'crust' | 'details' | null>(null)
  const index = Math.min(at, Math.max(0, list.length - 1)), product = list[Math.min(shown, Math.max(0, list.length - 1))]
  const pickFor = (p: Product) => picks[p.id] ?? defaultPick(p)
  const choose = (next: { cat?: string; halal?: boolean }) => { setAt(0); setShown(0); if (next.cat && (next.cat !== cat || chosen)) router.setParams({ category: next.cat, id: undefined }); if (next.halal !== undefined) setMe({ halalOnly: next.halal }) }
  const onIndex = useCallback((n: number) => { setAt(n); setShown(n) }, [])

  const one = useSharedValue(1)
  const p = useSharedValue(0), dir = useSharedValue(1), swipe = useMemo<Swipe>(() => ({ p, dir }), [p, dir])
  const heroRef = useRef<HostInstance | null>(null), pills = useRef<ScrollViewInstance>(null)
  // The chosen category stands near the start. In Arabic that is the other side: a browser counts there with minus, a phone from the left.
  const row = useRef({ all: 0, seen: 0, x: 0, w: 0 })
  const showPill = (part: Partial<typeof row.current>) => {
    const { all, seen, x, w } = Object.assign(row.current, part)
    if (!all || !seen || !w) return
    const go = Math.max(0, Math.min(all - seen, (lang === 'ar' ? all - x - w : x) - sp.x12))
    pills.current?.scrollTo({ x: lang !== 'ar' ? go : Platform.OS === 'web' ? -go : all - seen - go, animated: false })
  }
  // The card is as tall as its words need: measured, with a good first guess.
  const [cardH, setCardH] = useState(me.bigText ? 480 : 352)
  // A wide screen: the pizza and its card stand side by side, or the card keeps a comfortable width below. Large words need 320, or a name breaks.
  const cardW = side ? Math.max(me.bigText ? 320 : 0, Math.min(480, Math.floor(width / 2))) : Math.min(width, wide ? FORM : PHONE)
  // The card, the pills and the dock have fixed heights: the pizza takes what is left.
  const others = inset.top + TOP + 48 + (list.length > 1 ? OPTIONS : sp.x3) + (isOpen(world) ? 0 : 74) + (side ? 0 : cardH) + DOCK + (wide ? sp.x8 : sp.x4) + inset.bottom
  const size = Math.max(168, Math.min(wide ? 520 : sz.heroM, height - others, side ? width - cardW - sp.x8 : width))
  const heroH = size * 1.06 + (list.length > 1 ? OPTIONS : sp.x3)
  const open = isOpen(world), screen = world.demo.screen
  // A pizza that grows out of a small picture lands exactly on the big one.
  const landing = grow && !grow.to ? grow.id : 0, k = product?.variants.find((v) => v.code === pickFor(product).size)?.visualScale ?? 1
  useEffect(() => {
    if (!landing) return
    const id = setTimeout(() => heroRef.current?.measureInWindow((x, y, w, h) => { if (w) growTo({ x: x + w / 2 - (size * k) / 2, y: y + h / 2 - (size * k) / 2, size: size * k }) }), ms.instant)
    return () => clearTimeout(id)
  }, [landing, size, k, growTo])

  const top = () => (
        <View>
          <ScrollView ref={pills} horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => showPill({ seen: e.nativeEvent.layout.width })} onContentSizeChange={(all) => showPill({ all })} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: sp.x4, gap: sp.x2, height: sz.touch }}>
            <Pill title={t('Halal only', 'حلال فقط')} icon="crescent" on={me.halalOnly} onPress={() => choose({ halal: !me.halalOnly })} />
            {categories.filter((k) => world.products.some((p) => p.category === k.slug && isPizza(p))).map((k) => <View key={k.slug} onLayout={cat === k.slug ? (e) => showPill({ x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }) : undefined}><Pill title={k.name[i]} icon={categoryIcon(k.slug)} on={cat === k.slug} onPress={() => choose({ cat: k.slug })} /></View>)}
          </ScrollView>
          {screen === 'loading' ? <Loading size={size} /> : screen === 'empty' || !product ? <Empty title={t('No pizza here right now', 'لا توجد بيتزا هنا الآن')} text={t('Try another style, or clear the filters.', 'جرّب نوعًا آخر أو امسح التصفية.')} action={t('Show everything', 'اعرض الكل')} onAction={() => { choose({ halal: false }); if (screen === 'empty') dispatch({ type: 'demo.set', patch: { screen: 'normal' } }) }} /> : <View style={{ height: side ? Math.max(cardH, heroH) : heroH + cardH }} />}
        </View>
  )
  // Swiping changes the pizza and its card only. The rest of the page is not drawn again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const some = !!product, still = useMemo(() => top(), [world, me, lang, cat, chosen, some, size, cardH, side, c])
  if (screen === 'offline' || screen === 'error') return <View style={[s.fill, { paddingTop: inset.top, paddingBottom: DOCK }]}><Trouble kind={screen} onRetry={() => dispatch({ type: 'demo.set', patch: { screen: 'normal' } })} /></View>

  const hero = screen !== 'loading' && screen !== 'empty' && product
  return (
    <View style={s.fill}>
      <View style={{ paddingTop: inset.top, backgroundColor: c.bg, zIndex: 3 }}>
        <View style={[s.row, { height: TOP, paddingHorizontal: sp.x2, gap: sp.x1 }]}>
          <IconButton name="back" label={t('Back', 'رجوع')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/menu'))} />
          <Txt v="title" accessibilityRole="header" style={s.fill}>{title}</Txt>
          <IconButton name="search" label={t('Search', 'بحث')} onPress={() => router.navigate('/search')} />
          <IconButton name="grid" label={t('Show as a list', 'اعرضها كقائمة')} onPress={() => router.push({ pathname: '/pizzas', params: { category: cat } })} />
        </View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: DOCK + inset.bottom + sp.x8 }}>
        {!open && <View style={[{ marginHorizontal: sp.x4, marginBottom: sp.x2, padding: sp.x3, borderRadius: rad.md, backgroundColor: c.warningSoft }, s.row]}><Icon name="clock" color={c.warning} /><Txt style={[s.fill, { marginStart: sp.x2 }]}>{t(`We open at ${world.settings.openHour || 11}:00. You can order now for later.`, `نفتح الساعة ${world.settings.openHour || 11}:00. يمكنك الطلب الآن لوقت لاحق.`)}</Txt></View>}
        <View>
          {still}
          {hero && (
            <View style={[{ position: 'absolute', top: sz.touch, start: 0, end: 0 }, side && s.row]}>
              <View style={side && s.fill}><Hero key={cat + me.halalOnly} list={list} index={index} onIndex={onIndex} onShown={setShown} pick={pickFor(list[index] ?? product)} size={size} swipe={swipe} build={one} away={!!grow} heroRef={heroRef} dock={one} plate /></View>
              <View style={{ width: cardW, alignSelf: 'center' }} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h > 0 && Math.abs(h - cardH) > 1) setCardH(h) }}>
                <OrderCard product={product} pick={pickFor(product)} setPick={(q) => setPicks((all) => ({ ...all, [product.id]: q }))} swipe={swipe}
                  out={soldOut(world, product) ? t('Sold out today', 'نفدت اليوم') : lineAvailable(world, pickFor(product))[0] ? t(`We just ran out of ${lineAvailable(world, pickFor(product))[0]?.[0] ?? ''}`, `نفد ${lineAvailable(world, pickFor(product))[0]?.[1] ?? ''} للتو`) : null}
                  onAdd={() => { const q = pickFor(product), scene = sceneFor(world, q), k = product.variants.find((v) => v.code === q.size)?.visualScale ?? 1; heroRef.current?.measureInWindow((hx, y, w, h) => add(q, { scene, from: { x: hx + w / 2 - (size * k) / 2, y: y + h / 2 - (size * k) / 2, size: size * k } })) }}
                  onCustomise={() => router.push({ pathname: '/build/[id]', params: { id: product.id, pick: JSON.stringify(pickFor(product)) } })} onDetails={() => setSheet('details')} onCrust={() => setSheet('crust')} />
              </View>
            </View>
          )}
        </View>
      </ScrollView>
      {product && <CrustSheet open={sheet === 'crust'} onClose={() => setSheet(null)} product={product} pick={pickFor(product)} setPick={(q) => setPicks((all) => ({ ...all, [product.id]: q }))} />}
      {product && <DetailsSheet open={sheet === 'details'} onClose={() => setSheet(null)} product={product} pick={pickFor(product)} onAdd={() => add(pickFor(product))} />}
    </View>
  )
}
function Loading({ size }: { size: number }) {
  return <View accessibilityLabel="…" style={{ alignItems: 'center', gap: sp.x4, paddingHorizontal: sp.x4 }}><Skeleton w={size} h={size} r={size} /><Skeleton w="100%" h={330} r={rad.card} /></View>
}
