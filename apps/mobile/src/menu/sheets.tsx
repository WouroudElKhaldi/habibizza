import { useMemo } from 'react'
import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { allergensFor, contentsOf, halalFor, uid, type Pick, type Product } from '@hbz/fixtures'
import { allergenNames, formatMoney } from '@hbz/shared'
import { useApp } from '../state/app'
import { Icon } from '../ui/Icon'
import { Button, HalalMark, IconButton, Press } from '../ui/controls'
import { Card, Sheet } from '../ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../ui/theme'
import { IngredientPicture, ProductPicture } from './pictures'
import { halalIn, isPizza, nameOf } from './data'

export function CrustSheet({ open, onClose, product, pick, setPick }: { open: boolean; onClose: () => void; product: Product; pick: Pick; setPick: (p: Pick) => void }) {
  const { t, lang, world } = useApp(), c = useColors(), i = lang === 'ar' ? 1 : 0
  const options = product.groups.find((g) => g.key === 'crust')?.options ?? []
  return (
    <Sheet open={open} onClose={onClose} title={t('Pick your crust', 'اختر العجينة')}>
      <View accessibilityRole="radiogroup" style={{ gap: sp.x2 }}>
        {options.map((o) => {
          const on = (pick.crust ?? product.base.crust) === o.key, off = world.soldOut.includes(o.key), own = o.key === product.base.crust
          return (
            <Press key={o.key} role="radio" checked={on} disabled={off} label={o.name[i]} onPress={() => { setPick({ ...pick, crust: o.key }); onClose() }} style={[s.row, { gap: sp.x3, padding: sp.x3, borderRadius: rad.lg, borderWidth: 2, borderColor: on ? c.brandInk : c.border, backgroundColor: c.surfaceRaised }]}>
              <IngredientPicture id={o.key} size={52} />
              <View style={s.fill}><Txt v="label">{o.name[i]}</Txt><Txt v="caption" c="textMuted">{off ? t('Sold out today', 'نفد اليوم') : own ? t('How we make this one', 'هكذا نحضّرها') : o.priceMinor ? `+${formatMoney(o.priceMinor, world.settings.currency, lang)}` : t('No extra cost', 'بلا تكلفة إضافية')}</Txt></View>
              {on && <Icon name="check" color={c.brandInk} size={24} />}
            </Press>
          )
        })}
      </View>
    </Sheet>
  )
}
const reviews = [
  { name: 'Karim', stars: 5, text: ['The crust alone is worth the traffic.', 'العجينة وحدها تستحق زحمة السير.'] }, { name: 'Dalia', stars: 5, text: ['Arrived hot. My mother asked for the number, which never happens.', 'وصلت ساخنة. أمي طلبت الرقم، وهذا لا يحدث أبدًا.'] },
  { name: 'Jad', stars: 4, text: ['Great, but order the large. Trust me.', 'رائعة، لكن اطلب الكبيرة. صدقني.'] }, { name: 'Rima', stars: 5, text: ['They really left the onions out.', 'أزالوا البصل فعلًا كما طلبت.'] },
] as const
export function DetailsSheet({ open, onClose, product, pick, onAdd }: { open: boolean; onClose: () => void; product: Product; pick: Pick; onAdd?: () => void }) {
  const { t, lang, me, setMe } = useApp(), c = useColors(), router = useRouter(), i = lang === 'ar' ? 1 : 0, liked = me.favourites.includes(product.id)
  const allergens = allergensFor(product, pick), inside = contentsOf(product, pick)
  const said = useMemo(() => { const n = parseInt(uid(product.slug).slice(0, 4), 16); return [reviews[n % 4], reviews[(n + 1) % 4]].filter((r) => r !== undefined) }, [product.slug])
  return (
    <Sheet open={open} onClose={onClose} title={product.name[i]} footer={onAdd && (
      <View style={[s.row, { gap: sp.x3 }]}>{isPizza(product) && <View style={s.fill}><Button kind="quiet" style={{ paddingHorizontal: sp.x2 }} title={t('Customise', 'خصّص')} onPress={() => { onClose(); router.push(`/build/${product.id}`) }} /></View>}<View style={s.fill}><Button title={t('Add', 'أضف')} onPress={() => { onClose(); onAdd() }} /></View></View>
    )}>
      <View style={[s.row, { justifyContent: 'center' }]}><ProductPicture product={product} pick={pick} size={180} /><View style={{ position: 'absolute', top: 0, end: 0 }}><IconButton name={liked ? 'heartFill' : 'heart'} tone="filled" label={liked ? t('Remove from favourites', 'أزل من المفضلة') : t('Add to favourites', 'أضف إلى المفضلة')} onPress={() => setMe({ favourites: liked ? me.favourites.filter((x) => x !== product.id) : [...me.favourites, product.id] })} /></View></View>
      <HalalMark halal={halalFor(product, pick)} />
      <Txt v="bodyLg">{product.description[i]}</Txt>
      {inside.length > 0 && <View style={{ gap: sp.x2 }}>
        <Txt v="label">{t('What is on it', 'المكونات')}</Txt>
        <View style={[s.wrap, { gap: sp.x2 }]}>{inside.map((key) => {
          const h = halalIn(key), no = h.status === 'NOT_HALAL'
          return <View key={key} style={[s.row, { gap: sp.x2, paddingEnd: sp.x3, paddingStart: sp.x1, height: sz.pill, borderRadius: rad.full, backgroundColor: c.peach, borderWidth: no ? 1.5 : 0, borderColor: c.nonHalal }]}><IngredientPicture id={key} size={30} /><Txt v="caption">{nameOf(key)[i]}</Txt>{no && <Txt v="caption" w={700} c="nonHalal">{h.because.length ? h.because.map((b) => (b === 'pork' ? t('pork', 'خنزير') : t('alcohol', 'كحول'))).join(t(', ', '، ')) : t('not confirmed', 'غير مؤكد')}</Txt>}</View>
        })}</View>
      </View>}
      <Card tone="peach">
        <Txt v="label">{t('Allergens', 'مسببات الحساسية')}</Txt>
        <Txt>{allergens.length ? allergens.map((a) => allergenNames[a]?.[i] ?? a).join(t(', ', '، ')) : t('None of the 14 main allergens in the recipe.', 'لا يوجد أي من مسببات الحساسية الأربعة عشر في الوصفة.')}</Txt>
        <Txt v="caption" c="textMuted">{t('Everything is made in one kitchen, so traces are possible. Tell us about a serious allergy before you order.', 'كل شيء يُحضّر في مطبخ واحد، لذلك قد توجد آثار. أخبرنا عن أي حساسية شديدة قبل الطلب.')}</Txt>
        {product.kcal > 0 && <Txt v="caption" c="textMuted">{t(`About ${product.kcal} kcal per 100 g`, `نحو ${product.kcal} سعرة لكل 100 غ`)}</Txt>}
      </Card>
      {product.rating !== null && <View style={{ gap: sp.x3 }}>
        <View style={[s.row, { gap: sp.x2 }]}><Icon name="star" color={c.star} /><Txt v="label">{product.rating}</Txt><Txt v="caption" c="textMuted">{t(`${product.ratings.toLocaleString('en')} ratings (example data)`, `${product.ratings.toLocaleString('en')} تقييم (بيانات تجريبية)`)}</Txt></View>
        {said.map((r) => <View key={r.name} style={{ gap: 2 }}><Txt v="label">{r.name} · {r.stars}/5</Txt><Txt c="textMuted">{r.text[i]}</Txt></View>)}
      </View>}
    </Sheet>
  )
}
