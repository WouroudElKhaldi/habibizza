import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Order } from '@hbz/fixtures'
import { orderTitle } from '@hbz/fixtures'
import type { PizzaScene } from '@hbz/pizza'
import { dirOf, moneyInText, pick, translator, type Lang } from '@hbz/shared'
import { tokens } from '@hbz/tokens'
import { BlurSwitcher, Confetti, FADE_MS, direction, haptic, ms, spring, timing, useReducedMotion } from '../motion'
import { wayTo } from '../map/places'
import { Icon } from '../ui/Icon'
import { Route } from './Route'
import { Stage, type StageValues } from './Stage'
import { Ticket } from './Ticket'
import { Tracker } from './Tracker'
import { CATCH_UP_MS, canCancel, clock, poseOf, printsTicket, showStages, viewOf, type Pose, type ShowStage } from './timeline'
import { Button, C, Card, Txt, X, textStyle } from './ui'
import { said } from '../ui/said'
import { FORM, PHONE, useFrame } from '../ui/frame'
import { useScale } from '../ui/theme'

export type TrackingProps = {
  order: Order; scene: PizzaScene; lang: Lang
  /** Demo speed: 1, 5 or 20. Clocks show restaurant time, so 90 s in the oven count down from 1:30 at any speed. */
  speed: number
  onBack: () => void; onCancel: () => void; onTip: (minor: number) => void; onRate: (stars: number, comment: string) => void; onReorder: () => void; /** Only when money was taken. */ onReceipt?: () => void
  /** The branch that makes it, and where its counter is. */
  place?: string; counter?: string
  /** Lab only: a fixed clock, and slow motion. */
  now?: number; slow?: number
}
const TICK_MS = 250
/** Stages were skipped and the box is still open: the seal waits until the lid is down. */
const LID_MS = 380
const TIPS = [100, 200, 300, 500]
/** The pizza is bigger where there is room for it and for the words below. */
const stageOf = (width: number, { wide, height }: { wide: boolean; height: number }) => Math.min(width, wide ? Math.max(360, Math.min(480, height * 0.4)) : 360)

export function TrackingScreen(p: TrackingProps) {
  const { order, lang } = p
  const t = translator(lang)
  const insets = useSafeAreaInsets()
  const frame = useFrame()
  const width = Math.min(frame.width, frame.wide ? FORM : PHONE) - X.x5 * 2, size = stageOf(width, frame)
  const [ticking, setNow] = useState(() => Date.now())
  const now = p.now ?? ticking
  const view = viewOf(order, now)
  const running = view.kind === 'show' && view.stage !== 'DONE'
  useEffect(() => {
    if (!running || p.now !== undefined) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [running, p.now])

  // The ticket prints for an order made just now, or one that was accepted while we watched.
  const [sawPending, setSawPending] = useState(order.status === 'PENDING')
  if (order.status === 'PENDING' && !sawPending) setSawPending(true)
  const [ticketFor, setTicketFor] = useState<string | null>(null)
  const wants = printsTicket(order, now, sawPending)
  const [ticket, setTicket] = useState(wants)
  if (wants && ticketFor !== order.id && !ticket && sawPending) setTicket(true)
  const endTicket = () => { setTicketFor(order.id); setTicket(false); setSawPending(false) }

  const title = pick(lang, ticket && view.kind === 'show' ? ['Order placed', 'تم الطلب'] : orderTitle(order))
  const [bits, setBits] = useState(0)
  return (
    <View {...direction(dirOf(lang), s.page)}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { paddingTop: insets.top + X.x5, paddingBottom: insets.bottom + X.x5 }]} keyboardShouldPersistTaps="handled">
        <View style={{ width, gap: X.x5, flexGrow: 1 }}>
          <View accessibilityLiveRegion="polite">
            <Txt type="overline" lang={lang} color="nightTextMuted">{t(`Order ${order.number}`, `طلب ${order.number}`)}{!!p.place && ` · ${p.place}`}</Txt>
            <BlurSwitcher id={title}><Txt type="h1" lang={lang} accessibilityRole="header">{title}</Txt></BlurSwitcher>
          </View>
          {view.kind === 'still' ? <Still {...p} />
            : ticket ? <Ticket order={order} place={p.place} lang={lang} width={width} onDone={endTicket} slow={p.slow} speed={p.speed} hurry={showStages.indexOf(view.stage) >= showStages.indexOf('SLICE')} />
            : <Show key={order.id} {...p} target={view.stage} progress={view.progress} late={view.late} remainingSec={view.remainingSec} width={width} size={size} onParty={() => setBits((n) => n + 1)} />}
          <View style={s.end}>
            {canCancel(order) && !ticket && <Cancel lang={lang} onCancel={p.onCancel} />}
            {p.onReceipt && !ticket && <Button kind="ghost" label={t('Receipt', 'الإيصال')} lang={lang} onPress={p.onReceipt} />}
            <Button label={t('Back to menu', 'العودة إلى القائمة')} lang={lang} onPress={p.onBack} />
          </View>
        </View>
      </ScrollView>
      <Confetti run={bits} width={frame.width} height={frame.height} y={insets.top + 120 + size / 2} speed={1 / (p.slow ?? 1)} />
    </View>
  )
}

