import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { categories } from '@hbz/fixtures'
import { categoryIcon, useProducts } from '../../src/menu/data'
import { DOCK } from '../../src/menu/Dock'
import { ProductTile } from '../../src/menu/tiles'
import { useApp } from '../../src/state/app'
import { Pill } from '../../src/ui/controls'
import { useFrame } from '../../src/ui/frame'
import { Empty, Page } from '../../src/ui/layout'
import { s, sp, Txt, useScale } from '../../src/ui/theme'

export default function Pizzas() {
  const { category } = useLocalSearchParams<{ category?: string }>(), { t, lang, me, setMe } = useApp(), router = useRouter(), { width, wide } = useFrame(), k = useScale(), i = lang === 'ar' ? 1 : 0
  const [cat, setCat] = useState(category ?? 'lebanese'), [green, setGreen] = useState(false), [hot, setHot] = useState(false), [cheap, setCheap] = useState(false)
  const list = useProducts({ category: cat, halal: me.halalOnly, meatFree: green, spicy: hot, under: cheap ? 1200 : undefined })
  const clear = () => { setGreen(false); setHot(false); setCheap(false); setMe({ halalOnly: false }) }
  // Two next to each other on a phone, as many as fit well on a wide screen.
  const room = width - sp.x4 * 2 + sp.x3, n = wide ? Math.max(2, Math.floor(room / (k > 1 ? 230 : 200))) : 2, w = Math.floor(room / n) - sp.x3
  return (
    <Page title={categories.find((k) => k.slug === cat)?.name[i] ?? ''} onBack={() => (router.canGoBack() ? router.back() : router.replace('/menu'))} scroll={false} full>
      <View style={{ gap: 0 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.x2, paddingHorizontal: sp.x4 }}>
          {categories.map((k) => <Pill key={k.slug} title={k.name[i]} icon={categoryIcon(k.slug)} on={cat === k.slug} onPress={() => setCat(k.slug)} />)}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.x2, paddingHorizontal: sp.x4 }}>
          <Pill title={t('Halal only', 'حلال فقط')} icon="crescent" on={me.halalOnly} onPress={() => setMe({ halalOnly: !me.halalOnly })} /><Pill title={t('No meat', 'بلا لحم')} icon="leaf" on={green} onPress={() => setGreen(!green)} /><Pill title={t('Spicy', 'حار')} icon="flame" on={hot} onPress={() => setHot(!hot)} /><Pill title={t('Under $12', 'أقل من 12$')} icon="cash" on={cheap} onPress={() => setCheap(!cheap)} />
        </ScrollView>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} style={s.fill} contentContainerStyle={{ padding: sp.x4, paddingBottom: DOCK + sp.x12, gap: sp.x3 }}>
        <Txt c="textMuted" accessibilityLiveRegion="polite">{t(`${list.length} on the menu`, `${list.length} في القائمة`)}</Txt>
        {list.length ? <View style={[s.wrap, { gap: sp.x3 }]}>{list.map((p) => <ProductTile key={p.id} product={p} width={w} />)}</View> : <Empty title={t('Nothing matches all of that', 'لا شيء يطابق كل ذلك')} text={t('Even our oven has limits. Loosen a filter.', 'حتى فرننا له حدود. خفف التصفية.')} action={t('Clear the filters', 'امسح التصفية')} onAction={clear} />}
      </ScrollView>
    </Page>
  )
}
