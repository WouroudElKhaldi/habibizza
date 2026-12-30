import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../state/app'
import { Button, Field } from '../ui/controls'
import { Card, useToTop } from '../ui/layout'
import { sp, Txt } from '../ui/theme'

/** Only for this demo: nothing is sent. The real code comes from the server in Phase 9. */
const DEMO_CODE = '246810'
/** Asked only at checkout. The code goes to the e-mail address, because that is free. */
export function SignIn({ onDone }: { onDone?: () => void }) {
  const { t, me, setMe, world, hush } = useApp(), [form, setForm] = useState(me.contact), [sent, setSent] = useState(false), [code, setCode] = useState(''), [error, setError] = useState<Record<string, string>>({})
  const toTop = useToTop()
  useEffect(toTop, [sent, toTop])
  useEffect(() => hush(), []) // eslint-disable-line react-hooks/exhaustive-deps -- once: "Signed out, Undo" would lie over the form
  const byPhone = world.settings.loginCode === 'PHONE'
  const send = () => {
    const e: Record<string, string> = {}
    if (form.name.trim().length < 2) e.name = t('What should we call you?', 'ما اسمك؟')
    if (form.phone.replace(/\D/g, '').length < 7) e.phone = t('The rider needs a number to call.', 'يحتاج السائق رقمًا للاتصال.')
    if (!byPhone && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = t('Check the e-mail address.', 'تحقق من البريد الإلكتروني.')
    setError(e)
    if (!Object.keys(e).length) setSent(true)
  }
  const check = () => { if (code !== DEMO_CODE) { setError({ code: t('That is not the code. Have another look.', 'هذا ليس الرمز. تحقق مرة أخرى.') }); return } setMe({ signedIn: true, contact: form }); onDone?.() }
  if (sent) return (
    <View style={{ gap: sp.x4 }}>
      <Txt v="bodyLg">{t(`We sent a code to ${byPhone ? form.phone : form.email}.`, `أرسلنا رمزًا إلى ${byPhone ? form.phone : form.email}.`)}</Txt>
      <Card tone="peach"><Txt>{t(`This is a demo, so nothing was really sent. Type ${DEMO_CODE}.`, `هذه نسخة تجريبية ولم يُرسل شيء فعليًا. اكتب ${DEMO_CODE}.`)}</Txt></Card>
      <Field label={t('Code', 'الرمز')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" error={error.code} onSubmitEditing={check} autoFocus />
      <Button title={t('Continue', 'متابعة')} onPress={check} disabled={code.length < 6} />
      <Button kind="quiet" title={t('Change my details', 'تعديل بياناتي')} onPress={() => { setSent(false); setCode(''); setError({}) }} />
    </View>
  )
  return (
    <View style={{ gap: sp.x4 }}>
      <Txt c="textMuted">{t('Once only. Next time you go straight to paying.', 'مرة واحدة فقط. في المرة القادمة تنتقل مباشرة إلى الدفع.')}</Txt>
      <Field label={t('Your name', 'اسمك')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} autoComplete="name" error={error.name} />
      <Field label={t('Phone, for the rider', 'الهاتف، للسائق')} value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} keyboardType="phone-pad" autoComplete="tel" placeholder="+961 70 000 000" error={error.phone} />
      {!byPhone && <Field label={t('E-mail, for the code', 'البريد الإلكتروني، للرمز')} value={form.email} onChangeText={(email) => setForm({ ...form, email: email.trim() })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="name@example.com" error={error.email} />}
      {/* The server asks for this before it sends a code. The texts themselves are not written yet: no link. */}
      <Txt v="caption" c="textMuted">{t('By asking for a code you accept our terms and our privacy policy.', 'بطلب الرمز فإنك توافق على شروطنا وعلى سياسة الخصوصية.')}</Txt>
      <Button title={t('Send me a code', 'أرسل لي رمزًا')} onPress={send} />
    </View>
  )
}
