import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { AddressPicker } from '../../src/me/addresses'
import { areaOf, labelOf } from '../../src/map/places'
import { SignIn } from '../../src/me/SignIn'
import { findProduct } from '../../src/menu/data'
import { ProductRow } from '../../src/menu/tiles'
import { newcomer, useApp } from '../../src/state/app'
import { useUi } from '../../src/state/ui'
import { Button, Field, Press, Toggle } from '../../src/ui/controls'
import { Icon, type IconName } from '../../src/ui/Icon'
import { Card, Mascot, Page, Sheet } from '../../src/ui/layout'
import { s, sp, sz, Txt, useColors, useTheme } from '../../src/ui/theme'

type Open = 'signin' | 'profile' | 'address' | 'favourites' | 'devices' | 'theme' | 'language' | 'delete' | null
export default function MeTab() {
  const { t, me, setMe, world, lang, say, address, news, messages } = useApp(), { setDemoOpen } = useUi(), c = useColors(), router = useRouter(), [open, setOpen] = useState<Open>(null), [form, setForm] = useState(me.contact), [sure, setSure] = useState('')
  const theme = useTheme(), themes = [['system', t('Same as my phone', 'مثل هاتفي')], ['light', t('Light', 'فاتح')], ['dark', t('Dark', 'داكن')]] as const
  const close = () => setOpen(null)
  const word = t('DELETE', 'احذف')
  const day = (ms: number) => new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long' })
  const row = (icon: IconName, title: string, text: string | undefined, onPress: () => void) => (
    <Press key={title} label={title} onPress={onPress} style={[s.row, { gap: sp.x3, minHeight: sz.button }]}><Icon name={icon} color={c.brandInk} size={24} /><View style={s.fill}><Txt v="label">{title}</Txt>{!!text && <Txt v="caption" c="textMuted" numberOfLines={2}>{text}</Txt>}</View><Icon name="chevron" color={c.textMuted} rtl={lang === 'ar'} /></Press>)
  const flip = (icon: IconName, title: string, text: string, on: boolean, onChange: (v: boolean) => void) => <View key={title} style={[s.row, { gap: sp.x3, minHeight: sz.button }]}><Icon name={icon} color={c.brandInk} size={24} /><View style={s.fill}><Txt v="label">{title}</Txt><Txt v="caption" c="textMuted">{text}</Txt></View><Toggle label={title} on={on} onChange={onChange} /></View>
  return (
    <Page title={me.signedIn && me.contact.name ? t(`Ahla, ${me.contact.name}`, `أهلًا ${me.contact.name}`) : t('Me', 'حسابي')}>
      {!me.signedIn && <Card tone="brand" style={s.row}><View style={[s.fill, { gap: sp.x3 }]}><Txt v="title" c="onBrand">{t('No account needed to look around', 'لا تحتاج حسابًا للتصفح')}</Txt><Txt c="onBrandMuted">{t('Sign in to keep your addresses and your usual.', 'سجّل الدخول لحفظ عناوينك وطلبك المعتاد.')}</Txt><Button title={t('Sign in', 'تسجيل الدخول')} onPress={() => setOpen('signin')} /></View><Mascot size={110} onDark /></Card>}
      <Card>
        {me.signedIn && row('user', t('My details', 'بياناتي'), `${me.contact.phone} · ${me.contact.email}`, () => { setForm(me.contact); setOpen('profile') })}
        {(me.signedIn || messages.length > 0) && row('bell', t('Messages', 'الرسائل'), news ? t(`${news} new`, `الجديدة: ${news}`) : t('About your orders', 'عن طلباتك'), () => router.push('/messages'))}
        {row('pin', t('Addresses', 'العناوين'), address ? `${labelOf(address.label, t)}${t(', ', '، ')}${areaOf(address.area, t)}` : t('None yet', 'لا يوجد بعد'), () => setOpen('address'))}
        {row('heart', t('Favourites', 'المفضلة'), t(`${me.favourites.length} saved`, `المحفوظة: ${me.favourites.length}`), () => setOpen('favourites'))}
        {row('table', t('In the restaurant', 'في المطعم'), t('Free tables and where things are', 'الطاولات المتاحة وأماكن الأشياء'), () => router.push('/restaurant'))}
        {row('chat', t('Help', 'المساعدة'), t('Problem with an order, call, message', 'مشكلة في طلب، اتصال، رسالة'), () => router.push('/help'))}
      </Card>
      <Card>
        {flip('crescent', t('Halal only', 'حلال فقط'), t('Hides everything with pork or alcohol, or not confirmed as halal', 'يخفي كل ما فيه خنزير أو كحول، أو لم يُؤكَّد أنه حلال'), me.halalOnly, (halalOnly) => setMe({ halalOnly }))}
        {row('globe', t('Language', 'اللغة'), lang === 'ar' ? 'العربية' : 'English', () => setOpen('language'))}
        {row(theme === 'dark' ? 'moon' : 'sun', t('Light or dark', 'فاتح أو داكن'), themes.find(([k]) => k === me.theme)?.[1] ?? '', () => setOpen('theme'))}
        {flip('info', t('Large text', 'نص كبير'), t('Bigger words everywhere', 'كلمات أكبر في كل مكان'), me.bigText, (bigText) => setMe({ bigText }))}
        {flip('bell', t('Offers', 'العروض'), t('Order updates always arrive', 'تحديثات الطلب تصل دائمًا'), me.notify.offers, (offers) => setMe({ notify: { orders: true, offers } }))}
        {flip('phone', t('Vibration', 'الاهتزاز'), t('Small taps when things land', 'نقرات خفيفة عند الحركة'), me.haptics, (haptics) => setMe({ haptics }))}
      </Card>
      {me.signedIn && <Card>
        {row('phone', t('My devices', 'أجهزتي'), [t('This phone', 'هذا الهاتف'), ...me.devices.map((d) => d.name)].join(t(', ', '، ')), () => setOpen('devices'))}
        {row('close', t('Sign out', 'تسجيل الخروج'), undefined, () => { const before = me; setMe(newcomer); say(t('Signed out', 'تم تسجيل الخروج'), () => setMe(before)) })}
        {row('bin', t('Delete my account', 'احذف حسابي'), undefined, () => { setSure(''); setOpen('delete') })}
      </Card>}
      <Button kind="quiet" icon="sliders" title={t('Demo controls', 'أدوات العرض التجريبي')} onPress={() => setDemoOpen(true)} />
      <Txt v="caption" c="textMuted" style={{ textAlign: 'center' }}>{t('Habibizza design preview. Nothing here is a real order.', 'معاينة تصميم حبيبيتزا. لا توجد طلبات حقيقية هنا.')}</Txt>

      <Sheet open={open === 'signin'} onClose={close} title={t('Sign in', 'تسجيل الدخول')}><SignIn onDone={close} /></Sheet>
      <Sheet open={open === 'profile'} onClose={close} title={t('My details', 'بياناتي')} footer={<Button title={t('Save', 'حفظ')} disabled={form.name.trim().length < 2} onPress={() => { setMe({ contact: form }); close() }} />}>
        <Field label={t('Your name', 'اسمك')} value={form.name} onChangeText={(name) => setForm({ ...form, name })} /><Field label={t('Phone, for the rider', 'الهاتف، للسائق')} value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} keyboardType="phone-pad" /><Field label={t('E-mail', 'البريد الإلكتروني')} value={form.email} onChangeText={(email) => setForm({ ...form, email })} keyboardType="email-address" autoCapitalize="none" />
      </Sheet>
      <AddressPicker open={open === 'address'} onClose={close} />
      <Sheet open={open === 'favourites'} onClose={close} title={t('Favourites', 'المفضلة')}>{me.favourites.length ? me.favourites.map((id) => { const p = findProduct(world, id); return p && <ProductRow key={id} product={p} onOpen={close} /> }) : <Txt c="textMuted">{t('Tap the heart on a pizza and it waits here.', 'اضغط القلب على أي بيتزا وستنتظرك هنا.')}</Txt>}</Sheet>
      <Sheet open={open === 'devices'} onClose={close} title={t('My devices', 'أجهزتي')}><View style={[s.row, { gap: sp.x3 }]}><Icon name="phone" color={c.brandInk} /><View style={s.fill}><Txt v="label">{t('This phone', 'هذا الهاتف')}</Txt><Txt v="caption" c="textMuted">{t('Signed in now', 'مسجّل الدخول الآن')}</Txt></View></View>
        {me.devices.map((d) => <View key={d.id} style={[s.wrap, s.between, { gap: sp.x2 }]}><View style={{ flexShrink: 1 }}><Txt v="label">{d.name}</Txt><Txt v="caption" c="textMuted">{t(`Last used ${day(d.usedAt)}`, `آخر استخدام ${day(d.usedAt)}`)}</Txt></View><Button kind="quiet" style={{ minHeight: sz.touch }} title={t('Sign out', 'تسجيل الخروج')} label={t(`Sign out on ${d.name}`, `تسجيل الخروج من ${d.name}`)} onPress={() => { setMe((m) => ({ devices: m.devices.filter((x) => x.id !== d.id) })); say(t(`Signed out on ${d.name}`, `تم تسجيل الخروج من ${d.name}`)) }} /></View>)}
        <Txt c="textMuted">{me.devices.length ? t('Is one of them not yours? Sign it out.', 'أحدها ليس لك؟ سجّل خروجه.') : t('When you sign in somewhere else, you can close it from here.', 'عند تسجيل الدخول من جهاز آخر، يمكنك إغلاقه من هنا.')}</Txt></Sheet>
      <Sheet open={open === 'theme'} onClose={close} title={t('Light or dark', 'فاتح أو داكن')}>{themes.map(([k, name]) => <Press key={k} role="radio" checked={me.theme === k} label={name} onPress={() => { setMe({ theme: k }); close() }} style={[s.between, { minHeight: sz.button }]}><Txt v="label">{name}</Txt>{me.theme === k && <Icon name="check" color={c.brandInk} size={24} />}</Press>)}</Sheet>
      <Sheet open={open === 'language'} onClose={close} title={t('Language', 'اللغة')}>{([['en', 'English'], ['ar', 'العربية']] as const).map(([k, name]) => <Press key={k} role="radio" checked={lang === k} label={name} onPress={() => { setMe({ lang: k }); close() }} style={[s.between, { minHeight: sz.button }]}><Txt v="title">{name}</Txt>{lang === k && <Icon name="check" color={c.brandInk} size={24} />}</Press>)}</Sheet>
      <Sheet open={open === 'delete'} onClose={close} title={t('Delete my account', 'احذف حسابي')} footer={<Button kind="danger" title={t('Delete it for good', 'احذفه نهائيًا')} disabled={sure.trim() !== word} onPress={() => { setMe(newcomer); close() }} />}>
        <Txt>{t('Your name, phone, e-mail, addresses and favourites are removed. Past orders stay in the books without your name, because the law asks for it. This cannot be undone.', 'يُحذف اسمك وهاتفك وبريدك وعناوينك ومفضلتك. تبقى الطلبات السابقة في السجلات بلا اسمك لأن القانون يطلب ذلك. لا يمكن التراجع.')}</Txt>
        <Field label={t(`Type ${word} to confirm`, `اكتب ${word} للتأكيد`)} value={sure} onChangeText={setSure} autoCapitalize="characters" />
      </Sheet>
    </Page>
  )
}
