import { useRef } from 'react'
import { View, type HostInstance } from 'react-native'
import { halalFor, type Product } from '@hbz/fixtures'
import { useApp } from '../state/app'
import { HalalMark, IconButton, Press, Price } from '../ui/controls'
import { tokens } from '@hbz/tokens'
import { rad, s, shadow, sp, Txt, useColors, useScale } from '../ui/theme'
import { defaultPick, fromPrice, soldOut } from './data'
import { useOpenProduct } from './Grow'
import { ProductPicture } from './pictures'
import { useUi } from '../state/ui'

/** Tapping a pizza shows it big, next to its closest relatives; the plus adds it as it is. */
export function ProductTile({ product, width }: { product: Product; width: number }) {
  const { lang, world, t } = useApp(), { add } = useUi(), c = useColors(), open = useOpenProduct(), picture = useRef<HostInstance | null>(null), i = lang === 'ar' ? 1 : 0, out = soldOut(world, product)
  // Large words on the narrowest phones: a little smaller, so that no name breaks in the middle.
  const small = useScale() > 1 && width < 150
  return (
    <View style={[shadow.card, { width, backgroundColor: c.surface, borderRadius: rad.lg, padding: sp.x3, gap: sp.x2, opacity: out ? 0.6 : 1 }]}>
      <Press label={product.name[i]} onPress={() => open(product, picture)} style={{ gap: sp.x2 }}>
        <View style={s.center}><View ref={picture} collapsable={false}><ProductPicture product={product} size={width - sp.x3 * 2 - 12} /></View></View>
        <HalalMark halal={halalFor(product)} size="short" />
        <Txt v="label" numberOfLines={2} style={{ /* lint-ok: two lines, so prices line up */ minHeight: 40, ...(small ? { fontSize: tokens.type.label[0] * 1.15 } : {}) }}>{product.name[i]}</Txt>
      </Press>
      <View style={s.between}>
        {out ? <Txt v="caption" c="danger" w={700}>{t('Sold out', 'نفد')}</Txt> : <View><Txt v="caption" c="textMuted">{product.variants.length > 1 ? t('from', 'من') : ' '}</Txt><Price minor={fromPrice(world, product)} v="label" /></View>}
        {!out && <IconButton name="plus" tone="filled" label={t(`Add ${product.name[0]}`, `أضف ${product.name[1]}`)} onPress={() => add(defaultPick(product))} />}
      </View>
    </View>
  )
}
export function ProductRow({ product, note, onOpen }: { product: Product; note?: string; /** For a row inside a sheet, which must get out of the way. */ onOpen?: () => void }) {
  const { lang, world, t } = useApp(), { add } = useUi(), c = useColors(), open = useOpenProduct(), picture = useRef<HostInstance | null>(null), i = lang === 'ar' ? 1 : 0, out = soldOut(world, product)
  return (
    <View style={[s.row, { gap: sp.x3, paddingVertical: sp.x2, borderBottomWidth: 1, borderColor: c.border, opacity: out ? 0.6 : 1 }]}>
      <View style={s.fill}><Press label={product.name[i]} onPress={() => { open(product, picture); onOpen?.() }} style={[s.row, { gap: sp.x3 }]}>
        <View ref={picture} collapsable={false}><ProductPicture product={product} size={72} /></View>
        <View style={[s.fill, { gap: sp.x1 }]}><Txt v="label">{product.name[i]}</Txt><Txt v="caption" c="textMuted" numberOfLines={2}>{note ?? product.description[i]}</Txt><View style={[s.row, { gap: sp.x2 }]}><HalalMark halal={halalFor(product)} size="short" />{out ? <Txt v="caption" c="danger" w={700}>{t('Sold out', 'نفد')}</Txt> : <Price minor={fromPrice(world, product)} v="label" />}</View></View>
      </Press></View>
      {!out && <IconButton name="plus" tone="filled" label={t(`Add ${product.name[0]}`, `أضف ${product.name[1]}`)} onPress={() => add(defaultPick(product))} />}
    </View>
  )
}
