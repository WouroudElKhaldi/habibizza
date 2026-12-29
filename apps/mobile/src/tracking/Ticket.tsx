import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { Order } from '@hbz/fixtures'
import { formatMoney, pick, translator, type Lang } from '@hbz/shared'
import { rng } from '@hbz/pizza'
import { tokens } from '@hbz/tokens'
import { FADE_MS, direction, haptic, ms, timing, useReducedMotion } from '../motion'
import { Button, C, Txt, X } from './ui'

const PRINT_MS = 1650
const STEPS = Math.round(PRINT_MS / ms.ticketStep)
const ALONE_MS = 6000
const TEAR_AT = 48, TEAR_SPEED = 700
const resist = (d: number) => { 'worklet'; return 60 * (1 - Math.exp(-Math.max(0, d) / 60)) }

/** Prints in steps, bottom first. Pull it to tear it off, tap the button, or wait. `slow` is for the lab. */
export function Ticket({ order, place, lang, width, onDone, slow = 1, speed = 1, hurry = false }: { order: Order; place?: string; lang: Lang; width: number; onDone: () => void; slow?: number; /** Demo speed: a fast kitchen would be past the oven after six seconds. */ speed?: number; /** The kitchen is already far ahead: do not wait for a pull. */ hurry?: boolean }) {
  const t = translator(lang)
  const reduced = useReducedMotion()
  const paper = Math.min(width - X.x10, 300)
  const [height, setHeight] = useState(0)
  const [printed, setPrinted] = useState(false)
  const [torn, setTorn] = useState(false)
  const out = useSharedValue(0), pull = useSharedValue(0), fall = useSharedValue(0)
  const gone = useSharedValue(0)
  const finish = useRef(onDone); finish.current = onDone
  const over = useRef(false)

  const done = useCallback(() => { if (!over.current) { over.current = true; finish.current() } }, [])
  const tear = useCallback(() => {
    if (over.current) return
    setTorn(true)
    haptic('light')
    if (reduced) gone.value = timing(1, FADE_MS, 'linear')
    else { fall.value = timing(1, ms.slow * slow, 'fall'); gone.value = timing(1, ms.slow * slow, 'linear') }
  }, [fall, gone, reduced, slow])
  const printAll = useCallback(() => { out.value = timing(1, ms.instant); setPrinted(true) }, [out])
  // Leaves by a timer, not by an animation callback, so a hidden browser tab cannot get stuck here.
  useEffect(() => { if (!torn) return; const id = setTimeout(done, (reduced ? FADE_MS : ms.slow * slow) + 20); return () => clearTimeout(id) }, [torn, done, reduced, slow])

  useEffect(() => {
    if (!height || printed) return
    const total = reduced ? FADE_MS : (300 + PRINT_MS) * slow
    const start = setTimeout(() => { out.value = timing(1, reduced ? FADE_MS : PRINT_MS * slow, 'linear') }, reduced ? 0 : 300 * slow)
    const end = setTimeout(() => setPrinted(true), total)
    return () => { clearTimeout(start); clearTimeout(end) }
  }, [height, printed, reduced, slow, out])
  useEffect(() => { if (!printed || torn) return; const id = setTimeout(tear, hurry ? 0 : ALONE_MS / speed); return () => clearTimeout(id) }, [printed, torn, tear, hurry, speed])
  useEffect(() => { if (hurry && !printed) printAll() }, [hurry, printed]) // eslint-disable-line react-hooks/exhaustive-deps
  useAnimatedReaction(() => Math.floor(out.value * STEPS), (now, was) => { if (!reduced && was !== null && now > was) scheduleOnRN(haptic, 'tick') })

  const pan = Gesture.Pan().enabled(printed && !torn && !reduced)
    .onUpdate((e) => { pull.value = resist(e.translationY) })
    .onEnd((e) => { if (e.translationY > TEAR_AT || e.velocityY > TEAR_SPEED) scheduleOnRN(tear); else pull.value = timing(0, ms.base) })
  const tap = Gesture.Tap().enabled(!printed).onEnd(() => { scheduleOnRN(printAll) })

  const slot = useAnimatedStyle(() => ({ height: torn ? undefined : reduced ? height : (Math.floor(out.value * STEPS) / STEPS) * height + pull.value, opacity: reduced ? out.value : 1 }))
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (torn ? pull.value : 0) + fall.value * 620 }, { rotate: `${pull.value / 20 + fall.value * 5}deg` }], opacity: 1 - gone.value ** 3 }))
  const printer = useAnimatedStyle(() => ({ opacity: 1 - gone.value }))
  const m = (v: number) => formatMoney(v, order.quote.currency, lang)
  const q = order.quote
  const paid = order.payment.status === 'CAPTURED'
  const row = (k: string, v: string, strong = false) => (
    <View key={k} style={s.line}><Txt type="mono" lang={lang} color="text" style={[s.grow, strong && bold(lang)]}>{k}</Txt><Txt type="mono" lang={lang} color="text" style={strong && bold(lang)}>{v}</Txt></View>
  )
  const body = (
    <View style={[s.paper, { width: paper }]} onLayout={(e) => { if (!height) setHeight(Math.ceil(e.nativeEvent.layout.height)) }}>
      {torn && <Zigzag width={paper} top />}
      <Image source={require('../../assets/logo.png')} resizeMode="contain" accessibilityLabel={t('Habibizza', 'حبيبيتزا')} accessibilityIgnoresInvertColors style={{ width: paper * 0.6, height: paper * 0.2, alignSelf: 'center' }} />
      {/* The picture says it in English already. */}
      {lang === 'ar' && <Txt type="caption" lang={lang} color="textMuted" style={s.center}>مصنوعة بحب يا حبيبي.</Txt>}
      {!!place && <Txt type="caption" lang={lang} color="textMuted" style={s.center}>{t(`${place} branch`, `فرع ${place}`)}</Txt>}
      <View style={s.rule} />
      {row(t(`Order ${order.number}`, `طلب ${order.number}`), order.fulfilment === 'DELIVERY' ? t('Delivery', 'توصيل') : order.fulfilment === 'PICKUP' ? t('Pickup', 'استلام') : t('Table', 'طاولة'))}
      <View style={s.rule} />
      {order.lines.filter((l) => !l.voided).map((l) => (
        <View key={l.id}>
          {row(`${l.qty} × ${pick(lang, l.name)}`, m(l.totalMinor))}
          {[l.variantName, ...l.labels].map((x, i) => <Txt key={i} type="mono" lang={lang} color="textMuted" style={s.sub}>{pick(lang, x)}</Txt>)}
        </View>
      ))}
      <View style={s.rule} />
      {row(t('Subtotal', 'المجموع الفرعي'), m(q.subtotalMinor))}
      {q.discountMinor > 0 && row(t('Discount', 'خصم'), m(-q.discountMinor))}
      {q.deliveryFeeMinor > 0 && row(t('Delivery fee', 'رسم التوصيل'), m(q.deliveryFeeMinor))}
      {q.serviceChargeMinor > 0 && row(t('Service', 'خدمة'), m(q.serviceChargeMinor))}
      {q.taxMinor > 0 && row(t('Tax', 'ضريبة'), m(q.taxMinor))}
      {q.tipMinor > 0 && row(t('Tip', 'إكرامية'), m(q.tipMinor))}
      {row(t('Total', 'المجموع'), m(q.totalMinor), true)}
      <Txt type="mono" lang={lang} color="textMuted">{paid ? t('Paid', 'مدفوع') : t('To pay', 'للدفع')}</Txt>
      <Barcode seed={order.number} width={paper - X.x8} />
      <Zigzag width={paper} />
    </View>
  )
  return (
    <View style={s.all}>
      <Animated.View style={[s.printer, { width: paper + X.x8 }, printer]}><View style={s.lamp} /><View style={s.mouth} /></Animated.View>
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <Animated.View style={[{ width: paper }, !torn && s.clip, sheet, slot]}>
          <View style={torn ? undefined : s.hang}>{body}</View>
        </Animated.View>
      </GestureDetector>
      {printed && !torn && <Button lang={lang} kind="ghost" style={s.button} onPress={tear} label={reduced ? t('Continue', 'متابعة') : t('Pull the ticket, or tap here', 'اسحب التذكرة أو اضغط هنا')} />}
    </View>
  )
}
const bold = (lang: Lang) => ({ fontFamily: lang === 'ar' ? 'PlexArabic-700' : 'Mono-700' })
function Zigzag({ width, top }: { width: number; top?: boolean }) {
  const n = Math.floor(width / 10), w = width / n
  return <View aria-hidden style={[s.zig, { width }, top ? s.zigTop : s.zigBottom]}>{Array.from({ length: n }, (_, i) => <View key={i} style={[s.tooth, { /* lint-ok: paper teeth, a drawing */ left: i * w + w / 2 - 4 }, { top: 1 }]} />)}</View>
}
function Barcode({ seed, width }: { seed: number; width: number }) {
  const r = rng(seed)
  const bars = Array.from({ length: 48 }, () => 1 + Math.floor(r() * 3))
  const unit = width / (bars.reduce((a, b) => a + b, 0) + bars.length)
  return <View aria-hidden {...direction('ltr', s.bars)}>{bars.map((b, i) => <View key={i} style={{ width: b * unit, height: X.x10, backgroundColor: C.text }} />)}</View>
}
const s = StyleSheet.create({
  all: { alignItems: 'center' }, grow: { flex: 1 }, center: { textAlign: 'center' }, clip: { overflow: 'hidden' }, button: { marginTop: X.x6 },
  printer: { height: X.x8, borderRadius: tokens.radius.sm, backgroundColor: C.nightRaised, borderWidth: 1, borderColor: C.nightBorder, justifyContent: 'flex-end', zIndex: 1 },
  lamp: { position: 'absolute', top: X.x3, start: X.x3, /* lint-ok: printer details, a drawing */ width: 6, height: 6, borderRadius: 3, backgroundColor: C.sealLight }, mouth: { height: 4, marginHorizontal: X.x3, backgroundColor: C.nightBg },
  // Anchored at the bottom: the end of the ticket comes out first.
  hang: { position: 'absolute', bottom: 0 }, paper: { backgroundColor: C.paper, padding: X.x4, paddingBottom: X.x6, gap: X.x1 },
  line: { flexDirection: 'row', gap: X.x2 }, sub: { paddingStart: X.x4 }, rule: { borderTopWidth: 1, borderColor: C.border, borderStyle: 'dashed', marginVertical: X.x1 },
  bars: { flexDirection: 'row', justifyContent: 'space-between', marginTop: X.x3 },
  zig: { position: 'absolute', /* lint-ok: paper teeth, a drawing */ left: 0, height: 5, overflow: 'hidden' }, zigTop: { top: 0, transform: [{ scaleY: -1 }] }, zigBottom: { bottom: 0 },
  tooth: { position: 'absolute', width: X.x2, height: X.x2, backgroundColor: C.nightBg, transform: [{ rotate: '45deg' }] },
})
