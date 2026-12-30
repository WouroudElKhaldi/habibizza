'use client'
import { useEffect, useState, type FormEvent } from 'react'
import QRCode from 'qrcode'
import type { Schemas } from '@hbz/contracts'
import type { ScreenKey, Text } from '@/lib/api'
import { usePlaces } from '@/lib/places'
import { fromServer } from '@/lib/server'
import { signInError, signOut, staffApi } from '@/lib/staff'
import { useLang, usePick, useT } from '@/lib/store'
import { setTablet, tabletLink, tabletToken } from '@/lib/tablet'
import { Page } from '@/office/parts'
import { useFirstField, useSend } from '@/signin/SignIn'
import { Button, Card, Dialog, Empty, Field, Segmented, Skeleton } from '@/ui'

type Tablet = Schemas['Device']
const screens: [ScreenKey, Text][] = [['CASHIER', ['Till', 'الصندوق']], ['WAITER', ['Tables', 'الطاولات']], ['KITCHEN', ['Kitchen', 'المطبخ']], ['ORDER_BOARD', ['Online orders', 'طلبات الإنترنت']]]

/** Tablets of the restaurant: whoever stands at one signs in with a name and six digits. */
export default function TabletsPage() {
  const t = useT()
  return fromServer ? <Tablets /> : <Empty icon="mobile" title={t('The example has no tablets.', 'لا أجهزة في المطعم التجريبي.')} />
}
function Tablets() {
  const t = useT(), say = usePick(), [lang] = useLang(), [list, setList] = useState<Tablet[]>(), [failed, setFailed] = useState<Text>(), [turn, setTurn] = useState(0), [add, setAdd] = useState(false), [gone, setGone] = useState<Tablet>(), remove = useSend()
  useEffect(() => { let on = true; staffApi.get('/staff/devices').then((x) => { if (on) { setList(x.items); setFailed(undefined) } }, (e: unknown) => { if (on) setFailed(signInError(e)) }); return () => { on = false } }, [turn])
  const again = () => setTurn((x) => x + 1), when = (iso: string | null) => (iso ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) : t('Not yet', 'ليس بعد'))
  return (
    <Page intro={t('On these tablets a name and a PIN of six digits are enough. They lock after five minutes without a touch, except in the kitchen.', 'على هذه الأجهزة يكفي الاسم ورمز من ستة أرقام. تُقفل بعد خمس دقائق دون لمس، إلا في المطبخ.')} end={<Button tone="primary" icon="plus" onClick={() => setAdd(true)}>{t('Add a tablet', 'أضف جهازًا')}</Button>}>
      <Card>{failed ? <div className="stack" role="alert"><p>{say(failed)}</p><Button icon="undo" onClick={again}>{t('Try again', 'حاول مجددًا')}</Button></div> : !list ? <Skeleton rows={3} /> : !list.length ? <Empty icon="mobile" title={t('No tablets yet.', 'لا أجهزة بعد.')} /> : (
        <div className="table-wrap"><table><thead><tr><th>{t('Name', 'الاسم')}</th><th>{t('For', 'لأجل')}</th><th>{t('Last used', 'آخر استخدام')}</th><th /></tr></thead><tbody>{list.map((d) => <tr key={d.id}><td><b className="label">{d.name}</b></td><td>{say(screens.find(([k]) => k === d.screen)?.[1] ?? ['Office', 'الإدارة'])}</td><td>{when(d.lastSeenAt)}</td><td className="end"><Button tone="danger" small onClick={() => setGone(d)}>{t('Remove', 'إزالة')}</Button></td></tr>)}</tbody></table></div>
      )}</Card>
      {add && <Add onClose={() => { setAdd(false); again() }} />}
      {gone && <Dialog title={t(`Remove ${gone.name}?`, `إزالة ${gone.name}؟`)} sub={t('Whoever works on it is signed out at once. To use it again, add it again.', 'يُسجَّل خروج من يعمل عليه فورًا. لاستخدامه مجددًا أضفه من جديد.')} onClose={() => setGone(undefined)} footer={<><Button onClick={() => setGone(undefined)}>{t('Keep it', 'أبقه')}</Button><Button tone="danger" disabled={remove.busy} onClick={() => void remove.send(async () => { await staffApi.delete('/staff/devices/{id}', { path: { id: gone.id } }); setGone(undefined); again() })}>{t('Remove', 'إزالة')}</Button></>}>{remove.error && <p role="alert">{say(remove.error)}</p>}</Dialog>}
    </Page>
  )
}

function Add({ onClose }: { onClose: () => void }) {
  const t = useT(), say = usePick(), { places, here } = usePlaces(), { busy, error, send } = useSend(), [name, setName] = useState(''), [screen, setScreen] = useState<ScreenKey>('CASHIER'), [at, setAt] = useState<string>(), [made, setMade] = useState<string>(), [svg, setSvg] = useState('')
  useFirstField()
  const branchId = at ?? here?.branch.id
  const save = (e: FormEvent) => { e.preventDefault(); if (branchId) void send(async () => { const { pairingCode } = await staffApi.post('/staff/devices', { body: { name: name.trim(), screen, branchId } }); setSvg(await QRCode.toString(tabletLink(location.origin, pairingCode), { type: 'svg', margin: 2 })); setMade(pairingCode) }) }
  if (made) return (
    <Dialog title={t('Now connect the tablet', 'اربط الجهاز الآن')} sub={t('Scan this with the camera of the tablet. We show it only once.', 'امسح هذا بكاميرا الجهاز. نعرضه مرة واحدة فقط.')} onClose={onClose} footer={<Button onClick={onClose}>{t('Done', 'تم')}</Button>}>
      <div className="stack"><div className="door-secret"><img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={t('Code for the tablet', 'رمز الجهاز')} /></div>
        <Button wide icon="mobile" disabled={busy} onClick={() => void send(async () => { const old = tabletToken(); setTablet(made); try { await signOut() } catch (e) { setTablet(old); throw e } })}>{tabletToken() ? t('Use it on this device instead', 'استخدمه على هذا الجهاز بدلًا من ذلك') : t('This device is the tablet', 'هذا الجهاز هو اللوحي')}</Button>
        {error && <p role="alert">{say(error)}</p>}</div>
    </Dialog>
  )
  return (
    <Dialog title={t('Add a tablet', 'أضف جهازًا')} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label={t('Name', 'الاسم')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required hint={t('For example: Tablet at the bar', 'مثال: جهاز البار')} error={error && say(error)} />
        <fieldset><legend>{t('For', 'لأجل')}</legend><Segmented label={t('For', 'لأجل')} value={screen} onChange={setScreen} options={screens.map(([value, l]) => ({ value, label: say(l) }))} /></fieldset>
        {places.length > 1 && branchId && <fieldset><legend>{t('Branch', 'الفرع')}</legend><Segmented label={t('Branch', 'الفرع')} value={branchId} onChange={setAt} options={places.map((p) => ({ value: p.branch.id, label: say([p.branch.name, p.branch.nameAr ?? p.branch.name]) }))} /></fieldset>}
        <Button type="submit" tone="primary" wide disabled={busy || !name.trim() || !branchId}>{busy ? t('One moment', 'لحظة') : t('Continue', 'متابعة')}</Button>
      </form>
    </Dialog>
  )
}
