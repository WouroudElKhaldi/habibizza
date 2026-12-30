import { useRouter } from 'expo-router'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { categories } from '@hbz/fixtures'
import { counted } from '@hbz/shared'
import { Ways } from '../../src/branch/Ways'
import { BackToTable } from '../../src/room/BackToTable'
import { DOCK } from '../../src/menu/Dock'
import { fromPrice, isPizza, useProducts } from '../../src/menu/data'
import { ProductPicture } from '../../src/menu/pictures'
import { useApp } from '../../src/state/app'
import { IconButton, Pill, Press, Price, Skeleton } from '../../src/ui/controls'
import { FORM, useColumns } from '../../src/ui/frame'
import { Empty, Trouble } from '../../src/ui/layout'
import { rad, s, shadow, sp, Txt, useColors, useScale } from '../../src/ui/theme'

const TOP = 60, CARD = 124
/** First the kind of pizza, then the pizzas of that kind. Never everything at once. */
export default function Menu() {
  const { t, lang, world, me, setMe, dispatch } = useApp(), c = useColors(), router = useRouter(), inset = useSafeAreaInsets(), i = lang === 'ar' ? 1 : 0, screen = world.demo.screen
  // A very narrow card, or large words on a small one: one pizza instead of two, so no name breaks in the middle.
  const k0 = useScale(), { cell } = useColumns(sp.x4, sp.x3), tight = cell < (k0 > 1 ? 368 : 313)
  const products = useProducts({ halal: me.halalOnly })
  const groups = categories.map((k) => ({ ...k, list: products.filter((p) => p.category === k.slug).sort((a, b) => b.ratings - a.ratings) })).filter((k) => k.list.length > 0)
  const normal = () => dispatch({ type: 'demo.set', patch: { screen: 'normal' } })
  const count = (n: number, sides: boolean) => (sides ? t(n === 1 ? '1 thing' : `${n} things`, counted(n, ['صنف واحد', 'صنفان', 'أصناف', 'صنفًا'])) : t(n === 1 ? '1 pizza' : `${n} pizzas`, counted(n, ['بيتزا واحدة', 'نوعان من البيتزا', 'أنواع بيتزا', 'نوع بيتزا'])))
  if (screen === 'offline' || screen === 'error') return <View style={[s.fill, { paddingTop: inset.top, paddingBottom: DOCK }]}><Trouble kind={screen} onRetry={normal} /></View>
  return (
    <View style={[s.fill, { paddingTop: inset.top }]}>
      <View style={[s.row, { minHeight: TOP, paddingStart: sp.x5, paddingEnd: sp.x2 }]}><Txt v="h1" accessibilityRole="header" style={s.fill}>{t('Menu', 'القائمة')}</Txt><IconButton name="search" label={t('Search', 'بحث')} onPress={() => router.navigate('/search')} /></View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: sp.x4, gap: sp.x3, paddingBottom: DOCK + inset.bottom + sp.x8 }}>
        <View style={{ width: '100%', maxWidth: FORM }}><Ways /></View>
        <BackToTable />
        <View style={[s.between, s.wrap, { gap: sp.x2 }]}><Txt c="textMuted">{t('What are you in the mood for?', 'ماذا تشتهي اليوم؟')}</Txt><Pill title={t('Halal only', 'حلال فقط')} icon="crescent" on={me.halalOnly} onPress={() => setMe({ halalOnly: !me.halalOnly })} /></View>
        {screen === 'loading' ? [0, 1, 2, 3].map((n) => <Skeleton key={n} w="100%" h={CARD} r={rad.card} />) : screen === 'empty' ? <Empty title={t('No pizza here right now', 'لا توجد بيتزا هنا الآن')} text={t('The menu is empty at the moment.', 'القائمة فارغة في الوقت الحالي.')} action={t('Show everything', 'اعرض الكل')} onAction={normal} />
          : <View style={[s.wrap, { gap: sp.x3 }]}>{groups.map((k) => { const sides = !k.list.some(isPizza), from = Math.min(...k.list.map((p) => fromPrice(world, p))), [first, second] = k.list.filter((p) => sides || isPizza(p)); return (
            <Press key={k.slug} label={`${k.name[i]}, ${count(k.list.length, sides)}`} onPress={() => router.push({ pathname: sides ? '/pizzas' : '/pizza', params: { category: k.slug } })} style={[s.row, shadow.card, { width: cell, minHeight: CARD, borderRadius: rad.card, backgroundColor: c.surface, overflow: 'hidden', paddingStart: sp.x5 }]}>
              <View style={[s.fill, { gap: sp.x1, paddingVertical: sp.x4 }]}><Txt v="h2">{k.name[i]}</Txt><Txt c="textMuted">{count(k.list.length, sides)}</Txt><View style={[s.row, { gap: sp.x1 }]}><Txt v="caption" c="textMuted">{t('from', 'من')}</Txt><Price minor={from} v="label" /></View></View>
              <View style={{ /* lint-ok: room for the two pizzas */ width: tight ? 104 : 176, height: CARD }}>
                <View style={{ /* lint-ok: a plate bigger than the card */ position: 'absolute', end: -44, top: -13, width: 150, height: 150, borderRadius: 75, backgroundColor: c.peach }} />
                {second && !tight && <View style={{ /* lint-ok: beside the big pizza */ position: 'absolute', end: 74, top: 28 }}><ProductPicture product={second} size={72} /></View>}
                {first && <View style={{ /* lint-ok: the big pizza runs off the card */ position: 'absolute', end: -26, top: 3 }}><ProductPicture product={first} size={118} /></View>}
              </View>
            </Press>) })}</View>}
      </ScrollView>
    </View>
  )
}
