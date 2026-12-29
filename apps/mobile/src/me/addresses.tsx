import { useCallback, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { areas, branchFor, branchName, nearestArea, newId, pointOf, type Address, type Point } from '@hbz/fixtures'
import { nearest } from '../branch/pick'
import { locate } from '../map/locate'
import { MapCredit, PinMap, StillMap, type MapHandle } from '../map/Map'
import { labelOf, reaches, spokenPlace, wayTo } from '../map/places'
import { direction } from '../motion/dir'
import { useApp } from '../state/app'
import { Button, Field, Pill, Press } from '../ui/controls'
import { Icon, type IconName } from '../ui/Icon'
import { Sheet } from '../ui/layout'
import { rad, s, shadow, sp, sz, Txt, useColors, useScale } from '../ui/theme'

/** Around the restaurant streets are readable at 16; doors at 17. */
const STREETS = 16, DOORS = 17
const useOffline = () => useApp().world.demo.screen === 'offline'

function AddressList({ onPick, onEdit }: { onPick: () => void; onEdit: (a: Address, pin?: boolean) => void }) {
  const { t, me, setMe, say, all } = useApp(), c = useColors(), off = useOffline()
  const remove = (id: string) => { const before = { addresses: me.addresses, addressId: me.addressId }, left = me.addresses.filter((a) => a.id !== id); setMe({ addresses: left, addressId: me.addressId === id ? left[0]?.id ?? '' : me.addressId }); say(t('Address removed', 'أُزيل العنوان'), () => setMe(before)) }
  const small = (icon: IconName, title: string, label: string, onPress: () => void) => <Press label={label} onPress={onPress} style={[s.row, { gap: sp.x2, minHeight: sz.touch, paddingHorizontal: sp.x3 }]}><Icon name={icon} size={18} color={c.brandInk} /><Txt v="label" c="brandInk">{title}</Txt></Press>
  return <View style={{ gap: sp.x3 }}>
    <View accessibilityRole="radiogroup" style={{ gap: sp.x3 }}>{me.addresses.map((a) => { const on = a.id === me.addressId, at = pointOf(a), name = labelOf(a.label, t); return (
      <View key={a.id} style={{ borderRadius: rad.lg, borderWidth: 2, borderColor: on ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }}>
        <Press role="radio" checked={on} label={`${name}, ${wayTo(a, t)}`} onPress={() => { setMe({ addressId: a.id }); onPick() }} style={[s.row, { gap: sp.x3, padding: sp.x3, paddingBottom: 0 }]}>
          {at ? <StillMap at={at} zoom={15} height={sz.cartThumb} off={off} pin={28} style={{ width: sz.cartThumb }} /> : <View style={[s.center, { width: sz.cartThumb, height: sz.cartThumb, borderRadius: rad.md, backgroundColor: c.peach }]}><Icon name="pin" size={28} color={c.brandInk} /></View>}
          <View style={s.fill}><Txt v="label">{name}</Txt><Txt v="caption" c="textMuted">{wayTo(a, t)}</Txt>{!reaches(all, a) && <Txt v="caption" w={700} c="danger">{t('Outside our delivery area', 'خارج منطقة التوصيل')}</Txt>}</View>
          {on && <Icon name="check" size={24} color={c.brandInk} />}
        </Press>
        <View style={[s.wrap, { justifyContent: 'flex-end' }]}>
          {!at && small('pin', t('Show it on the map', 'حدده على الخريطة'), t(`Show ${name} on the map`, `حدد ${name} على الخريطة`), () => onEdit(a, true))}
          {small('pencil', t('Edit', 'تعديل'), t(`Edit ${name}`, `عدّل ${name}`), () => onEdit(a))}
          {small('bin', t('Remove', 'إزالة'), t(`Remove ${name}`, `أزل ${name}`), () => remove(a.id))}
        </View>
      </View>) })}</View>
    <MapCredit style={{ paddingHorizontal: 0 }} />
  </View>
}

/** The map part: the area is only where to start, the pin is the address. */
function PlaceOnMap({ at, onMove }: { at: Point; onMove: (p: Point, exact: boolean) => void }) {
  const { t, lang, all, view } = useApp(), c = useColors(), k = useScale(), off = useOffline(), map = useRef<MapHandle>(null), exact = useRef(true)
  const [here, setHere] = useState(at), [asking, setAsking] = useState(false), [why, setWhy] = useState(''), [blind, setBlind] = useState(false), [attempt, setAttempt] = useState(0)
  const i = lang === 'ar' ? 1 : 0, near = nearestArea(here), place = spokenPlace(all, here, t), closest = view(nearest(all, here)[0]?.id ?? all.branch).settings, inside = reaches(all, { ...here, inZone: false } as Address)
  const move = useCallback((p: Point) => { setHere(p); onMove(p, exact.current); exact.current = true }, [onMove])
  const from = (p: Point, zoom: number, isExact: boolean) => { exact.current = isExact; map.current?.jump(p, zoom) }
  const find = async () => {
    setAsking(true); setWhy('')
    const r = await locate(); setAsking(false)
    if (r.ok) from(r.at, DOORS, true)
    else setWhy(r.why === 'refused' ? t('Your phone does not share its location with us. Move the map to your door instead.', 'هاتفك لا يشارك موقعه معنا. حرّك الخريطة إلى بابك بدلًا من ذلك.') : t('We could not find where you are. Move the map to your door instead.', 'لم نتمكن من تحديد مكانك. حرّك الخريطة إلى بابك بدلًا من ذلك.'))
  }
  const arrow = (label: string, turn: string, dx: number, dy: number) => <Press key={label} label={label} onPress={() => { exact.current = true; map.current?.nudge(dx * sp.x6, dy * sp.x6) }} style={[s.center, { width: sz.touch, height: sz.touch, borderRadius: rad.full, backgroundColor: c.peach }]}><View style={{ transform: [{ rotate: turn }] }}><Icon name="up" color={c.text} /></View></Press>
  return (
    <View style={[s.fill, { gap: sp.x2 }]}>
      <View style={{ marginHorizontal: -sp.x5 }}><ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: sp.x2, paddingHorizontal: sp.x5 }}>{areas.map((a) => <Pill key={a.name[0]} title={a.name[i]} on={near === a} onPress={() => from(a, STREETS, false)} />)}</ScrollView></View>
      <View style={[s.fill, { /* lint-ok: less is no map any more */ minHeight: 150 }]}>
        <PinMap ref={map} start={at} zoom={STREETS} area={{ at: closest, km: closest.deliveryKm }} onMove={move} onTiles={(ok) => setBlind(!ok)} off={off} attempt={attempt} style={{ flex: 1 }} />
        <View style={{ position: 'absolute', top: sp.x2, [lang === 'ar' ? 'end' : 'start']: sp.x2 }}><Press onPress={() => void find()} disabled={asking} label={t('Use my location', 'استخدم موقعي')} style={[s.row, { gap: sp.x2, minHeight: sz.touch, paddingHorizontal: sp.x4, borderRadius: rad.full, backgroundColor: c.surface }, shadow.card]}><Icon name="locate" color={c.brandInk} /><Txt v="label" c="brandInk">{asking ? t('Looking for you', 'نبحث عنك') : t('Use my location', 'استخدم موقعي')}</Txt></Press></View>
      </View>
      {(blind || off) && <View accessibilityLiveRegion="polite" style={[s.row, { gap: sp.x2 }]}><Txt v="caption" style={s.fill}>{t('The map pictures are not coming through. Check your connection.', 'صور الخريطة لا تصل. تحقق من الاتصال.')}</Txt><Button kind="quiet" title={t('Try again', 'حاول مرة أخرى')} onPress={() => { setBlind(false); setAttempt((n) => n + 1) }} style={{ minHeight: sz.touch, paddingHorizontal: sp.x3 }} /></View>}
      {!!why && <View accessibilityLiveRegion="polite"><Txt v="caption">{why}</Txt></View>}
      <View style={[s.wrap, { gap: sp.x2, alignItems: 'center' }]}>
        <View accessibilityLiveRegion="polite" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110 * k }}><Txt v="label">{place.area}</Txt><Txt v="caption" c={inside ? 'textMuted' : 'danger'} w={inside ? 400 : 700}>{inside ? place.far : t(`${place.far}. Too far to deliver, pickup works.`, `${place.far}. بعيد عن التوصيل، ويمكنك الاستلام.`)}</Txt></View>
        <View {...direction('ltr', { flexDirection: 'row', gap: sp.x1 })}>{[arrow(t('Pin up', 'الدبوس إلى أعلى'), '0deg', 0, -1), arrow(t('Pin down', 'الدبوس إلى أسفل'), '180deg', 0, 1), arrow(t('Pin left', 'الدبوس إلى اليسار'), '-90deg', -1, 0), arrow(t('Pin right', 'الدبوس إلى اليمين'), '90deg', 1, 0)]}</View>
      </View>
    </View>
  )
}

