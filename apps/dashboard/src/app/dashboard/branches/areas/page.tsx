'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { Schemas } from '@hbz/contracts'
import { ApiError } from '@hbz/contracts/src/client'
import { newId, type Point, type Text } from '@/lib/api'
import { Connected, refusal } from '@/lib/connect'
import { toMinor } from '@/lib/format'
import { usePlaces } from '@/lib/places'
import { fromServer } from '@/lib/server'
import { askWho, staffApi as api } from '@/lib/staff'
import { useBusy, useT } from '@/lib/store'
import { crosses, fromZones, ringAround, toZones, wrongIn, type Area } from '@/office/areas'
import { ListState } from '@/office/ListState'
import { Page } from '@/office/parts'
import { branchesSource } from '@/office/settings-source'
import { useList } from '@/office/use-list'
import { Avatar, Button, Card, cx, Empty, Field, Icon, IconButton, Money } from '@/ui'
import { AreaMap } from '@/ui/AreaMap'
import { toast } from '@/ui/toast'
import './areas.css'

type Place = Schemas['StaffBranch']
export default function AreasPage() {
  const t = useT()
  return fromServer ? <Connected make={branchesSource}><Here /></Connected> : <Empty icon="pin" title={t('The example delivers in a circle.', 'المطعم التجريبي يوصل ضمن دائرة.')} />
}
function Here() { const { here } = usePlaces(); return here ? <Load key={here.branch.id} place={here} /> : null }
function Load({ place }: { place: Place }) {
  const list = useList((_, signal) => api.get('/staff/branches/{id}/zones', { path: { id: place.branch.id }, signal }))
  return list.items ? <Areas place={place} zones={list.items} again={list.again} /> : <ListState list={list} icon="pin" none="">{null}</ListState>
}

