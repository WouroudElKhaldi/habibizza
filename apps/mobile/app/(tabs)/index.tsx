import { useIsFocused, useRouter } from 'expo-router'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Image, Pressable, ScrollView, useWindowDimensions, View, type HostInstance } from 'react-native'
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withRepeat } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { branchName, categories, halalFor, isOpen, lineAvailable, orderTitle, priceOf, type HomeSection, type Product } from '@hbz/fixtures'
import logo from '../../assets/logo.png'
import logoLight from '../../assets/logo-light.png'
import { ms, spring, timing, useReducedMotion } from '../../src/motion'
import { Reveal, RevealItem } from '../../src/ui/Reveal'
import { BranchSheet } from '../../src/branch/BranchRow'
import { Ways } from '../../src/branch/Ways'
import { BackToTable } from '../../src/room/BackToTable'
import { labelOf, reaches } from '../../src/map/places'
import { AddressPicker } from '../../src/me/addresses'
import { defaultPick, findProduct, isPizza, sceneFor, soldOut, useProducts } from '../../src/menu/data'
import { dishesForYou } from '../../src/menu/forYou'
import { DOCK } from '../../src/menu/Dock'
import { useOpenProduct } from '../../src/menu/Grow'
import { ProductPicture } from '../../src/menu/pictures'
import { ProductTile } from '../../src/menu/tiles'
import { loadArt } from '../../src/pizza/art'
import { PizzaCanvas } from '../../src/pizza/PizzaCanvas'
import { useApp } from '../../src/state/app'
import { useUi } from '../../src/state/ui'
import { Button, HalalMark, Pill, Press, Price, Skeleton } from '../../src/ui/controls'
import { Icon } from '../../src/ui/Icon'
import { useFrame } from '../../src/ui/frame'
import { Card, Empty, Trouble } from '../../src/ui/layout'
import { rad, s, shadow, sp, sz, Txt, useColors, useTheme } from '../../src/ui/theme'

const TOP = 64, MARK_W = 160, MARK_H = 54, OVER = ['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED']
const today = () => new Date().toDateString()

