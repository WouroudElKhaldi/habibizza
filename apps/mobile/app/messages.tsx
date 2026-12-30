import { useIsFocused, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useApp } from '../src/state/app'
import { Press } from '../src/ui/controls'
import { useColumns } from '../src/ui/frame'
import { Icon } from '../src/ui/Icon'
import { Card, Empty, Page } from '../src/ui/layout'
import { rad, s, sp, sz, Txt, useColors } from '../src/ui/theme'

/** What the restaurant wrote about my orders. Seeing the list is reading it; the marks stay until you leave. */
export default function Messages() {
  const { t, lang, me, setMe, messages: list } = useApp(), c = useColors(), router = useRouter(), focused = useIsFocused(), i = lang === 'ar' ? 1 : 0, { cell } = useColumns(sp.x5, sp.x4)
  const [since, setSince] = useState(me.messagesSeen), newest = list[0]?.at ?? 0
  useEffect(() => { if (focused && newest > me.messagesSeen) setMe({ messagesSeen: newest }) }, [focused, newest, me.messagesSeen, setMe])
  useEffect(() => { if (!focused) setSince(me.messagesSeen) }, [focused, me.messagesSeen])
  const when = (ms: number) => new Date(ms).toLocaleString(i ? 'ar-LB-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  return (
    <Page title={t('Messages', 'الرسائل')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/me'))} full>
      {!list.length && <Empty icon="bell" title={t('No messages yet', 'لا رسائل بعد')} text={t('When something happens with your order, you read it here.', 'عندما يتغير شيء في طلبك، تقرأه هنا.')} />}
      <View style={[s.wrap, { gap: sp.x4 }]}>{list.map((m) => { const fresh = m.at > since; return (
        <View key={m.id} style={{ width: cell }}><Press label={`${fresh ? t('New: ', 'جديد: ') : ''}${m.title[i]}. ${m.body[i]}`} onPress={() => router.push(`/order/${m.orderId}`)}><Card style={[s.row, { minHeight: sz.button }]}>
          <View style={[s.fill, { gap: sp.x1 }]}><View style={[s.wrap, { gap: sp.x2, alignItems: 'center' }]}><Txt v="label">{m.title[i]}</Txt>{fresh && <View style={{ borderRadius: rad.full, backgroundColor: c.tomato, paddingHorizontal: sp.x2 }}><Txt v="caption" c="onTomato" w={700}>{t('New', 'جديد')}</Txt></View>}</View><Txt>{m.body[i]}</Txt><Txt v="caption" c="textMuted">{when(m.at)}</Txt></View>
          <Icon name="chevron" color={c.textMuted} rtl={lang === 'ar'} />
        </Card></Press></View>) })}</View>
    </Page>
  )
}