type ShowProps = TrackingProps & { target: ShowStage; progress: number; late: boolean; remainingSec: number; width: number; size: number; onParty: () => void }
function Show({ order, place, counter, scene, lang, speed, target, progress, late, remainingSec, width, size, slow = 1, onParty, onTip, onRate, onReorder }: ShowProps) {
  const t = translator(lang)
  const reduced = useReducedMotion()
  // `shown` follows the real stage. When the kitchen is faster, the rest of the picture plays in 400 ms first.
  const [shown, setShown] = useState(target)
  const leaving = shown !== target
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => setShown(target), reduced ? FADE_MS : CATCH_UP_MS * slow)
    return () => clearTimeout(id)
  }, [leaving, target, reduced, slow])
  const forward = showStages.indexOf(target) >= showStages.indexOf(shown)
  const pose = poseOf(shown, leaving && forward ? 1 : progress)
  const v = useStageValues(pose, shown, { reduced, slow, hurry: leaving })

  const index = showStages.indexOf(shown) - 1
  const stepAt = shown === 'DONE' ? 4 : index
  const at = useSharedValue(Math.max(0, index) + (index >= 0 && index < 3 ? progress : 0))
  const lineTo = index < 0 ? 0 : index >= 3 ? 3 : index + (leaving && forward ? 1 : progress)
  useEffect(() => { at.value = timing(lineTo, leaving ? CATCH_UP_MS : TICK_MS, 'linear') }, [at, lineTo, leaving])
  const ride = useSharedValue(shown === 'RIDE' ? progress : shown === 'DONE' ? 1 : 0)
  const rideTo = shown === 'RIDE' ? (leaving && forward ? 1 : progress) : shown === 'DONE' ? 1 : 0
  useEffect(() => { ride.value = timing(rideTo, leaving ? CATCH_UP_MS : TICK_MS, 'linear') }, [ride, rideTo, leaving])

  // The party is only for people who watched it arrive.
  const before = useRef(shown)
  const party = useRef(onParty); party.current = onParty
  useEffect(() => {
    const was = before.current
    before.current = shown
    if (was === shown || shown !== 'DONE') return
    const id = setTimeout(() => { haptic('success'); party.current() }, reduced ? 0 : (550 + (showStages.indexOf(was) < showStages.indexOf('BOX') ? LID_MS : 0)) * slow)
    return () => clearTimeout(id)
  }, [shown, reduced, slow])

  const real = remainingSec * speed
  const dine = order.fulfilment === 'DINE_IN'
  const waiting = shown === 'BOX' && progress === 1
  const small = late ? t('Nearly there. Thank you for waiting.', 'أوشكنا على الانتهاء. شكرًا لصبرك.')
    : shown === 'PREP' ? t('We are putting your pizza together.', 'نحضّر البيتزا الآن.')
    : shown === 'OVEN' ? t('Baking on hot stone', 'تُخبز على الحجر الساخن')
    : shown === 'SLICE' ? t('Ten even slices', 'عشر قطع متساوية')
    : waiting ? t('Closed and warm. The rider is coming.', 'مغلقة وساخنة. السائق في الطريق إلينا.')
    : shown === 'BOX' ? (dine ? t('Onto a warm plate', 'على صحن دافئ') : t('Into the box', 'إلى العلبة')) : ''
  return (
    <>
      {shown !== 'DONE' && <Tracker at={at} step={stepAt} fulfilment={order.fulfilment} lang={lang} />}
      <View style={s.center}><Stage v={v} scene={scene} size={size} fulfilment={order.fulfilment} rtl={lang === 'ar'} ending={shown === 'RIDE' || shown === 'DONE'} /></View>
      {shown !== 'DONE' && shown !== 'RIDE' && (
        <View style={s.words}>
          {shown === 'OVEN' && !late && <BlurSwitcher id={clock(real)}><Txt type="display" lang={lang} style={s.number}>{clock(real)}</Txt></BlurSwitcher>}
          {shown === 'SLICE' && <BlurSwitcher id={pose.cuts}><Txt type="display" lang={lang}>{t(`${pose.cuts * 2} of 10`, `${pose.cuts * 2} من 10`)}</Txt></BlurSwitcher>}
          <Txt lang={lang} color="nightTextMuted" style={s.centerText}>{small}</Txt>
        </View>
      )}
      {shown === 'RIDE' && (
        <Rise delay={200 * slow} still={reduced}>
          <Card>
            <Route ride={ride} width={width - X.x4 * 2 - 2} rtl={lang === 'ar'} icon={dine ? 'plate' : 'scooter'} />
            <View style={s.row}>
              <View style={s.grow}>
                <Txt type="label" lang={lang}>{dine ? t(`To table ${order.tableNumber ?? ''}`, `إلى الطاولة ${order.tableNumber ?? ''}`) : t('On the way to you', 'في الطريق إليك')}</Txt>
                {order.address && <Txt type="caption" lang={lang} color="nightTextMuted">{wayTo(order.address, t)}</Txt>}
              </View>
              {!dine && <Txt type="h2" lang={lang}>{late ? t('Any minute', 'خلال لحظات') : t(`${Math.max(1, Math.ceil(real / 60))} min`, `${Math.max(1, Math.ceil(real / 60))} د`)}</Txt>}
            </View>
          </Card>
        </Rise>
      )}
      {shown === 'RIDE' && order.fulfilment === 'DELIVERY' && <Rise delay={280 * slow} still={reduced}><Rider order={order} lang={lang} onTip={onTip} /></Rise>}
      {shown === 'DONE' && <Rise delay={(before.current === 'DONE' ? 0 : 700) * slow} still={reduced}><After order={order} place={place} counter={counter} lang={lang} onRate={onRate} onReorder={onReorder} /></Rise>}
    </>
  )
}

