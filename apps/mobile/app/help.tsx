import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { orderTitle } from '@hbz/fixtures'
import { useApp } from '../src/state/app'
import { Button, Field, Press } from '../src/ui/controls'
import { Icon } from '../src/ui/Icon'
import { Card, Empty, Page } from '../src/ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../src/ui/theme'

export default function Help() {
  const { order: from } = useLocalSearchParams<{ order?: string }>(), { t, lang, myOrders, say } = useApp(), c = useColors(), router = useRouter(), i = lang === 'ar' ? 1 : 0
  const [id, setId] = useState(from ?? myOrders[0]?.id), [what, setWhat] = useState(''), [more, setMore] = useState(''), [sent, setSent] = useState(false)
  const back = () => (router.canGoBack() ? router.back() : router.replace('/me')), order = myOrders.find((o) => o.id === id)
  const problems = [t('Something is missing', 'هناك شيء ناقص'), t('Wrong pizza', 'بيتزا خاطئة'), t('It arrived cold', 'وصلت باردة'), t('It is late', 'تأخر الطلب'), t('A payment problem', 'مشكلة في الدفع'), t('Something else', 'شيء آخر')]
  const notReal = () => say(t('In the real app this calls the restaurant.', 'في التطبيق الحقيقي يتصل هذا بالمطعم.'))
  if (sent) return <Page title={t('Help', 'المساعدة')} onBack={back}><Empty title={t('Got it. We are on it.', 'وصلنا. نعمل على الأمر.')} text={t('The restaurant answers here and by e\u2060-\u2060mail, usually within 10 minutes. (Demo: nothing was sent.)', 'يرد المطعم هنا وعبر البريد، عادةً خلال 10 دقائق. (تجريبي: لم يُرسل شيء.)')} action={t('Done', 'تم')} onAction={back} /></Page>
  return (
    <Page title={t('Help', 'المساعدة')} onBack={back} footer={<Button title={t('Send', 'إرسال')} disabled={!what} onPress={() => setSent(true)} />}>
      <View style={[s.row, { gap: sp.x3 }]}>{([['phone', t('Call us', 'اتصل بنا')], ['chat', t('Message us', 'راسلنا')]] as const).map(([icon, title]) => <View key={icon} style={s.fill}><Press label={title} onPress={notReal} style={[s.center, { gap: sp.x2, minHeight: sz.cartThumb, borderRadius: rad.lg, backgroundColor: c.peach }]}><Icon name={icon} color={c.brandInk} size={26} /><Txt v="label">{title}</Txt></Press></View>)}</View>
      {order && <><Txt v="label">{t('About which order?', 'حول أي طلب؟')}</Txt>{myOrders.slice(0, 3).map((o) => <Press key={o.id} role="radio" checked={o.id === id} label={t(`Order ${o.number}`, `طلب ${o.number}`)} onPress={() => setId(o.id)}><Card style={{ borderWidth: 2, borderColor: o.id === id ? c.brandInk : c.border }}><Txt v="label">{o.lines.map((l) => l.name[i]).join(t(', ', '، '))}</Txt><Txt v="caption" c="textMuted">{t(`Order ${o.number}`, `طلب ${o.number}`)} · {orderTitle(o)[i]}</Txt></Card></Press>)}</>}
      <Txt v="label">{t('What happened?', 'ماذا حدث؟')}</Txt>
      <View style={{ gap: sp.x2 }}>{problems.map((x) => <Press key={x} role="radio" checked={x === what} label={x} onPress={() => setWhat(x)} style={[s.between, { minHeight: sz.input, paddingHorizontal: sp.x4, borderRadius: rad.md, borderWidth: 2, borderColor: x === what ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }]}><Txt>{x}</Txt>{x === what && <Icon name="check" color={c.brandInk} />}</Press>)}</View>
      <Field label={t('Tell us more, if you like', 'أخبرنا المزيد إن أردت')} value={more} onChangeText={setMore} multiline maxLength={500} />
    </Page>
  )
}
