import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useProducts, contentHit } from '../../src/menu/data'
import { counted, results } from '@hbz/shared'
import { ProductRow } from '../../src/menu/tiles'
import { useApp } from '../../src/state/app'
import { Field, IconButton, Pill } from '../../src/ui/controls'
import { useColumns } from '../../src/ui/frame'
import { Empty, Page } from '../../src/ui/layout'
import { s, sp, Txt } from '../../src/ui/theme'

export default function Search() {
  const { t, me, setMe } = useApp(), router = useRouter(), [q, setQ] = useState(''), { n, cell } = useColumns(sp.x5, sp.x5)
  const found = useProducts({ query: q.trim(), halal: me.halalOnly }), all = useProducts({ halal: me.halalOnly }), popular = [...all].sort((a, b) => b.ratings - a.ratings).slice(0, n > 1 ? 6 : 5)
  const keep = () => { const v = q.trim(); if (v.length > 1) setMe({ searches: [v, ...me.searches.filter((x) => x !== v)].slice(0, 6) }) }
  const ideas = [t('mushrooms', 'فطر'), t('spicy', 'حار'), t('zaatar', 'زعتر'), t('chicken', 'دجاج'), t('cheese', 'جبنة')]
  return (
    <Page title={t('Search', 'بحث')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} full>
      <Field label={t('A pizza or something on it', 'بيتزا أو مكوّن عليها')} value={q} onChangeText={setQ} onSubmitEditing={keep} onBlur={keep} autoCorrect={false} returnKeyType="search" placeholder={t('Try "toum" or "mushrooms"', 'جرّب "ثوم" أو "فطر"')} />
      {q.trim() ? <>
        <Txt c="textMuted" accessibilityLiveRegion="polite">{t(`${found.length} found`, counted(found.length, results))}</Txt>
        {found.length ? <View style={[s.wrap, { columnGap: sp.x5 }]}>{found.map((p) => { const hit = contentHit(p, q); return <View key={p.id} style={{ width: cell }}><ProductRow product={p} note={hit ? t(`With ${hit[0].toLowerCase()}`, `مع ${hit[1]}`) : undefined} /></View> })}</View> : <Empty title={t(`No "${q.trim()}" here`, `لا يوجد "${q.trim()}" هنا`)} text={t('Check the spelling, or search for something on top of it.', 'تحقق من الكتابة أو ابحث عن مكوّن.')} action={t('Clear', 'امسح')} onAction={() => setQ('')} />}
      </> : <>
        {me.searches.length > 0 && <View style={{ gap: sp.x1 }}><View style={s.between}><Txt v="label">{t('Recent', 'الأخيرة')}</Txt><IconButton name="bin" label={t('Clear recent searches', 'امسح عمليات البحث')} onPress={() => setMe({ searches: [] })} /></View><View style={[s.wrap, { gap: sp.x2 }]}>{me.searches.map((x) => <Pill key={x} title={x} onPress={() => setQ(x)} />)}</View></View>}
        <View style={{ gap: sp.x1 }}><Txt v="label">{t('Ideas', 'أفكار')}</Txt><View style={[s.wrap, { gap: sp.x2 }]}>{ideas.map((x) => <Pill key={x} title={x} onPress={() => setQ(x)} />)}</View></View>
        <View><Txt v="label">{t('People order these', 'الأكثر طلبًا')}</Txt><View style={[s.wrap, { columnGap: sp.x5 }]}>{popular.map((p) => <View key={p.id} style={{ width: cell }}><ProductRow product={p} /></View>)}</View></View>
      </>}
    </Page>
  )
}