function useStageValues(pose: Pose, stage: ShowStage, o: { reduced: boolean; slow: number; hurry: boolean }): StageValues {
  const { reduced, slow, hurry } = o
  // First values come straight from the pose: someone who opens the page late sees it as it is now.
  const v: StageValues = {
    build: useSharedValue(pose.build), bake: useSharedValue(pose.bake), turns: useSharedValue(pose.turns), cuts: useSharedValue(pose.cuts),
    box: useSharedValue(pose.packed), lid: useSharedValue(pose.packed), moved: useSharedValue(pose.moved), heat: useSharedValue(stage === 'OVEN' ? 1 : 0),
    seal: useSharedValue(pose.sealed), tick: useSharedValue(pose.sealed),
  }
  const { build, bake, turns, cuts, box, lid, moved, heat, seal, tick } = v
  const d = (n: number) => (reduced ? FADE_MS : n * slow)
  const step = hurry ? d(CATCH_UP_MS) : TICK_MS
  useEffect(() => { build.value = timing(pose.build, step, 'linear') }, [pose.build, step, build])
  useEffect(() => { bake.value = timing(pose.bake, step, 'linear') }, [pose.bake, step, bake])
  useEffect(() => { turns.value = timing(pose.turns, reduced ? 0 : 300 * slow, 'inOut') }, [pose.turns, reduced, slow, turns])
  useEffect(() => { cuts.value = timing(pose.cuts, reduced ? 0 : 400 * slow, hurry ? 'linear' : 'inOut') }, [pose.cuts, reduced, slow, hurry, cuts])
  useEffect(() => { box.value = timing(pose.packed, d(100)) }, [pose.packed, box]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (lid.value === pose.packed) return
    const id = setTimeout(() => { lid.value = timing(pose.packed, d(200), 'fall') }, pose.packed ? d(stage === 'BOX' ? 500 : 130) : 0)
    return () => clearTimeout(id)
  }, [pose.packed, lid]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { moved.value = reduced ? timing(pose.moved, FADE_MS) : spring(pose.moved, 'box') }, [pose.moved, reduced, moved])
  useEffect(() => { heat.value = timing(stage === 'OVEN' ? 1 : 0, d(stage === 'OVEN' ? ms.slow : ms.base)) }, [stage, heat]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const wait = pose.sealed && lid.value < 1 ? d(LID_MS) : 0
    const land = setTimeout(() => { seal.value = timing(pose.sealed, d(550)) }, wait)
    const id = setTimeout(() => { tick.value = timing(pose.sealed, d(150)) }, pose.sealed ? wait + d(550) : 0)
    return () => { clearTimeout(land); clearTimeout(id) }
  }, [pose.sealed, seal, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return v
}

