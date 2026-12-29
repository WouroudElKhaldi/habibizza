import { useIsFocused } from 'expo-router'
import { View } from 'react-native'
import { branchName } from '@hbz/fixtures'
import { useApp } from '../state/app'
import { Press } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'
import { mySeat, openTable } from './go'

/** Someone who sits at a table and looks around in the app gets back with one tap. */
export function BackToTable() {
  const { all, me, t, lang } = useApp(), c = useColors()
  useIsFocused() // Look again when this page comes back.
  const at = mySeat(all), i = lang === 'ar' ? 1 : 0
  if (!at) return null
  const where = `${t(`You sit at table ${at.table.number}`, `أنت على الطاولة ${at.table.number}`)}${all.branches.length > 1 ? ` · ${branchName(all, at.branch)[i]}` : ''}`
  return (
    <Press label={`${where}${t(', ', '، ')}${t('Back to your table', 'العودة إلى طاولتك')}`} onPress={() => openTable(at.table.token, me)} style={[s.row, { gap: sp.x3, minHeight: sz.button, padding: sp.x4, borderRadius: rad.lg, backgroundColor: c.brandDeep }]}>
      <Icon name="table" color={c.gold} size={26} /><View style={s.fill}><Txt v="caption" c="onBrandMuted">{where}</Txt><Txt v="label" c="onBrand">{t('Order more or pay', 'اطلب المزيد أو ادفع')}</Txt></View><Icon name="chevron" color={c.onBrand} rtl={lang === 'ar'} />
    </Press>
  )
}
