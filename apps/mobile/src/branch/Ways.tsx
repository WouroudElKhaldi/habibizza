import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useApp } from '../state/app'
import { Press } from '../ui/controls'
import { Icon } from '../ui/Icon'
import { rad, s, shadow, sp, sz, Txt, useColors } from '../ui/theme'

/** How you eat today. The first two change the order; the third one goes to your table. */
export function Ways() {
  const { t, me, setMe } = useApp(), c = useColors(), router = useRouter()
  const ways = [['scooter', t('Delivery', 'توصيل'), 'DELIVERY'], ['bag', t('Pickup', 'استلام'), 'PICKUP'], ['table', t('In the restaurant', 'في المطعم'), null]] as const
  return (
    <View style={[s.row, { gap: sp.x2, alignItems: 'stretch' }]}>{ways.map(([icon, title, way]) => { const on = way === me.fulfilment; return (
      <View key={icon} style={[s.fill, shadow.card, { justifyContent: 'center', borderRadius: rad.lg, backgroundColor: on ? c.brand : c.surface }]}><Press label={title} {...(way ? { selected: on } : {})} onPress={() => (way ? setMe({ fulfilment: way }) : router.push('/restaurant'))} style={[s.center, { minHeight: sz.cartThumb, paddingVertical: sp.x2, paddingHorizontal: sp.x1, gap: sp.x1, borderRadius: rad.lg }]}>
        <Icon name={icon} size={24} color={on ? c.onBrand : way ? c.brandInk : c.tomatoInk} /><Txt v="caption" w={700} c={on ? 'onBrand' : 'text'} style={{ textAlign: 'center' }}>{title}</Txt>
      </Press></View>) })}</View>
  )
}
