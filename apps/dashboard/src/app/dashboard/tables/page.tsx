'use client'
import Link from 'next/link'
import QRCode from 'qrcode'
import { paper } from '@/lib/theme-page'
import { useEffect, useState } from 'react'
import { counted, seats, branchName, newId, tableState, whereIs, type Table, type Text } from '@/lib/api'
import { Connected } from '@/lib/connect'
import { planSource } from '@/office/plan-source'
import { useSend, usePick, useT, useWorld } from '@/lib/store'
import { stateName } from '@/orders/TableSheet'
import { Page } from '@/office/parts'
import { Button, Card, Chip, Dialog, Empty, Field, Stepper } from '@/ui'

function useQr({ url, token }: Table) {
  const text = url ?? `${location.origin}/t/${token}`
  const [src, setSrc] = useState('')
  // lint-ok: pixels of the picture, not its size on screen
  useEffect(() => { let on = true; void QRCode.toDataURL(text, { margin: 1, width: 448, errorCorrectionLevel: 'M' }).then((v) => { if (on) setSrc(v) }); return () => { on = false } }, [text])
  return src
}
export default function TablesPage() { return <Connected make={planSource}><Tables /></Connected> }
function Tables() {
  const t = useT(), w = useWorld(), [edit, setEdit] = useState<Table | null>(null), [sheet, setSheet] = useState<Table[] | null>(null)
  const next = String(Math.max(0, ...w.tables.map((x) => Number(x.number) || 0)) + 1)
  return (
    <Page intro={t('Each code opens the table page in the phone browser. Guests need no app.', 'كل رمز يفتح صفحة الطاولة في متصفح الهاتف. لا يحتاج الضيوف إلى تطبيق.')} end={<><Button icon="print" disabled={!w.tables.length} onClick={() => setSheet(w.tables)}>{t('Print all codes', 'اطبع كل الرموز')}</Button><Button tone="primary" icon="plus" onClick={() => setEdit({ id: newId(), number: next, seats: 4, token: `habibi-${next}-${newId().slice(0, 4)}` })}>{t('Add a table', 'أضف طاولة')}</Button></>}>
      {w.tables.length ? <div className="qr-grid">{w.tables.map((x) => <QrCard key={x.id} table={x} onEdit={() => setEdit(x)} onPrint={() => setSheet([x])} />)}</div> : <Empty icon="qr" title={t('No tables yet.', 'لا طاولات بعد.')} />}
      {edit && <Editor start={edit} onClose={() => setEdit(null)} />}
      {sheet && <Dialog wide title={sheet.length === 1 ? t(`Code for table ${sheet[0]?.number}`, `رمز الطاولة ${sheet[0]?.number}`) : t(`${sheet.length} codes`, counted(sheet.length, ['رمز واحد', 'رمزان', 'رموز', 'رمزًا']))} onClose={() => setSheet(null)} footer={<Button tone="primary" icon="print" onClick={() => print()}>{t('Print', 'اطبع')}</Button>}><div className="print qr-sheet">{sheet.map((x) => <Sign key={x.id} table={x} />)}</div></Dialog>}
    </Page>
  )
}
function QrCard({ table: x, onEdit, onPrint }: { table: Table; onEdit: () => void; onPrint: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), src = useQr(x), state = tableState(w, x), place = whereIs(w, x.id)
  return <Card className="qr-card"><div className="row"><h2>{t(`Table ${x.number}`, `طاولة ${x.number}`)}</h2>{state !== 'FREE' && <Chip tone="gold">{say(stateName[state])}</Chip>}</div>{src && <img src={src} alt={t(`QR code of table ${x.number}`, `رمز الطاولة ${x.number}`)} />}<p className="small muted">{place ? say(place) : t('Not on the plan yet', 'ليست على المخطط بعد')} · {t(`${x.seats} seats`, counted(x.seats, seats))}</p><div className="wrap"><Button small onClick={onEdit}>{t('Edit', 'تعديل')}</Button><Button small icon="print" onClick={onPrint}>{t('Print', 'اطبع')}</Button></div></Card>
}
/** The card that stands on the table: both languages, always. */
function Sign({ table }: { table: Table }) {
  const src = useQr(table), [en, ar] = branchName(useWorld())
  return <div className="sign" style={paper}><img className="sign-logo" src="/brand/logo.png" alt="Habibizza" />{src && <img src={src} alt="" />}<b><bdi>Table {table.number}</bdi> · <bdi lang="ar">طاولة {table.number}</bdi></b><span><bdi>{en}</bdi> · <bdi lang="ar">{ar}</bdi></span><span>Scan, choose, eat. No app needed.</span><span lang="ar" dir="rtl">امسح، اختر، وكُل. لا حاجة إلى تطبيق.</span></div>
}
function Editor({ start, onClose }: { start: Table; onClose: () => void }) {
  const t = useT(), w = useWorld(), act = useSend(), [busy, setBusy] = useState(false), [x, setX] = useState(start), [sure, setSure] = useState(false), old = w.tables.some((y) => y.id === x.id), twice = w.tables.some((y) => y.id !== x.id && y.number === x.number.trim())
  const send = async (a: Parameters<typeof act>[0], done: Text) => { setBusy(true); const ok = await act(a, done); setBusy(false); if (ok) onClose() }
  if (sure) return <Dialog title={t(`New code for table ${x.number}?`, `رمز جديد للطاولة ${x.number}؟`)} onClose={() => setSure(false)} footer={<><Button onClick={() => setSure(false)}>{t('Keep the old one', 'أبقِ القديم')}</Button><Button tone="danger" disabled={busy} onClick={() => { void send({ type: 'table.newQr', tableId: x.id }, [`Table ${x.number} has a new code. Print it now.`, `للطاولة ${x.number} رمز جديد. اطبعه الآن.`]) }}>{t('Replace the code', 'استبدل الرمز')}</Button></>}><p>{t(`The code standing on table ${x.number} stops working at once. You have to print and place the new one.`, `سيتوقف الرمز الموجود على الطاولة ${x.number} فورًا. عليك طباعة الجديد ووضعه.`)}</p></Dialog>
  return (
    <Dialog title={old ? t(`Table ${start.number}`, `طاولة ${start.number}`) : t('Add a table', 'أضف طاولة')} onClose={onClose} footer={<><Button onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button tone="primary" disabled={busy || !x.number.trim() || twice} onClick={() => { const now = w.tables.find((y) => y.id === x.id); void send({ type: 'table.save', table: { ...x, number: x.number.trim(), ...(now?.sessionId ? { sessionId: now.sessionId } : {}) } }, ['Table saved.', 'حُفظت الطاولة.']) }}>{t('Save table', 'احفظ الطاولة')}</Button></>}>
      <Field label={t('Number or name', 'الرقم أو الاسم')} maxLength={10} value={x.number} onChange={(e) => setX({ ...x, number: e.target.value })} error={twice ? t('Another table has this number.', 'هناك طاولة أخرى بهذا الرقم.') : null} />
      <div className="row between"><span className="label">{t('Seats', 'المقاعد')}</span><Stepper value={x.seats} min={1} max={20} onChange={(seats) => setX({ ...x, seats })} label={t('Seats', 'المقاعد')} /></div>
      <p className="small muted">{t('Where it stands: Floor plan.', 'مكانها: مخطط المطعم.')} <Link href="/dashboard/floor-plan">{t('Open the floor plan', 'افتح مخطط المطعم')}</Link></p>
      {old && <Button icon="qr" onClick={() => setSure(true)}>{t('Replace the QR code', 'استبدل الرمز')}</Button>}
    </Dialog>
  )
}