/** Cards come in from below, one after the other. */
function Rise({ children, delay, still }: { children: ReactNode; delay: number; still: boolean }) {
  const y = useSharedValue(0)
  useEffect(() => { const id = setTimeout(() => { y.value = timing(1, still ? FADE_MS : ms.base) }, still ? 0 : delay); return () => clearTimeout(id) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const look = useAnimatedStyle(() => ({ opacity: y.value, transform: [{ translateY: still ? 0 : (1 - y.value) * 16 }] }))
  return <Animated.View style={look}>{children}</Animated.View>
}

function Rider({ order, lang, onTip }: { order: Order; lang: Lang; onTip: (minor: number) => void }) {
  const t = translator(lang)
  const name = order.history.findLast((h) => h.status === 'OUT_FOR_DELIVERY')?.by
  // A tip is added to the order, never exchanged: choose first, then confirm once.
  const [choice, setChoice] = useState(0), [given, setGiven] = useState(0)
  const money = (m: number) => moneyInText(m, order.quote.currency, lang).replace(/[.٫]00/, '')
  return (
    <Card>
      <View style={s.row}>
        <View style={s.face}><Icon name="user" size={24} color={C.onGold} /></View>
        <View style={s.grow}>{name && <Txt type="label" lang={lang}>{name}</Txt>}<Txt type={name ? 'caption' : 'label'} lang={lang} color={name ? 'nightTextMuted' : 'nightText'}>{t('Your rider', 'السائق')}</Txt></View>
        {order.delivery && <View style={s.code}><Txt type="caption" lang={lang} color="nightTextMuted">{t('Code at the door', 'الرمز عند الباب')}</Txt><Txt type="price" lang="en" selectable>{order.delivery.code}</Txt></View>}
      </View>
      {given > 0 ? (
        <View accessibilityLiveRegion="polite"><Txt type="label" lang={lang}>{t(`Thank you. ${money(given)} goes to the rider.`, `شكرًا. ${money(given)} تصل إلى السائق.`)}</Txt></View>
      ) : <>
        <View style={s.wrap}><Txt type="label" lang={lang}>{t('Add a tip', 'أضف إكرامية')}</Txt><Txt type="caption" lang={lang} color="nightTextMuted">{t('All of it goes to the rider', 'تصل كلها إلى السائق')}</Txt></View>
        <View style={s.tips} accessibilityRole="radiogroup" accessibilityLabel={t('Add a tip', 'أضف إكرامية')}>
          {TIPS.map((m) => {
            const on = choice === m
            return <Pressable key={m} accessibilityRole="radio" {...said('radio', { checked: on })} onPress={() => { haptic('light'); setChoice(on ? 0 : m) }} style={[s.tip, on && s.tipOn]}><Txt type="label" lang={lang} color={on ? 'onGold' : 'nightText'}>{money(m)}</Txt></Pressable>
          })}
        </View>
        {/* Money moves only after this second tap. */}
        {choice > 0 && <Button lang={lang} label={t(`Add ${money(choice)} tip`, `أضف إكرامية ${money(choice)}`)} onPress={() => { haptic('success'); setGiven(choice); onTip(choice) }} />}
      </>}
    </Card>
  )
}

function After({ order, place, counter, lang, onRate, onReorder }: { place?: string; counter?: string; order: Order; lang: Lang; onRate: (stars: number, comment: string) => void; onReorder: () => void }) {
  const t = translator(lang)
  const [stars, setStars] = useState(order.rating?.stars ?? 0)
  const [comment, setComment] = useState(''), big = useScale()
  if (order.fulfilment === 'PICKUP' && order.status !== 'DELIVERED') return <Card><Txt lang={lang} style={s.centerText}>{t(`Show order ${order.number} at the counter.`, `أظهر الطلب ${order.number} عند الصندوق.`)}</Txt>{!!(place || counter) && <Txt lang={lang} color="nightTextMuted" style={s.centerText}>{[place, counter].filter(Boolean).join(t(', ', '، '))}</Txt>}</Card>
  const rated = !!order.rating
  return (
    <View style={{ gap: X.x3 }}>
      <Card>
        <Txt type="title" lang={lang} style={s.centerText}>{rated ? t('Thank you, habibi!', 'شكرًا يا حبيبي!') : t('How was it?', 'كيف كانت؟')}</Txt>
        <View style={s.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} disabled={rated} accessibilityRole="button" {...said('button', { selected: stars === n, disabled: rated })} accessibilityLabel={t(`${n} of 5 stars`, `${n} من 5 نجوم`)} onPress={() => { haptic('light'); setStars(n) }} style={s.star}>
              <Icon name="star" size={32} color={n <= stars ? C.gold : C.nightBorder} />
            </Pressable>
          ))}
        </View>
        {!rated && stars > 0 && <>
          <TextInput value={comment} onChangeText={setComment} maxLength={500} multiline placeholder={t('Anything to tell the kitchen? (optional)', 'هل من كلمة للمطبخ؟ (اختياري)')} accessibilityLabel={t('Comment', 'تعليق')} placeholderTextColor={C.nightTextMuted} style={[textStyle('body', lang, 'nightText', big), s.input]} />
          <Button kind="main" lang={lang} label={t('Send', 'إرسال')} onPress={() => onRate(stars, comment.trim())} />
        </>}
      </Card>
      <Button kind="ghost" lang={lang} label={t('Order this again', 'اطلب مرة أخرى')} onPress={onReorder} />
    </View>
  )
}

