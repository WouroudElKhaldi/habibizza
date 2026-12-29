import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { useWindowDimensions, View, type HostInstance } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { bestPromo, quoteLines, visibleProducts } from '@hbz/fixtures'
import { formatMoney, moneyInText } from '@hbz/shared'
import { ms, timing, useReducedMotion } from '../motion'
import { useApp } from '../state/app'
import { useUi } from '../state/ui'
import { Button, Field, IconButton, Press, Price } from '../ui/controls'
import { Empty, Over, PizzaPicture, Sheet } from '../ui/layout'
import { rad, s, sp, sz, Txt, useColors, useScale } from '../ui/theme'
import { Icon } from '../ui/Icon'
import { defaultPick, fromPrice, soldOut } from '../menu/data'
import { ProductPicture } from '../menu/pictures'
import { OrderLineRow, Totals } from './Lines'

export function useQuote() {
  const { world, me } = useApp()
  return quoteLines(world, me.basket, { fulfilment: me.fulfilment, tipMinor: me.tipMinor, code: me.code })
}
export function OrderSheet() {
  const { t, me, setMe, world, lang, addLine } = useApp(), { orderOpen, closeOrder, flight, landed } = useUi(), router = useRouter(), c = useColors(), k = useScale(), q = useQuote(), i = lang === 'ar' ? 1 : 0
  const { height, width } = useWindowDimensions(), y = useSharedValue(height), thumb = useRef<HostInstance | null>(null)
  const [codeOpen, setCodeOpen] = useState(false), [typed, setTyped] = useState(''), [codeError, setCodeError] = useState('')
  const flying = orderOpen && flight?.to === 'sheet', col = Math.min(width, 480)
  const use = () => {
    const p = bestPromo(world, q.subtotalMinor, typed)
    if (typed && p.codeOk) { setMe({ code: typed.trim().toUpperCase() }); setCodeError(''); setCodeOpen(false); return }
    setCodeError(p.needMinor ? t(`Add ${moneyInText(p.needMinor, world.settings.currency, lang)} more to use this code.`, `أضف ${moneyInText(p.needMinor, world.settings.currency, lang)} لاستخدام الرمز.`) : t('We do not know this code.', 'هذا الرمز غير معروف.'))
  }
  const sides = visibleProducts(world).filter((p) => p.category === 'sides' && !soldOut(world, p) && !me.basket.some((l) => l.pick.productId === p.id))
  return (<>
    <Sheet open={orderOpen} onClose={closeOrder} title={t('Your order', 'طلبك')} track={y} footer={me.basket.length ? <Button title={t('Checkout', 'إتمام الطلب')} price={q.totalMinor} onPress={() => { closeOrder(); router.push('/checkout') }} /> : undefined}>
      {!me.basket.length ? <Empty title={t('Nothing here yet', 'لا شيء هنا بعد')} text={t('The oven is hot and a little lonely.', 'الفرن ساخن ويشعر ببعض الوحدة.')} action={t('Back to menu', 'العودة إلى القائمة')} onAction={closeOrder} /> : <>
        {me.basket.map((l, n) => <OrderLineRow key={l.id} line={l} hidden={flying && n === me.basket.length - 1} thumb={n === me.basket.length - 1 ? thumb : undefined} />)}
        {sides.length > 0 && <View style={{ gap: sp.x2 }}>
          <Txt v="label">{t('Goes well with it', 'يناسب طلبك')}</Txt>
          <View style={{ gap: sp.x2 }}>{sides.slice(0, 2).map((p) => <View key={p.id} style={[s.row, { gap: sp.x3, padding: sp.x2, borderRadius: rad.lg, backgroundColor: c.peach }]}><ProductPicture product={p} size={44} /><View style={s.fill}><Txt v="label">{p.name[i]}</Txt><Price minor={fromPrice(world, p)} v="body" c="textMuted" /></View><IconButton name="plus" label={t(`Add ${p.name[0]}`, `أضف ${p.name[1]}`)} onPress={() => addLine(defaultPick(p))} /></View>)}</View>
        </View>}
        {me.code ? <View style={[s.row, { gap: sp.x2 }]}><Icon name="ticket" color={c.success} /><Txt style={s.fill}>{me.code}</Txt><Press label={t('Remove the code', 'أزل الرمز')} onPress={() => setMe({ code: '' })} style={{ padding: sp.x3 }}><Txt v="label" c="brandInk">{t('Remove', 'إزالة')}</Txt></Press></View>
          : codeOpen ? <View style={[s.row, { gap: sp.x2, alignItems: 'flex-start' }]}><View style={s.fill}><Field label={t('Code', 'الرمز')} value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} error={codeError} onSubmitEditing={use} placeholder="HABIBI" /></View><Button kind="dark" title={t('Use', 'استخدم')} onPress={use} style={{ marginTop: 24 * k, minHeight: sz.input }} /></View>
          : <Press label={t('I have a code', 'لدي رمز')} onPress={() => setCodeOpen(true)} style={[s.row, { gap: sp.x2, minHeight: sz.touch }]}><Icon name="ticket" color={c.brandInk} /><Txt v="label" c="brandInk">{t('I have a code', 'لدي رمز')}</Txt></Press>}
        <TipPicker />
        <Totals q={q} delivery={me.fulfilment === 'DELIVERY'} />
      </>}
    </Sheet>
    {flying && flight && <Over><Fly key={flight.id} thumb={thumb} sheetY={y} left={(width - col) / 2} onEnd={landed} /></Over>}
  </>)
}
/** Nothing is chosen for the customer: tips start at none. */
export function TipPicker() {
  const { t, me, setMe, world, lang } = useApp(), c = useColors()
  return (
    <View style={{ gap: sp.x2 }}>
      <Txt v="label">{t('Tip for the team', 'إكرامية للفريق')}</Txt>
      <View accessibilityRole="radiogroup" style={[s.row, { gap: sp.x2 }]}>{[0, 100, 200, 300].map((v) => { const on = me.tipMinor === v, text = v ? formatMoney(v, world.settings.currency, lang).replace(/[.٫]00/, '') : t('None', 'بدون'); return <View key={v} style={s.fill}><Press role="radio" checked={on} label={text} onPress={() => setMe({ tipMinor: v })} style={[s.center, { height: sz.touch, borderRadius: rad.md, borderWidth: on ? 2 : 1, borderColor: on ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }]}><Txt v="label">{text}</Txt></Press></View> })}</View>
    </View>
  )
}
/** A13: the pizza leaves the menu and lands in its line while the sheet is still rising. */
function Fly({ thumb, sheetY, left, onEnd }: { thumb: React.RefObject<HostInstance | null>; sheetY: ReturnType<typeof useSharedValue<number>>; left: number; onEnd: () => void }) {
  const { flight } = useUi(), reduced = useReducedMotion(), go = useSharedValue(0), to = useSharedValue({ x: 0, y: 0, ready: false }), seen = useSharedValue(1)
  useEffect(() => {
    if (reduced) { onEnd(); return }
    const id = setTimeout(() => thumb.current?.measureInWindow((x, y) => {
      to.value = { x: x - left, y: y - sheetY.value, ready: true }
      go.value = timing(1, ms.docking, 'inOut', (ok) => { 'worklet'; if (ok) scheduleOnRN(onEnd) })
    }), 60)
    const giveUp = setTimeout(onEnd, 1200)
    return () => { clearTimeout(id); clearTimeout(giveUp) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const size = flight?.from.size ?? 200, x0 = (flight?.from.x ?? 0) - left, y0 = flight?.from.y ?? 0
  const st = useAnimatedStyle(() => {
    const p = go.value, k = 1 + (sz.cartThumb / size - 1) * p, half = (size - sz.cartThumb) / 2
    const tx = to.value.ready ? to.value.x - half : x0, ty = to.value.ready ? to.value.y + sheetY.value - half : y0
    return { opacity: seen.value, transform: [{ translateX: x0 + (tx - x0) * p }, { translateY: y0 + (ty - y0) * p * p }, { scale: k }] }
  })
  if (!flight) return null
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', /* lint-ok: flies between measured screen points */ left: 0, top: 0, zIndex: 30, width: size, height: size }, st]}><PizzaPicture scene={flight.scene} size={size} /></Animated.View>
}
