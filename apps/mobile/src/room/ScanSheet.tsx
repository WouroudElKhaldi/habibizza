import { useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useApp } from '../state/app'
import { Button, Field } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'
import { tableOf, type At } from './code'
import { Scanner, type NoCamera } from './Scanner'

/** The camera runs only while this sheet is open. Typing the number always works too. */
export function ScanSheet({ open, onClose, onTable }: { open: boolean; onClose: () => void; onTable: (at: At) => void }) {
  const { t } = useApp()
  return <Sheet open={open} onClose={onClose} title={t('Scan the code', 'امسح الرمز')}>{open && <Scan onTable={onTable} />}</Sheet>
}
function Scan({ onTable }: { onTable: (at: At) => void }) {
  const { t, all, visit } = useApp(), c = useColors(), [state, setState] = useState<'asking' | 'on' | NoCamera>('asking'), [wrong, setWrong] = useState(false), [typed, setTyped] = useState(''), [bad, setBad] = useState(false), done = useRef(false)
  const found = (text: string) => { if (done.current) return true; const at = tableOf(all, text, visit.branch); if (!at) return false; done.current = true; onTable(at); return true }
  const use = () => { if (!found(typed)) setBad(true) }
  const off = state === 'refused' || state === 'missing'
  return <>
    {off ? <View accessibilityLiveRegion="polite" style={[s.row, { gap: sp.x3, padding: sp.x4, borderRadius: rad.md, backgroundColor: c.warningSoft }]}><Icon name="warning" color={c.warning} /><Txt style={s.fill}>{state === 'refused' ? t('The camera is not allowed. Allow it in the settings of your phone or browser, or type the number of your table.', 'الكاميرا غير مسموح بها. اسمح بها في إعدادات هاتفك أو متصفحك، أو اكتب رقم طاولتك.') : t('There is no camera we can use here. Type the number of your table instead.', 'لا توجد كاميرا يمكننا استخدامها هنا. اكتب رقم طاولتك بدلًا من ذلك.')}</Txt></View>
      : <View style={[s.center, { height: sz.heroM, borderRadius: rad.lg, overflow: 'hidden', backgroundColor: c.nightBg }]}>
        <View style={s.abs}><Scanner onReady={() => setState('on')} onTrouble={setState} onText={(text) => setWrong(!found(text))} /></View>
        {state === 'on' ? <View pointerEvents="none" style={{ height: '70%', aspectRatio: 1, borderWidth: 3, borderColor: c.gold, borderRadius: rad.lg }} /> : <ActivityIndicator color={c.gold} />}
      </View>}
    {!off && <View accessibilityLiveRegion="polite"><Txt c={wrong ? 'danger' : 'textMuted'} style={{ textAlign: 'center' }}>{wrong ? t('This code is not from one of our tables.', 'هذا الرمز ليس من إحدى طاولاتنا.') : state === 'on' ? t('Hold the code on your table inside the frame.', 'ضع الرمز الموجود على طاولتك داخل الإطار.') : t('Allow the camera, so it can read the code. No picture is kept.', 'اسمح بالكاميرا لتقرأ الرمز. لا نحتفظ بأي صورة.')}</Txt></View>}
    <Field label={t('Or type the number of your table', 'أو اكتب رقم طاولتك')} value={typed} onChangeText={(v) => { setTyped(v); setBad(false) }} onSubmitEditing={use} autoCorrect={false} autoCapitalize="none" returnKeyType="go" error={bad ? t('We do not know this table here.', 'لا نعرف هذه الطاولة هنا.') : undefined} />
    <Button kind="dark" title={t('Go to this table', 'اذهب إلى هذه الطاولة')} disabled={!typed.trim()} onPress={use} />
  </>
}
