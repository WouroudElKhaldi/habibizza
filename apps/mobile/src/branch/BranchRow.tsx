import { useState } from 'react'
import { View } from 'react-native'
import { branchName, isOpen, pointOf } from '@hbz/fixtures'
import { useApp } from '../state/app'
import { Press } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { Sheet } from '../ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'
import { nearest } from './pick'

/** All branches to choose from, the nearest first. */
export function BranchSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick?: () => void }) {
  const { t, lang, all, view, visit, me, setMe, address } = useApp(), c = useColors(), i = lang === 'ar' ? 1 : 0
  return (
    <Sheet open={open} onClose={onClose} title={t('Which restaurant?', 'أي مطعم؟')}>
      <View accessibilityRole="radiogroup" style={{ gap: sp.x3 }}>{nearest(all, pointOf(address)).map(({ id, km }) => {
        const w = view(id), on = id === visit.branch, name = branchName(all, id)[i], where = lang === 'ar' ? w.settings.addressAr : w.settings.addressEn
        const hours = isOpen(w) ? t('Open now', 'مفتوح الآن') : t('Closed now', 'مغلق الآن')
        const far = km !== undefined && me.addresses.length ? t(`${km < 10 ? km.toFixed(1) : Math.round(km)} km from your address`, `على بعد ${km < 10 ? km.toFixed(1) : Math.round(km)} كم من عنوانك`) : ''
        return (
          <Press key={id} role="radio" checked={on} label={[name, where, hours, far].filter(Boolean).join(t(', ', '، '))} onPress={() => { setMe({ branchId: id }); onPick?.(); onClose() }} style={[s.row, { gap: sp.x3, minHeight: sz.button, padding: sp.x4, borderRadius: rad.lg, borderWidth: 2, borderColor: on ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }]}>
            <View style={[s.fill, { gap: 2 }]}><Txt v="label">{name}</Txt>{!!where && <Txt v="caption" c="textMuted">{where}</Txt>}<Txt v="caption" c="textMuted">{[hours, far].filter(Boolean).join(' · ')}</Txt></View>
            {on && <Icon name="check" size={24} color={c.brandInk} />}
          </Press>)
      })}</View>
    </Sheet>
  )
}
/** The restaurant you go to, with a way to another one. With only one branch there is nothing to choose. */
export function BranchRow() {
  const { t, lang, all, visit } = useApp(), c = useColors(), [open, setOpen] = useState(false), i = lang === 'ar' ? 1 : 0, name = branchName(all, visit.branch)[i], where = lang === 'ar' ? visit.settings.addressAr : visit.settings.addressEn, more = nearest(all).length > 1
  const body = <><Icon name="home" color={c.brandInk} size={24} /><View style={s.fill}><Txt v="label">{t('Habibizza', 'حبيبيتزا')} {name}</Txt>{!!where && <Txt c="textMuted">{where}</Txt>}</View></>
  if (!more) return <View style={[s.row, { gap: sp.x3 }]}>{body}</View>
  return <>
    <Press label={t(`${name}, change the restaurant`, `${name}، غيّر المطعم`)} onPress={() => setOpen(true)} style={[s.row, { gap: sp.x3, minHeight: sz.touch }]}>{body}<Txt v="label" c="brandInk">{t('Change', 'تغيير')}</Txt></Press>
    <BranchSheet open={open} onClose={() => setOpen(false)} />
  </>
}
