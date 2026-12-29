import { useMemo, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { guestFloors, nameOf, placesToFind, spotOfTable, tablesByPlace, whereIs, type Spot, type Table } from '@hbz/fixtures'
import { useApp } from '../state/app'
import { Button, Pill, Press } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { Card, Sheet, useToTop } from '../ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'
import { BranchRow } from '../branch/BranchRow'
import { RoomMap, type Focus } from './RoomMap'
import { nextOf, seatsText } from './view'

/** The restaurant for a guest: which tables are free and where things are. It never shows who sits where. */
export function Room() {
  const { visit } = useApp()
  // Another restaurant is another plan: begin again.
  return <><Card><BranchRow /></Card><Plan key={visit.branch} /></>
}
function Plan() {
  const { visit: world, t, lang, me } = useApp(), c = useColors(), win = useWindowDimensions(), toTop = useToTop(), i = lang === 'ar' ? 1 : 0
  // Only the plan as guests may see it is used on this page, also for the names of places in the list.
  const seen = useMemo(() => ({ plan: { ...world.plan, floors: guestFloors(world.plan) }, tables: world.tables }), [world.plan, world.tables]), floors = seen.plan.floors
  const [at, setAt] = useState(0), [focus, setFocus] = useState<Focus>(), [open, setOpen] = useState<string | null>(null), [last, setLast] = useState<Table>()
  const n = Math.min(at, floors.length - 1), floor = floors[n], all = useMemo(() => placesToFind(floors), [floors]), near = useMemo(() => placesToFind(floors, n), [floors, n])
  const free = world.tables.filter((x) => !x.sessionId).length, groups = useMemo(() => tablesByPlace(seen), [seen])
  const tableName = (x: Table) => t(`Table ${x.number}`, `طاولة ${x.number}`), state = (x: Table) => (x.sessionId ? t('Taken', 'مشغولة') : t('Free', 'متاحة'))
  const show = (spot: Spot) => { const on = floors.findIndex((f) => f.spots.some((x) => x.id === spot.id)); if (on >= 0) setAt(on); setFocus((f) => ({ id: spot.id, n: (f?.n ?? 0) + 1 })) }
  const sit = (id: string) => { setLast(world.tables.find((x) => x.id === id)); setOpen(id) }
  const wanted = focus && floor?.spots.find((x) => x.id === focus.id), wantedTable = wanted?.tableId ? world.tables.find((x) => x.id === wanted.tableId) : undefined
  // While the sheet closes it still shows the table that it was about.
  const chosen = world.tables.find((x) => x.id === open) ?? last, place = chosen && whereIs(seen, chosen.id), spot = chosen && spotOfTable(seen.plan, chosen.id)?.spot
  if (!floor) return null
  const swatch = (taken: boolean) => <View style={{ width: sp.x4, height: sp.x4, borderRadius: rad.full, borderWidth: 2, borderColor: taken ? c.textMuted : c.brandInk, backgroundColor: taken ? c.textMuted : c.surfaceRaised }} />
  return (<>
    <View style={[s.wrap, { columnGap: sp.x4, rowGap: sp.x1, alignItems: 'center' }]}>
      <Txt v="label">{t(`${free} of ${world.tables.length} tables are free now`, `الطاولات المتاحة الآن: ${free} من ${world.tables.length}`)}</Txt>
      {[false, true].map((x) => <View key={String(x)} style={[s.row, { gap: sp.x2 }]}>{swatch(x)}<Txt v="caption" c="textMuted">{x ? t('Taken', 'مشغولة') : t('Free', 'متاحة')}</Txt></View>)}
    </View>
    {floors.length > 1 && <View style={[s.wrap, { columnGap: sp.x2 }]}>{floors.map((f, k) => <Pill key={f.id} title={f.name[i]} on={k === n} onPress={() => { setAt(k); setFocus((x) => x && { ...x, id: '' }) }} />)}</View>}
    <RoomMap floor={floor} height={Math.round(Math.max(260, Math.min(460, win.height * 0.46)))} focus={focus} table={(id) => { const x = world.tables.find((q) => q.id === id); return x && { number: x.number, seats: x.seats, taken: !!x.sessionId } }} onPick={(o) => (o.tableId ? sit(o.tableId) : show(o))}>
    <View accessibilityLiveRegion="polite" style={[s.row, { gap: sp.x2 }]}><Icon name={wanted ? 'pin' : 'info'} color={wanted ? c.tomatoInk : c.textMuted} /><Txt c={wanted ? 'text' : 'textMuted'} style={s.fill}>{wanted ? `${wantedTable ? tableName(wantedTable) : nameOf(wanted)[i]}${t(', ', '، ')}${floor.name[i]}` : t('Move the plan with your finger. Tap a table or a place.', 'حرّك المخطط بإصبعك. اضغط على طاولة أو مكان.')}</Txt></View>
    </RoomMap>
    {near.length > 0 && <View style={{ gap: sp.x1 }}>
      <Txt v="title" accessibilityRole="header">{t('Find', 'أين أجد؟')}</Txt>
      <View style={[s.wrap, { columnGap: sp.x2 }]}>{near.map((e) => { const steady = all.find((x) => x.name[0] === e.name[0])?.spots ?? e.spots; return <Pill key={e.name[0]} title={e.name[i]} on={steady.some((x) => x.spot.id === wanted?.id)} onPress={() => { const to = nextOf(e.spots, steady, focus?.id); if (to) { show(to.spot); toTop() } }} /> })}</View>
    </View>}
    {groups.map((g, k) => (
      <View key={`${k} ${g.place?.[0] ?? ''}`} style={{ gap: sp.x2 }}>
        <Txt v="title" accessibilityRole="header">{g.place?.[i] ?? t('Other tables', 'طاولات أخرى')}</Txt>
        <View style={[s.wrap, { gap: sp.x2 }]}>{g.tables.map((x) => (
          <View key={x.id} style={{ flexGrow: 1, flexBasis: me.bigText ? '100%' : '46%' }}>
            <Press label={`${tableName(x)}${t(', ', '، ')}${seatsText(x.seats, t)}${t(', ', '، ')}${state(x)}`} onPress={() => sit(x.id)} style={[s.row, { gap: sp.x3, minHeight: sz.input, paddingHorizontal: sp.x3, paddingVertical: sp.x2, borderRadius: rad.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised }]}>
              {swatch(!!x.sessionId)}<View style={s.fill}><Txt v="label">{tableName(x)}</Txt><Txt v="caption" c="textMuted">{seatsText(x.seats, t)} · {state(x)}</Txt></View>
            </Press>
          </View>))}</View>
      </View>))}
    <Sheet open={!!open} onClose={() => setOpen(null)} title={chosen ? tableName(chosen) : ''} footer={spot && <Button kind="dark" icon="pin" title={t('Show it on the plan', 'أظهرها على المخطط')} onPress={() => { setOpen(null); show(spot); toTop() }} />}>
      {chosen && <>
        <View style={[s.row, { gap: sp.x2 }]}>{swatch(!!chosen.sessionId)}<Txt style={s.fill}>{[state(chosen), seatsText(chosen.seats, t), place?.[i]].filter(Boolean).join(' · ')}</Txt></View>
        <View style={[s.row, { gap: sp.x3, padding: sp.x4, borderRadius: rad.md, backgroundColor: c.peach }]}><Icon name="qr" size={32} color={c.brandInk} /><Txt style={s.fill}>{chosen.sessionId ? t('Your friends sit here? Scan the code on the table with your camera to join them.', 'هل يجلس أصدقاؤك هنا؟ امسح الرمز على الطاولة بالكاميرا لتنضم إليهم.') : t('Sit down, then scan the code on the table with your camera. The menu opens and you order from your seat.', 'اجلس ثم امسح الرمز على الطاولة بالكاميرا. تفتح القائمة وتطلب من مكانك.')}</Txt></View>
      </>}
    </Sheet>
  </>)
}