function Cancel({ lang, onCancel }: { lang: Lang; onCancel: () => void }) {
  const t = translator(lang)
  const [sure, setSure] = useState(false)
  if (!sure) return <Button kind="ghost" lang={lang} label={t('Cancel order', 'إلغاء الطلب')} onPress={() => setSure(true)} />
  return (
    <View style={s.tips}>
      <Button kind="ghost" lang={lang} style={s.grow} label={t('Keep it', 'أبقِ الطلب')} onPress={() => setSure(false)} />
      <Button kind="main" lang={lang} style={s.grow} label={t('Yes, cancel', 'نعم، ألغِ')} onPress={onCancel} />
    </View>
  )
}

/** Pages without a show: waiting, or an order that ended early. */
function Still({ order, lang, onReorder }: TrackingProps) {
  const t = translator(lang)
  const reason = order.history.findLast((h) => h.status === 'REJECTED' || h.status === 'CANCELLED')?.reason
  const pay = order.payment.status
  const waiting = order.status === 'PENDING'
  const money = pay === 'REFUNDED' ? t('Your money has been sent back.', 'أُعيد المبلغ إليك.') : pay === 'CAPTURED' ? t('Your money is on its way back.', 'المبلغ في طريق العودة إليك.') : ''
  const text = waiting
    ? (pay === 'PENDING' ? t('We are checking your payment. Please do not pay again.', 'نتحقق من الدفع. لا تدفع مرة أخرى.') : t('The kitchen will answer in a moment.', 'سيرد المطبخ بعد لحظات.'))
    : order.status === 'PAYMENT_FAILED' ? t('The payment did not go through. You were not charged.', 'لم تتم عملية الدفع ولم يُخصم أي مبلغ.')
    : order.status === 'REJECTED' ? (reason ? t(`The kitchen could not take your order: ${reason}.`, `تعذّر على المطبخ قبول طلبك: ${reason}.`) : t('The kitchen could not take your order.', 'تعذّر على المطبخ قبول طلبك.'))
    : order.status === 'REFUNDED' ? '' : t('This order was cancelled.', 'أُلغي هذا الطلب.')
  return (
    <View style={s.still}>
      <Mascot moving={waiting} />
      {!!text && <Txt type="bodyLg" lang={lang} style={s.centerText} accessibilityLiveRegion="polite">{text}</Txt>}
      {!waiting && !!money && <Txt lang={lang} color="nightTextMuted" style={s.centerText}>{money}</Txt>}
      {!waiting && <Button kind="main" lang={lang} label={order.status === 'PAYMENT_FAILED' ? t('Try again', 'حاول مرة أخرى') : t('Order this again', 'اطلب مرة أخرى')} onPress={onReorder} />}
    </View>
  )
}
function Mascot({ moving }: { moving: boolean }) {
  const reduced = useReducedMotion()
  const a = useSharedValue(0)
  const go = moving && !reduced
  useEffect(() => {
    if (!go) { a.value = timing(0, ms.base); return }
    let side = 1
    const swing = () => { a.value = timing(side, 900, 'inOut'); side = -side }
    swing()
    const id = setInterval(swing, 900)
    return () => clearInterval(id)
  }, [go, a])
  const look = useAnimatedStyle(() => ({ transform: [{ rotate: `${a.value * 5}deg` }] }))
  return <Animated.View style={[s.mascot, look]}><Image source={require('../../assets/mascot-light.png')} resizeMode="contain" style={s.mascotImage} accessibilityIgnoresInvertColors /></Animated.View>
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.nightBg }, content: { alignItems: 'center', flexGrow: 1 }, end: { marginTop: 'auto', gap: X.x3 },
  center: { alignItems: 'center' }, centerText: { textAlign: 'center' }, words: { alignItems: 'center', gap: X.x1 }, number: { fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: X.x3 }, grow: { flex: 1 }, code: { alignItems: 'center' },
  face: { width: X.x12, height: X.x12, borderRadius: X.x6, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: X.x1 },
  tips: { flexDirection: 'row', gap: X.x2 }, tip: { flex: 1, height: tokens.size.touch, borderRadius: tokens.radius.full, backgroundColor: C.nightRaised, alignItems: 'center', justifyContent: 'center' }, tipOn: { backgroundColor: C.gold },
  stars: { flexDirection: 'row', justifyContent: 'center' }, star: { width: tokens.size.input, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: tokens.size.cartThumb, borderRadius: tokens.radius.md, backgroundColor: C.nightRaised, padding: X.x3, textAlignVertical: 'top' },
  still: { gap: X.x5, paddingVertical: X.x8 }, mascot: { alignSelf: 'center' }, mascotImage: { /* lint-ok: shape of the picture */ width: 150, height: 200 },
})