function Areas({ place: { branch: b }, zones, again }: { place: Place; zones: Schemas['ZoneList']['items']; again: () => Promise<void> }) {
  const t = useT(), [busy, run] = useBusy(), saved = fromZones(zones), [mine, setMine] = useState<Area[]>(), areas = mine ?? saved, [key, setKey] = useState<string>(), [corner, setCorner] = useState<number>(), [tried, setTried] = useState(false)
  const picked = areas.find((a) => a.key === key), crossed = areas.filter((a) => crosses(a.corners)), wrong = [...areas.filter((a) => wrongIn(a).size), ...crossed], dirty = !!mine && JSON.stringify(toZones(mine)) !== JSON.stringify(toZones(saved)), shop: Point = b, name: Text = [b.name, b.nameAr ?? b.name]
  useEffect(() => { if (!dirty) return; const ask = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', ask); return () => removeEventListener('beforeunload', ask) }, [dirty])
  const pick = (k?: string) => { setKey(k); setCorner(undefined) }
  const set = (x: Partial<Area>) => setMine(areas.map((a) => (a.key === key ? { ...a, ...x } : a)))
  const add = () => {
    const last = areas.at(-1), a: Area = { key: newId(), name: '', corners: ringAround(shop, Math.min(20, 2 * (areas.length + 1))), fee: last?.fee ?? (b.deliveryFeeMinor / 100).toFixed(2), least: last?.least ?? (b.minOrderMinor / 100).toFixed(2), freeFrom: '', from: last?.from ?? String(b.prepMinutes + 12), to: last?.to ?? String(b.prepMinutes + 22) }
    setMine([...areas, a]); pick(a.key); setTried(false)
  }
  const swap = (i: number) => { const next = [...areas], [a] = next.splice(i, 1); if (a) { next.splice(i - 1, 0, a); setMine(next) } }
  const save = () => run(async () => {
    setTried(true)
    if (wrong[0]) { pick(wrong[0].key); return }
    try { await api.put('/staff/branches/{id}/zones', { path: { id: b.id }, body: { items: toZones(areas) } }) } catch (e) {
      if (e instanceof ApiError && e.status === 401) void askWho()
      toast({ text: refusal(e), tone: 'bad' })
      return
    }
    // With the ids of the server, so that the next change belongs to the same areas.
    await again()
    setMine(undefined); setTried(false); pick()
    toast({ text: areas.length ? ['The areas count from now on.', 'المناطق سارية من الآن.'] : [`${b.name} delivers in a circle again.`, `عاد ${name[1]} إلى التوصيل ضمن دائرة.`], tone: 'good' })
  })
  const bad = picked && wrongIn(picked), money = t('Type an amount', 'أدخل مبلغًا'), minutes = t('Between 1 and 600', 'بين 1 و600')
  return (
    <Page intro={t(`Where ${name[0]} delivers, and what it costs there. Guests outside every area can still pick up.`, `أين يوصل ${name[1]} وبكم. من هم خارج كل المناطق يمكنهم الاستلام.`)} end={<><Link className="btn btn-quiet" href="/dashboard/branches"><span>{t('All branches', 'كل الفروع')}</span></Link><Button tone="primary" icon="plus" disabled={busy || areas.length >= 50} onClick={add}>{t('Add an area', 'أضف منطقة')}</Button></>}>
      <div className="split">
        <div className="stack-s">
          <AreaMap shop={shop} km={b.deliveryKm} shapes={areas.map((a) => ({ key: a.key, corners: a.corners, wrong: crossed.includes(a) }))} picked={key} corner={corner} onPick={pick} onCorner={setCorner} onChange={(corners) => set({ corners })} label={t('Delivery areas', 'مناطق التوصيل')} />
          {crossed[0] && <p className="note note-warn" role="alert"><Icon name="alert" /><span>{t(`The line of ${crossed[0].name.trim() || 'this area'} crosses itself. Pull the corners apart.`, `خط ${crossed[0].name.trim() || 'هذه المنطقة'} يتقاطع مع نفسه. باعد بين الزوايا.`)}</span></p>}
          {picked ? <div className="wrap"><p className="small muted grow">{t('Pull the big dots. Tap a small dot for one more corner.', 'اسحب النقاط الكبيرة. اضغط نقطة صغيرة لإضافة زاوية.')}</p><Button small icon="minus" disabled={corner === undefined || picked.corners.length <= 3} onClick={() => { set({ corners: picked.corners.filter((_, i) => i !== corner) }); setCorner(undefined) }}>{t('Remove this corner', 'احذف هذه الزاوية')}</Button></div>
            : <p className="small muted">{areas.length ? t('Tap an area to change it.', 'اضغط منطقة لتعديلها.') : t('The dashed circle is what counts now.', 'الدائرة المتقطعة هي السارية الآن.')}</p>}
        </div>
        <div className="stack">
          {areas.length ? <Card title={t('Areas', 'المناطق')}>
            <ol className="area-list">{areas.map((a, i) => <li key={a.key}>
              <button type="button" className={cx('person', a.key === key && 'is-on')} aria-pressed={a.key === key} onClick={() => pick(a.key === key ? undefined : a.key)}><Avatar name={String(i + 1)} color={i} /><span><b><bdi>{a.name.trim() || t('No name yet', 'بلا اسم بعد')}</bdi></b><small>{toMinor(a.fee) === null ? '–' : <Money minor={toMinor(a.fee) ?? 0} />} · <bdi dir="ltr">{a.from}–{a.to}</bdi> {t('min', 'د')}</small></span>{(crossed.includes(a) || (tried && wrongIn(a).size > 0)) && <Icon name="alert" />}</button>
              <IconButton icon="up" label={t(`Move ${a.name || i + 1} up`, `ارفع ${a.name || i + 1}`)} disabled={!i} onClick={() => swap(i)} />
            </li>)}</ol>
            {areas.length > 1 && <p className="field-hint">{t('Where two areas overlap, the higher one in this list counts.', 'حيث تتداخل منطقتان، تُحتسب الأعلى في هذه القائمة.')}</p>}
          </Card> : <Card title={t('One circle for all', 'دائرة واحدة للجميع')}><p>{t(`Without drawn areas, ${name[0]} delivers up to ${b.deliveryKm} km for one fee. You change both under Settings.`, `من دون مناطق مرسومة، يوصل ${name[1]} حتى ${b.deliveryKm} كم برسم واحد. تغيّرهما من الإعدادات.`)}</p><p className="muted">{t('Draw areas when some places cost more, take longer, or lie behind a road you do not cross.', 'ارسم مناطق حين تكلف بعض الأماكن أكثر، أو تحتاج وقتًا أطول، أو تقع خلف طريق لا تعبرونه.')}</p></Card>}
          {picked && bad && <Card key={picked.key} title={t('This area', 'هذه المنطقة')} end={<Button small tone="danger" icon="x" onClick={() => { setMine(areas.filter((a) => a.key !== picked.key)); pick() }}>{t('Remove', 'احذف')}</Button>}>
            <Field label={t('Name', 'الاسم')} dir="auto" maxLength={80} value={picked.name} error={tried && bad.has('name') ? t('Give it a name', 'أعطها اسمًا') : null} hint={t('Only the team sees it.', 'يراه الفريق فقط.')} onChange={(e) => set({ name: e.target.value })} />
            <div className="two"><Field label={t('Delivery fee', 'رسم التوصيل')} dir="ltr" inputMode="decimal" suffix="$" value={picked.fee} error={bad.has('fee') ? money : null} onChange={(e) => set({ fee: e.target.value })} /><Field label={t('Smallest order', 'أقل طلب')} dir="ltr" inputMode="decimal" suffix="$" value={picked.least} error={bad.has('least') ? money : null} onChange={(e) => set({ least: e.target.value })} /></div>
            <Field label={t('Free from', 'مجاني ابتداءً من')} dir="ltr" inputMode="decimal" suffix="$" value={picked.freeFrom} error={bad.has('freeFrom') ? money : null} hint={t('Leave it empty when delivery is never free.', 'اتركه فارغًا إن لم يكن التوصيل مجانيًا أبدًا.')} onChange={(e) => set({ freeFrom: e.target.value })} />
            <div className="two"><Field label={t('Takes at least', 'يستغرق على الأقل')} dir="ltr" inputMode="numeric" suffix={t('min', 'د')} value={picked.from} error={bad.has('from') ? minutes : null} onChange={(e) => set({ from: e.target.value })} /><Field label={t('At most', 'على الأكثر')} dir="ltr" inputMode="numeric" suffix={t('min', 'د')} value={picked.to} error={bad.has('to') ? t('Not less than the first', 'ليس أقل من الأول') : null} onChange={(e) => set({ to: e.target.value })} /></div>
          </Card>}
        </div>
      </div>
      {dirty && <div className="savebar" role="status"><span className="grow">{t('Not saved yet. Guests still see the old areas.', 'لم تُحفظ بعد. ما زال الضيوف يرون المناطق القديمة.')}</span><Button onClick={() => { setMine(undefined); setTried(false); pick() }}>{t('Undo', 'تراجع')}</Button><Button tone="ember" disabled={busy || crossed.length > 0} onClick={save}>{t('Save', 'حفظ')}</Button></div>}
    </Page>
  )
}