type Draft = { id?: string; label: string; line1: string; instructions: string; at?: Point }
const empty: Draft = { label: '', line1: '', instructions: '' }
const draftOf = (a: Address): Draft => ({ id: a.id, label: a.label, line1: a.line1, instructions: a.instructions ?? '', at: pointOf(a) })
/** `pin`: this saved address has no place on the map yet, so begin there. */
export function AddressPicker({ open, onClose, pin }: { open: boolean; onClose: () => void; pin?: Address }) {
  const { t, me, setMe, all, world } = useApp(), c = useColors(), off = useOffline()
  const [step, setStep] = useState<'list' | 'map' | 'form'>('list'), [f, setF] = useState<Draft>(empty), [spot, setSpot] = useState<{ at: Point; exact: boolean } | null>(null), [was, setWas] = useState(false)
  const toMap = (d: Draft) => { setF(d); setSpot(d.at ? { at: d.at, exact: true } : null); setStep('map') }
  const oldPlace = (a?: Address) => areas.find((x) => a && x.name.includes(a.area))
  if (was !== open) { setWas(open); if (open) { if (pin && !pointOf(pin)) toMap(draftOf(pin)); else if (me.addresses.length) setStep('list'); else toMap(empty) } }
  const begin: Point = f.at ?? oldPlace(me.addresses.find((a) => a.id === f.id)) ?? world.settings
  const onMove = useCallback((at: Point, exact: boolean) => setSpot({ at, exact }), [])
  const save = () => {
    const at = f.at
    if (!at) return
    const by = branchFor(all, { ...at, inZone: false } as Address), id = f.id ?? newId(), a: Address = { id, label: f.label.trim() || 'Home', line1: f.line1.trim(), area: nearestArea(at).name[0], city: by === undefined ? '' : branchName(all, by)[0], inZone: by !== undefined, latitude: at.latitude, longitude: at.longitude, ...(f.instructions.trim() ? { instructions: f.instructions.trim() } : {}) }
    setMe((m) => ({ addresses: f.id ? m.addresses.map((x) => (x.id === f.id ? a : x)) : [...m.addresses, a], addressId: id }))
    onClose()
  }
  const list = me.addresses.length > 0, back = () => (step === 'map' && f.at ? setStep('form') : list ? setStep('list') : step === 'form' ? toMap(f) : onClose())
  const footer = step === 'list' ? <Button kind="quiet" icon="plus" title={t('Add an address', 'أضف عنوانًا')} onPress={() => toMap(empty)} />
    : step === 'map' ? <Button title={spot?.exact ? t('This is the place', 'هذا هو المكان') : t('Move the map to your door', 'حرّك الخريطة إلى بابك')} disabled={!spot?.exact} onPress={() => { if (spot) { setF({ ...f, at: spot.at }); setStep('form') } }} />
      : <Button title={t('Save address', 'احفظ العنوان')} disabled={!f.at || f.line1.trim().length < 4} onPress={save} />
  const title = step === 'list' ? t('Where to?', 'إلى أين؟') : step === 'map' ? t('Pin your door', 'حدد بابك') : f.id ? t('Edit address', 'تعديل العنوان') : t('New address', 'عنوان جديد')
  const place = f.at && spokenPlace(all, f.at, t)
  return (
    <Sheet open={open} onClose={onClose} title={title} footer={footer} onBack={step === 'list' || (step === 'map' && !list && !f.at) ? undefined : back} tall={step === 'map'} fixed={step === 'map'}>
      {step === 'list' ? <AddressList onPick={onClose} onEdit={(a, onMap) => { if (onMap) toMap(draftOf(a)); else { setF(draftOf(a)); setStep('form') } }} />
        : step === 'map' ? <PlaceOnMap key={f.id ?? 'new'} at={begin} onMove={onMove} />
          : <>
            {f.at && place ? <View style={{ gap: sp.x2 }}>
              <StillMap at={f.at} height={sz.heroM / 2} off={off} />
              <View style={[s.between, { flexWrap: 'wrap', columnGap: sp.x3 }]}><View style={{ flexShrink: 1 }}><Txt v="label">{place.area}</Txt><Txt v="caption" c="textMuted">{place.far}</Txt></View><Button kind="quiet" icon="pin" title={t('Move the pin', 'حرّك الدبوس')} onPress={() => toMap(f)} style={{ minHeight: sz.touch, paddingHorizontal: sp.x4 }} /></View>
              {!reaches(all, { ...f.at, inZone: false } as Address) && <View style={[s.row, { gap: sp.x2, padding: sp.x3, borderRadius: rad.md, backgroundColor: c.dangerSoft }]}><Icon name="warning" color={c.danger} /><Txt style={s.fill}>{t('We do not deliver there yet. You can save it and pick up instead.', 'لا نوصل إلى هناك بعد. يمكنك حفظه والاستلام بنفسك.')}</Txt></View>}
              <MapCredit style={{ paddingHorizontal: 0 }} />
            </View> : <Button kind="dark" icon="pin" title={t('Show it on the map', 'حدده على الخريطة')} onPress={() => toMap(f)} />}
            <Field label={t('Street, building, floor', 'الشارع والمبنى والطابق')} value={f.line1} onChangeText={(line1) => setF({ ...f, line1 })} />
            <Field label={t('Name it', 'الاسم')} value={labelOf(f.label, t)} onChangeText={(label) => setF({ ...f, label })} placeholder={t('Home', 'البيت')} />
            <Field label={t('Help the rider find you', 'ساعد السائق في إيجادك')} value={f.instructions} onChangeText={(instructions) => setF({ ...f, instructions })} placeholder={t('Blue gate next to the bakery', 'البوابة الزرقاء قرب الفرن')} multiline />
          </>}
    </Sheet>
  )
}
