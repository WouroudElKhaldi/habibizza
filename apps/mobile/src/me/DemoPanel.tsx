import { Accelerometer } from 'expo-sensors'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { Platform, View } from 'react-native'
import { ingredient, type Demo } from '@hbz/fixtures'
import { newcomer, useApp } from '../state/app'
import { useUi } from '../state/ui'
import { Button, Press, Toggle } from '../ui/controls'
import { Sheet } from '../ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'

/** Forces every state of the design. Opens with three taps on the logo, a shake, or the button on "Me". Phase 14 removes it. */
export function DemoPanel() {
  const { t, world, dispatch, me, setMe, say, startAgain } = useApp(), { demoOpen, setDemoOpen } = useUi(), router = useRouter(), d = world.demo
  const set = (patch: Partial<Demo>) => { dispatch({ type: 'demo.set', patch }) }
  useEffect(() => {
    if (Platform.OS === 'web') return
    Accelerometer.setUpdateInterval(150)
    const sub = Accelerometer.addListener(({ x, y, z }) => { if (Math.hypot(x, y, z) > 2.6) setDemoOpen(true) })
    return () => sub.remove()
  }, [setDemoOpen])
  const manager = world.staff.find((x) => x.title === 'Manager')?.id ?? '', close = () => setDemoOpen(false)
  return (
    <Sheet open={demoOpen} onClose={close} title={t('Demo controls', 'أدوات العرض')} tall>
      <Txt c="textMuted">{t('Every screen of the design, on demand. The real app will not have this.', 'كل شاشات التصميم عند الطلب. لن يوجد هذا في التطبيق الحقيقي.')}</Txt>
      <Choice label={t('Screens show', 'الشاشات تعرض')} value={d.screen} onChange={(screen) => { set({ screen }); if (screen !== 'normal') { close(); router.navigate('/') } }} options={[['normal', t('Normal', 'عادي')], ['loading', t('Loading', 'تحميل')], ['empty', t('Empty', 'فارغ')], ['offline', t('Offline', 'بلا إنترنت')], ['error', t('Error', 'خطأ')], ['soldout', t('Sold out', 'نفد')], ['closed', t('Closed', 'مغلق')]]} />
      <Choice label={t('Whish answers', 'رد ويش')} value={d.payment} onChange={(payment) => set({ payment })} options={[['paid', t('Paid', 'مدفوع')], ['failed', t('Failed', 'فشل')], ['slow', t('Slow', 'بطيء')], ['unknown', t('No answer', 'بلا رد')]]} />
      <Choice label={t('Kitchen', 'المطبخ')} value={d.kitchen} onChange={(kitchen) => set({ kitchen })} options={[['AUTO', t('Cooks by itself', 'يعمل وحده')], ['STAFF', t('Waits for the dashboard', 'ينتظر لوحة الموظفين')]]} />
      <Choice label={t('Speed', 'السرعة')} value={String(d.speed) as '1' | '5' | '20'} onChange={(v) => set({ speed: Number(v) as Demo['speed'] })} options={[['1', t('Real time', 'وقت حقيقي')], ['5', '5×'], ['20', '20×']]} />
      <Line title={t('The kitchen runs late', 'المطبخ متأخر')} on={d.late} onChange={(late) => set({ late })} />
      <Line title={t('Reject the next order', 'ارفض الطلب التالي')} on={d.rejectNext} onChange={(rejectNext) => set({ rejectNext })} />
      <Line title={t('Mushrooms are sold out', 'نفد الفطر')} on={world.soldOut.includes('mushrooms')} onChange={(off) => { dispatch({ type: 'stock.set', by: manager, key: 'mushrooms', off }); say(ingredient('mushrooms')[me.lang === 'ar' ? 'nameAr' : 'name'] + (off ? ' ✕' : ' ✓')) }} />
      <Choice label={t('Language', 'اللغة')} value={me.lang} onChange={(lang) => setMe({ lang })} options={[['en', 'English'], ['ar', 'العربية']]} />
      <Line title={t('Large text', 'نص كبير')} on={me.bigText} onChange={(bigText) => setMe({ bigText })} />
      <View style={{ gap: sp.x2 }}>
        <Button kind="quiet" title={t('Become a new customer', 'كن زبونًا جديدًا')} onPress={() => { setMe(newcomer); close(); router.navigate('/') }} />
        <Button kind="quiet" title={t('Play the opening again', 'أعد عرض البداية')} onPress={() => { setMe({ splashOn: '' }); close(); if (Platform.OS === 'web') setTimeout(() => { window.location.assign(window.location.pathname.replace(/[^/]*$/, '')) }, 200); else say(t('Close and open the app.', 'أغلق التطبيق وافتحه.')) }} />
        <Button kind="danger" title={t('Reset the whole demo', 'أعد ضبط العرض كله')} onPress={() => { startAgain(); close(); router.navigate('/') }} />
      </View>
    </Sheet>
  )
}
function Line({ title, on, onChange }: { title: string; on: boolean; onChange: (v: boolean) => void }) { return <View style={s.between}><Txt v="label" style={s.fill}>{title}</Txt><Toggle label={title} on={on} onChange={onChange} /></View> }
function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  const c = useColors()
  return <View style={{ gap: sp.x2 }}><Txt v="label">{label}</Txt><View accessibilityRole="radiogroup" accessibilityLabel={label} style={[s.wrap, { gap: sp.x2 }]}>{options.map(([v, text]) => <Press key={v} role="radio" checked={v === value} label={text} onPress={() => onChange(v)} style={[s.center, { minHeight: sz.touch, paddingHorizontal: sp.x4, borderRadius: rad.md, backgroundColor: v === value ? c.brand : c.peach }]}><Txt v="label" c={v === value ? 'onBrand' : 'text'}>{text}</Txt></Press>)}</View></View>
}