/** The front door: what is good right now, your usual, and the way to everything else. The owner arranges it under Looks. */
export default function Home() {
  const { t, lang, all, world, me, setMe, dispatch, myOrders, reorder, say, address } = useApp(), { add, openOrder, setDemoOpen, setQuiet } = useUi()
  const c = useColors(), router = useRouter(), inset = useSafeAreaInsets(), win = useWindowDimensions(), reduced = useReducedMotion()
  const { width: col, wide } = useFrame(), i = lang === 'ar' ? 1 : 0, screen = world.demo.screen, hour = new Date().getHours()
  const [where, setWhere] = useState(false), [which, setWhich] = useState(false), theme = useTheme()
  const products = useProducts({ halal: me.halalOnly }), pizzas = useMemo(() => products.filter(isPizza), [products])
  // Morning asks for a manoushe, the rest of the day for the best seller. What is sold out is never the star.
  const star = useMemo(() => { const can = pizzas.filter((p) => !soldOut(world, p)), want = hour >= 5 && hour < 11 ? 'cocktail-manoushe' : 'shish-taouk-toum'; return can.find((p) => p.slug === want) ?? can[0] ?? pizzas[0] }, [pizzas, world, hour])
  const best = useMemo(() => [...pizzas].filter((p) => p.id !== star?.id).sort((a, b) => b.ratings - a.ratings).slice(0, 6), [pizzas, star])
  const pick = star && defaultPick(star), scene = pick && sceneFor(world, pick)
  const sections = world.look.live.sections, hasHero = sections.some((x) => x.type === 'hero' && x.on)

  // ---- opening: the pizza is made in front of you, then it takes its place on this page (A02 to A07), once a day.
  const [opening, setOpening] = useState(me.splashOn !== today() && screen === 'normal' && hasHero && !!scene)
  const build = useSharedValue(opening ? 0 : 1), rise = useSharedValue(opening ? 0 : 1), mark = useSharedValue(opening ? 0 : 1), cx = useSharedValue(win.width / 2), cy = useSharedValue(300)
  const heroRef = useRef<HostInstance | null>(null), over = useRef(false)
  const skip = useCallback(() => { over.current = true; build.value = timing(1, ms.quick); mark.value = 1; rise.value = reduced ? timing(1, 150) : spring(1, 'dock'); setOpening(false) }, [build, rise, mark, reduced])
  useEffect(() => {
    if (!opening) return
    setMe({ splashOn: today() })
    if (reduced) { skip(); return }
    // The logo waits for the pictures of the pizza. If they are slow, the page simply opens.
    mark.value = timing(1, 130)
    let id = setTimeout(skip, 2500)
    const play = () => {
      if (over.current) return
      clearTimeout(id); build.value = timing(1, 2100, 'linear'); rise.value = withDelay(1950, spring(1, 'dock'))
      id = setTimeout(() => setOpening(false), 2400)
    }
    if (scene) loadArt(scene).then(play, skip); else skip()
    return () => { over.current = true; clearTimeout(id) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setQuiet(opening); return () => setQuiet(false) }, [opening, setQuiet])
  const rest = useAnimatedStyle(() => ({ opacity: Math.max(0, rise.value * 1.6 - 0.6) }))
  const starStyle = useAnimatedStyle(() => { const u = 1 - rise.value; return { transform: [{ translateX: u * (win.width / 2 - cx.value) }, { translateY: u * (win.height * 0.52 - cy.value) }, { scale: 1 + u * 0.35 }] } })
  const side = lang === 'ar' ? -1 : 1
  // The pizza rolls a little with the page, and rolls in from the side each time you come back.
  const scroll = useSharedValue(0), onScroll = useAnimatedScrollHandler((e) => { scroll.value = e.contentOffset.y }), roll = useSharedValue(1), focused = useIsFocused(), first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } if (focused && !reduced) { roll.value = 0; roll.value = spring(1, 'dock') } }, [focused, reduced, roll])
  const turn = useDerivedValue(() => (reduced ? 0 : (scroll.value * 0.14 + (roll.value - 1) * 150) * side))
  const rollStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - roll.value) * 150 * side }] }))
  const openDish = useOpenProduct(), starRef = useRef<HostInstance | null>(null)
  const markStyle = useAnimatedStyle(() => { const u = 1 - rise.value; return { opacity: mark.value, transform: [{ translateX: side * u * (col / 2 - sp.x4 - MARK_W / 2) }, { translateY: u * (win.height * 0.17 - inset.top) }, { scale: 1 + u * 0.75 }] } })
  const settle = () => { if (opening) heroRef.current?.measureInWindow((x, y, w, h) => { const u = 1 - rise.value; if (!w) return; cx.value = x + w / 2 - u * (win.width / 2 - cx.value); cy.value = y + h / 2 - u * (win.height * 0.52 - cy.value) }) }

  const taps = useRef<number[]>([])
  const tapLogo = () => { const now = Date.now(); taps.current = [...taps.current.filter((x) => now - x < 900), now]; if (taps.current.length >= 3) { taps.current = []; setDemoOpen(true) } }

  const usual = myOrders.find((o) => o.status === 'DELIVERED'), usualLine = usual?.lines[0]
  const live = myOrders.filter((o) => !OVER.includes(o.status)).sort((a, b) => b.createdAt - a.createdAt)[0]
  const open = isOpen(world), name = me.signedIn ? me.contact.name.trim().split(' ')[0] : ''
  const hello = hour >= 5 && hour < 12 ? t('Good morning', 'صباح الخير') : t('Good evening', 'مساء الخير')
  // Who makes it, and how it comes to you.
  const branch = all.branches.length > 1 ? branchName(all, world.branch)[i] : '', pickup = me.fulfilment === 'PICKUP', nobody = !pickup && !!address && !reaches(all, address), prep = world.settings.prepMin, place = address ? labelOf(address.label, t) : ''
  const how = nobody ? (branch ? t(`No delivery to ${place} yet. Pickup in ${branch}`, `لا توصيل إلى ${place} بعد. الاستلام في ${branch}`) : t(`No delivery to ${place} yet`, `لا توصيل إلى ${place} بعد`))
    : pickup ? (branch ? t(` pickup in ${branch}`, ` استلام من ${branch}`) : t(' pickup', ' استلام'))
      : `${place && t(` to ${place}`, ` إلى ${place}`)}${branch && t(`${place ? ',' : ''} from ${branch}`, `${place ? '،' : ''} من ${branch}`)}`
  // Wide screens have room for the whole pizza next to its words; a phone lets it run off the card.
  const big = me.bigText && !wide, heroSize = wide ? Math.round(Math.min(340, col * 0.38)) : Math.min(236, Math.round(col * 0.6))
  // Below the star and your usual, wherever the owner put those.
  const forYou = useMemo(() => dishesForYou(products, myOrders).slice(0, 10), [products, myOrders]), under = sections.findIndex((x) => x.type !== 'hero' && x.type !== 'reorder')
  const all1 = wide && { width: '100%' as const }, half = wide && { flexGrow: 1, flexBasis: '40%' as const }

  const section = (x: HomeSection) => {
    if (!x.on) return null
    switch (x.type) {
      case 'reorder': return usual && usualLine && (
        <Press label={t(`Your usual: ${usualLine.name[0]}`, `طلبك المعتاد: ${usualLine.name[1]}`)} onPress={() => { const gone = usual.lines.flatMap((l) => lineAvailable(world, l.pick)); if (gone[0]) { say(t(`We just ran out of ${gone[0][0]}.`, `نفد ${gone[0][1]} للتو.`)); return } reorder(usual); openOrder() }}
          style={[s.row, shadow.card, { marginHorizontal: sp.x4, borderRadius: rad.card, backgroundColor: c.surface, padding: sp.x3, gap: sp.x3 }]}>
          <View style={{ /* lint-ok: two pictures, one behind the other */ width: usual.lines.length > 1 ? 92 : 68, height: 68 }}>{usual.lines.slice(0, 2).reverse().map((l, n, two) => { const q = findProduct(world, l.pick.productId), back = two.length > 1 && n === 0; return q && <View key={l.id} style={{ /* lint-ok: the one behind looks out by half */ position: 'absolute', start: back ? 44 : 0, top: back ? 14 : 0 }}><ProductPicture product={q} pick={l.pick} size={back ? 48 : 68} /></View> })}</View>
          <View style={[s.fill, { gap: 2 }]}><Txt v="caption" c="textMuted">{x.title[i]}</Txt><Txt v="label" numberOfLines={2}>{usual.lines.slice(0, 2).map((l) => l.name[i]).join(t(' + ', ' + '))}{usual.lines.length > 2 ? ` + ${usual.lines.length - 2}` : ''}</Txt><Price minor={usual.lines.reduce((n, l) => n + priceOf(world, l.pick) * l.qty, 0)} v="label" c="brandInk" /></View>
          <View style={[s.center, { width: sz.touch, height: sz.touch, borderRadius: rad.full, backgroundColor: c.tomato }]}><Icon name="plus" color={c.onTomato} stroke={2.6} /></View>
        </Press>)
      case 'hero': return !star || !pick || !scene ? <Empty title={t('No pizza here right now', 'لا توجد بيتزا هنا الآن')} text={t('Clear the halal filter to see the others.', 'امسح تصفية الحلال لترى الباقي.')} action={t('Show everything', 'اعرض الكل')} onAction={() => setMe({ halalOnly: false })} /> : (
        <View style={{ marginHorizontal: sp.x4, marginTop: sp.x4 }}>
          <Animated.View style={[rest, s.abs, { backgroundColor: c.brand, borderRadius: rad.card }]} />
          <Animated.View style={[rest, { minHeight: heroSize + 4, padding: sp.x5, gap: sp.x2, width: big ? '100%' : wide ? col - heroSize - sp.x4 * 2 - sp.x8 : '60%', paddingTop: big ? heroSize * 0.86 : sp.x5, zIndex: 1 }]}>
            <Txt v="caption" c="onBrand" w={700}>{x.title[i]}</Txt>
            <Press label={star.name[i]} onPress={() => openDish(star, starRef)} style={{ minHeight: sz.touch, justifyContent: 'center' }}><Txt v={wide ? 'h1' : 'h2'} c="onBrand">{star.name[i]}</Txt></Press>
            <View style={{ alignSelf: 'flex-start' }}><HalalMark halal={halalFor(star)} size="short" /></View>
            <View style={s.fill} />
            <Button title={t('Add', 'أضف')} price={priceOf(world, pick)} onPress={() => heroRef.current?.measureInWindow((hx, y, w) => add(pick, { scene, from: { x: hx, y, size: w } }))} style={{ alignSelf: 'flex-start' }} />
          </Animated.View>
          <Animated.View style={[starStyle, { position: 'absolute', top: -sp.x5, end: big ? (col - sp.x4 * 2 - heroSize) / 2 : wide ? sp.x8 : -heroSize * 0.3, zIndex: opening ? 4 : 0 }]}>
            <View ref={heroRef} collapsable={false} onLayout={settle}><Pressable accessible={false} aria-hidden tabIndex={-1} onPress={() => openDish(star, starRef)}><Animated.View ref={starRef} style={rollStyle}><PizzaCanvas scene={scene} size={heroSize} rotation={turn} build={build} plate={!opening} /></Animated.View></Pressable></View>
          </Animated.View>
        </View>)
      case 'categories': return <View style={{ gap: sp.x3 }}><Head title={x.title[i]} more={() => router.navigate('/menu')} /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: sp.x4, gap: sp.x3 }}>{categories.map((k, n) => { const q = products.filter((p) => p.category === k.slug).sort((a, b) => b.ratings - a.ratings)[0]; return q && (
        <RevealItem key={k.slug} index={n}><Press label={k.name[i]} onPress={() => router.push({ pathname: products.some((p) => p.category === k.slug && isPizza(p)) ? '/pizza' : '/pizzas', params: { category: k.slug } })} style={{ /* lint-ok: four and a bit fit on a phone, so you see that it scrolls */ width: me.bigText ? 112 : wide ? 104 : 88, alignItems: 'center', gap: sp.x1 }}><View style={[s.center, { /* lint-ok: picture tile */ width: 80, height: 80, borderRadius: rad.lg, backgroundColor: c.peach }]}><ProductPicture product={q} size={70} /></View><Txt v="caption" w={700} numberOfLines={2} style={{ textAlign: 'center' }}>{k.name[i]}</Txt></Press></RevealItem>) })}</ScrollView></View>
      case 'best': return best.length > 0 && <View style={{ gap: sp.x3 }}><Head title={x.title[i]} more={() => router.navigate('/menu')} /><Row list={best} wide={wide} /></View>
      case 'collection': { const list = products.filter((q) => q.category === 'lebanese' && q.id !== star?.id); return list.length > 0 && <View style={{ gap: sp.x3 }}><Head title={x.title[i]} more={() => router.push({ pathname: '/pizza', params: { category: 'lebanese' } })} /><Row list={list} wide={wide} /></View> }
      case 'banner': return <View style={{ paddingHorizontal: sp.x4 }}><Card tone="brand" style={[s.row, { overflow: 'hidden' }]}><View style={[s.fill, { gap: sp.x1 }]}><Txt v="title" c="onBrand">{x.title[i]}</Txt><Txt c="onBrandMuted">{t('Comes off by itself. No code, no small print.', 'يُخصم تلقائيًا. بلا رمز ولا شروط مخفية.')}</Txt></View><Icon name="ticket" size={40} color={c.gold} /></Card></View>
      case 'builder': { const m = world.products.find((q) => q.slug === 'margherita'); return m && <View style={{ paddingHorizontal: sp.x4 }}><Card tone="peach" style={[s.row, { overflow: 'hidden' }]}><View style={[s.fill, { gap: sp.x3 }]}><Txt v="title">{x.title[i]}</Txt><Txt c="textMuted">{t('Start from a plain base. Two halves, any topping, your rules.', 'ابدأ من عجينة بسيطة. نصفان وأي إضافة، وأنت تقرر.')}</Txt><Button kind="dark" title={t('Start building', 'ابدأ')} onPress={() => router.push(`/build/${m.id}`)} style={{ alignSelf: 'flex-start' }} /></View><View style={{ /* lint-ok: the pizza runs off the card */ marginEnd: -56 }}><ProductPicture product={m} size={148} /></View></Card></View> }
    }
  }
  if (screen === 'offline' || screen === 'error') return <View style={[s.fill, { paddingTop: inset.top, paddingBottom: DOCK }]}><Trouble kind={screen} onRetry={() => dispatch({ type: 'demo.set', patch: { screen: 'normal' } })} /></View>
  return (
    <View style={s.fill}>
      <View style={{ paddingTop: inset.top, backgroundColor: c.bg, zIndex: 3 }}>
        <View style={[s.between, { height: TOP, paddingHorizontal: sp.x4 }]}>
          <Pressable accessibilityRole="image" accessibilityLabel="Habibizza" onPress={tapLogo}><Animated.View style={markStyle}><Image source={theme === 'dark' ? logoLight : logo} resizeMode="contain" style={{ width: MARK_W, height: MARK_H }} /></Animated.View></Pressable>
          <Animated.View style={[rest, s.row, { gap: sp.x1, marginEnd: -sp.x2 }]}>
            <Press label={lang === 'ar' ? 'English' : 'العربية'} onPress={() => setMe({ lang: lang === 'ar' ? 'en' : 'ar' })} style={[s.center, { minWidth: sz.touch, height: sz.touch }]}><View style={[s.center, { minWidth: sz.pill, height: sz.pill, borderRadius: rad.full, paddingHorizontal: sp.x2, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }]}><Txt v="label" c="brandInk" style={lang === 'ar' ? undefined : { fontFamily: 'PlexArabic-700' }}>{lang === 'ar' ? 'EN' : 'ع'}</Txt></View></Press>
            <Press label={theme === 'dark' ? t('Use light colours', 'استخدم الألوان الفاتحة') : t('Use dark colours', 'استخدم الألوان الداكنة')} onPress={() => setMe({ theme: theme === 'dark' ? 'light' : 'dark' })} style={[s.center, { width: sz.touch, height: sz.touch }]}><View style={[s.center, { width: sz.pill, height: sz.pill, borderRadius: rad.full, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }]}><Icon name={theme === 'dark' ? 'sun' : 'moon'} color={c.brandInk} /></View></Press>
          </Animated.View>
        </View>
      </View>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} scrollEnabled={!opening} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: DOCK + inset.bottom + sp.x8, rowGap: sp.x6, ...(wide ? { flexDirection: 'row', flexWrap: 'wrap' } : {}) }}>
        <Animated.View style={[rest, all1, { paddingHorizontal: sp.x4, paddingTop: sp.x2, gap: sp.x3 }]}>
          <View style={[{ gap: sp.x3 }, wide && s.row]}><View style={wide && s.fill}>
            <Txt v="h1" accessibilityRole="header">{hello}{name ? t(`, ${name}`, ` ${name}`) : ''}</Txt>
            <Press onPress={() => (pickup ? setWhich(true) : setWhere(true))} label={pickup ? t('Pickup time and restaurant', 'وقت الاستلام والمطعم') : t('Delivery time and address', 'وقت التوصيل والعنوان')} style={[s.row, { gap: sp.x2, minHeight: sz.touch }]}><Icon name={pickup || nobody ? 'bag' : 'scooter'} color={c.brandInk} size={22} /><Txt c="textMuted" style={{ flexShrink: 1 }}>{!nobody && <Txt v="label">{t(`${prep + (pickup ? 0 : 5)}–${prep + 10} min`, `${prep + (pickup ? 0 : 5)}–${prep + 10} دقيقة`)}</Txt>}{how}</Txt><View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="chevron" size={16} color={c.textMuted} /></View></Press>
          </View>
          <View style={wide && s.fill}><Ways /></View></View>
          <BackToTable />
          <Press label={t('Search for a pizza or a topping', 'ابحث عن بيتزا أو مكوّن')} onPress={() => router.navigate('/search')} style={[s.row, shadow.card, { minHeight: sz.input, borderRadius: rad.full, backgroundColor: c.surface, paddingHorizontal: sp.x4, gap: sp.x3 }]}><Icon name="search" color={c.brandInk} size={22} /><Txt c="textMuted" style={s.fill} numberOfLines={2}>{t('Search a pizza or a topping', 'ابحث عن بيتزا أو مكوّن')}</Txt></Press>
          {!open && <View style={[s.row, { padding: sp.x3, gap: sp.x2, borderRadius: rad.md, backgroundColor: c.warningSoft }]}><Icon name="clock" color={c.warning} /><Txt style={s.fill}>{t(`We open at ${world.settings.openHour || 11}:00. You can order now for later.`, `نفتح الساعة ${world.settings.openHour || 11}:00. يمكنك الطلب الآن لوقت لاحق.`)}</Txt></View>}
          {live && <Press label={t(`Follow order ${live.number}`, `تابع الطلب ${live.number}`)} onPress={() => router.push(live.payment.status === 'PENDING' ? `/pay/${live.id}` : `/order/${live.id}`)} style={[s.row, { gap: sp.x3, padding: sp.x4, borderRadius: rad.lg, backgroundColor: c.brandDeep }]}><Glow><Icon name="oven" color={c.gold} size={26} /></Glow><View style={s.fill}><Txt v="caption" c="onBrandMuted">{t(`Order ${live.number}`, `طلب ${live.number}`)}</Txt><Txt v="label" c="onBrand">{live.payment.status === 'PENDING' ? t('Waiting for your payment', 'بانتظار الدفع') : orderTitle(live)[i]}</Txt></View><Icon name="chevron" color={c.onBrand} rtl={lang === 'ar'} /></Press>}
        </Animated.View>
        {screen === 'loading' ? <View style={all1}><Loading /></View> : screen === 'empty' ? <Empty title={t('No pizza here right now', 'لا توجد بيتزا هنا الآن')} text={t('The menu is empty at the moment.', 'القائمة فارغة في الوقت الحالي.')} action={t('Show everything', 'اعرض الكل')} onAction={() => dispatch({ type: 'demo.set', patch: { screen: 'normal' } })} />
          : sections.map((x, n) => { const body = section(x); return <Fragment key={x.type}>{n === under && forYou.length > 0 && <Reveal scroll={scroll} ready={rise} style={all1}><View style={{ gap: sp.x3 }}><Head title={t('Dishes for you', 'أطباق لك')} /><Row list={forYou} wide={wide} /></View></Reveal>}{body ? (x.type === 'hero' ? <View style={[all1, { zIndex: 2 }]}>{body}</View> : <Reveal scroll={scroll} ready={rise} style={['reorder', 'banner', 'builder'].includes(x.type) ? half : all1}>{body}</Reveal>) : null}</Fragment> })}
        {screen === 'normal' && <Reveal scroll={scroll} ready={rise} style={[{ paddingHorizontal: sp.x4 }, half]}><Card><View style={[s.row, { gap: sp.x3 }]}><Icon name="crescent" color={c.brandInk} size={26} /><Txt style={s.fill}>{t('Every dish says if it is halal. If it has pork or alcohol, or is not confirmed yet, it says so clearly.', 'كل طبق يوضّح إن كان حلالًا، وإن احتوى على لحم خنزير أو كحول، أو لم يُؤكَّد بعد، فذلك مكتوب بوضوح.')}</Txt></View><View style={{ alignSelf: 'flex-start' }}><Pill title={t('Show halal only', 'اعرض الحلال فقط')} icon="crescent" on={me.halalOnly} onPress={() => setMe({ halalOnly: !me.halalOnly })} /></View></Card></Reveal>}
      </Animated.ScrollView>
      {opening && <Pressable accessibilityLabel={t('Skip', 'تخطي')} onPress={skip} style={[s.abs, { zIndex: 9 }]} />}
      <BranchSheet open={which} onClose={() => setWhich(false)} />
      <AddressPicker open={where} onClose={() => setWhere(false)} />
    </View>
  )
}
const Loading = () => <View accessibilityLabel="…" style={{ gap: sp.x5, paddingHorizontal: sp.x4 }}><Skeleton w="100%" h={236} r={rad.card} /><View style={[s.row, { gap: sp.x3 }]}><Skeleton w={80} h={80} r={rad.lg} /><Skeleton w={80} h={80} r={rad.lg} /><Skeleton w={80} h={80} r={rad.lg} /></View><Skeleton w="100%" h={180} r={rad.lg} /></View>
/** The oven breathes while your order is being made. */
function Glow({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion(), v = useSharedValue(0)
  useEffect(() => { if (!reduced) v.value = withRepeat(timing(1, ms.confetti, 'inOut'), -1, true) }, [reduced, v])
  const st = useAnimatedStyle(() => ({ opacity: 1 - v.value * 0.35, transform: [{ scale: 1 + v.value * 0.08 }] }))
  return <Animated.View style={st}>{children}</Animated.View>
}
function Head({ title, more }: { title: string; more?: () => void }) {
  const { t } = useApp()
  return <View style={[s.between, { paddingHorizontal: sp.x4, gap: sp.x2 }]}><Txt v="h2" accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</Txt>{more && <Press label={t(`See all: ${title}`, `عرض الكل: ${title}`)} onPress={more} style={{ minHeight: sz.touch, justifyContent: 'center' }}><Txt v="label" c="tomatoInk">{t('See all', 'عرض الكل')}</Txt></Press>}</View>
}
const Row = ({ list, wide }: { list: Product[]; wide: boolean }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: sp.x4, gap: sp.x3, paddingBottom: sp.x2 }}>{list.map((q, n) => <RevealItem key={q.id} index={n}><ProductTile product={q} width={wide ? 200 : 164} /></RevealItem>)}</ScrollView>
