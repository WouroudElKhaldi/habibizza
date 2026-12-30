import QRCode from 'qrcode'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import type { Method } from '@hbz/fixtures'
import { tokens } from '@hbz/tokens'
import { useApp } from '../../src/state/app'
import { Button, Price } from '../../src/ui/controls'
import { Icon } from '../../src/ui/Icon'
import { Card, Empty, Page } from '../../src/ui/layout'
import { rad, s, sp, Txt, useColors } from '../../src/ui/theme'

/** Stands in for the Whish page. The result comes from the "provider", never from a button that says "I paid". */
export default function Pay() {
  const { id } = useLocalSearchParams<{ id: string }>(), { t, world: here, worldOf, placeOf, dispatch } = useApp(), world = worldOf(id) ?? here, place = placeOf(id), router = useRouter(), c = useColors()
  const order = world.orders.find((o) => o.id === id), [state, setState] = useState<'ready' | 'waiting' | 'unknown'>('ready')
  const paid = order?.payment.status === 'CAPTURED', failed = order?.payment.status === 'FAILED', method = order?.payment.method
  const done = useCallback(() => router.replace(`/order/${id}`), [router, id])
  useEffect(() => { if (paid || (method && method.startsWith('CASH'))) done() }, [paid, method, done])
  const ask = () => {
    setState('waiting')
    const how = world.demo.payment
    if (how === 'unknown') { setTimeout(() => setState('unknown'), 1500); return }
    setTimeout(() => { dispatch({ type: 'order.pay', id, result: how === 'failed' ? 'FAILED' : 'CAPTURED' }); setState('ready') }, how === 'slow' ? 7000 : 1300)
  }
  const again = (m: Method) => { dispatch({ type: 'order.payWith', id, method: m }); setState('ready') }
  if (!order) return <Page title={t('Pay', 'الدفع')} onBack={() => router.replace('/')}><Empty title={t('We cannot find this order', 'لم نجد هذا الطلب')} text={t('It may belong to another phone.', 'ربما يعود إلى هاتف آخر.')} action={t('Back to menu', 'العودة إلى القائمة')} onAction={() => router.replace('/menu')} /></Page>
  const cash: Method = order.fulfilment === 'PICKUP' ? 'CASH_ON_PICKUP' : 'CASH_ON_DELIVERY'
  const whole = String(order.number).replace('-', '\u2060-\u2060') // The number never breaks over two lines.
  const total = <View style={{ alignItems: 'center', gap: sp.x1 }}><Txt c="textMuted">{t(`Order ${order.number}`, `طلب ${order.number}`)}{place && ` · ${place}`}</Txt><Price minor={order.quote.totalMinor} v="h2" /></View>
  return (
    <Page title={method === 'WHISH_QR' ? t('Scan to pay', 'امسح للدفع') : t('Whish', 'ويش')} close onBack={() => router.replace(`/order/${id}`)}>
      <Card tone="peach"><View style={[s.row, { gap: sp.x2 }]}><Icon name="info" color={c.brandInk} /><Txt style={s.fill}>{t('Test version. No real money moves.', 'نسخة تجريبية. لا تُنقل أي أموال حقيقية.')}</Txt></View></Card>
      {total}
      {failed ? (
        <View accessibilityLiveRegion="assertive" style={{ gap: sp.x3, alignItems: 'stretch' }}>
          <Txt v="bodyLg" style={{ textAlign: 'center' }}>{t('The payment did not go through. You were not charged.', 'لم تتم عملية الدفع ولم يُخصم أي مبلغ.')}</Txt>
          <Button title={t('Try again', 'حاول مرة أخرى')} onPress={() => again('WHISH')} /><Button kind="quiet" title={t('Pay cash', 'ادفع نقدًا')} onPress={() => again(cash)} />
        </View>
      ) : method === 'WHISH_QR' ? (
        <View style={{ alignItems: 'center', gap: sp.x4 }}>
          <Qr text={`${world.settings.whishQrText}:${order.number}`} />
          <Txt style={{ textAlign: 'center' }}>{t(`Open Whish, scan this code and write ${whole} in the note. We confirm it as soon as the money arrives.`, `افتح ويش وامسح الرمز واكتب ${whole} في الملاحظة. نؤكد فور وصول المبلغ.`)}</Txt>
          <View style={[s.row, { gap: sp.x2 }]}><ActivityIndicator color={c.brandInk} /><Txt c="textMuted">{t('Waiting for the restaurant to confirm', 'بانتظار تأكيد المطعم')}</Txt></View>
          <Button kind="quiet" title={t('Pay cash instead', 'ادفع نقدًا بدلًا من ذلك')} onPress={() => again(cash)} />
        </View>
      ) : state === 'unknown' ? (
        <View accessibilityLiveRegion="assertive" style={{ gap: sp.x3, alignItems: 'center' }}><Icon name="clock" size={40} color={c.warning} /><Txt v="bodyLg" style={{ textAlign: 'center' }}>{t('We are checking your payment. Please do not pay again.', 'نتحقق من الدفع. لا تدفع مرة أخرى.')}</Txt><Txt c="textMuted" style={{ textAlign: 'center' }}>{t('You can close this. The order page will tell you.', 'يمكنك الإغلاق. ستخبرك صفحة الطلب.')}</Txt></View>
      ) : (
        <><Button title={state === 'waiting' ? t('Asking Whish', 'نسأل ويش') : t('Approve in Whish (demo)', 'وافق في ويش (تجريبي)')} loading={state === 'waiting'} onPress={ask} />
        {state === 'waiting' && <Txt c="textMuted" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{t('Asking Whish. This can take a moment.', 'نسأل ويش. قد يستغرق ذلك لحظات.')}</Txt>}</>
      )}
    </Page>
  )
}
/** Always dark squares on a light sheet with a wide edge, also in the dark theme: many cameras cannot read it the other way round. */
function Qr({ text }: { text: string }) {
  const { d, n } = useMemo(() => { const m = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules; let path = ''; for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) path += `M${x} ${y}h1v1h-1z`; return { d: path, n: m.size } }, [text])
  return <View accessible accessibilityRole="image" accessibilityLabel="QR" style={{ padding: sp.x8, borderRadius: rad.lg, backgroundColor: tokens.color.surfaceRaised }}><Svg width={220} height={220} viewBox={`0 0 ${n} ${n}`}><Path d={d} fill={tokens.color.text} /></Svg></View>
}
