import { useState } from 'react'
import { View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { halalFor, optionCatalog, priceOf, type Pick, type Product } from '@hbz/fixtures'
import { formatMoney, halalLabel, moneyInText } from '@hbz/shared'
import { ms, useTimedValue } from '../motion'
import { useApp } from '../state/app'
import { Icon } from '../ui/Icon'
import { Button, HalalMark, Press, Price } from '../ui/controls'
import { rad, s, sp, sz, Txt, useColors, useScale } from '../ui/theme'
import { halalIn, nameOf } from './data'
import { IngredientPicture } from './pictures'
import type { Swipe } from './Hero'

export const extraPrice = (key: string) => (['cheese', 'topping', 'extra'] as const).reduce((v, g) => v || (optionCatalog[g].find(([k]) => k === key)?.[1] ?? 0), 0)
export const toggleChoice = (pick: Pick, key: string): Pick => ({ ...pick, choices: pick.choices.some((c) => c.key === key) ? pick.choices.filter((c) => c.key !== key) : [...pick.choices, { key, portion: 'WHOLE', intensity: 'NORMAL' }] })
const NOTCH = 44, NOTCH_W = 172

type Props = { product: Product; pick: Pick; setPick: (p: Pick) => void; onAdd: () => void; onCustomise: () => void; onDetails: () => void; onCrust: () => void; swipe: Swipe; out: string | null }
/** Everything needed to order this pizza, on one card. */
export function OrderCard({ product, pick, setPick, onAdd, onCustomise, onDetails, onCrust, swipe, out }: Props) {
  const c = useColors(), { t, world, lang, rtl } = useApp(), k = useScale(), [box, setBox] = useState({ w: 0, h: 0 })
  const { w, h } = box, r = rad.card, i = lang === 'ar' ? 1 : 0
  // Large words or a narrow phone: size and crust, then extras, each get a row of their own.
  const inner = w - sp.x4 * 2, stack = k > 1 || inner < 290, notch = k > 1 ? 206 : NOTCH_W, room = stack ? inner : inner - 98 - sp.x2, fits = w ? Math.min(4, Math.floor(room / (50 * k))) : 0
  const words = useAnimatedStyle(() => { const v = swipe.p.value, side = swipe.dir.value * (rtl ? -1 : 1); return { opacity: Math.abs(1 - 2 * v), transform: [{ translateX: v < 0.5 ? -side * v * 90 : side * (1 - v) * 90 }] } })
  const added = pick.choices.length, extra = pick.choices.reduce((n, x) => n + extraPrice(x.key), 0)
  const on = product.base.split ? [] : [...product.base.toppings, ...product.base.cheese].filter((x) => x !== 'mozzarella').slice(0, 3)
  return (
    <View style={{ marginHorizontal: sp.x4 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {w > 0 && <Svg width={w} height={h} style={[{ position: 'absolute', top: 0, start: 0 }, rtl && { transform: [{ scaleX: -1 }] }]}>
        <Path fill={c.brand} d={`M0 ${NOTCH + r}Q0 ${NOTCH} ${r} ${NOTCH}H${notch - 18}Q${notch} ${NOTCH} ${notch} ${NOTCH - 18}V22Q${notch} 0 ${notch + 22} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}Z`} />
      </Svg>}
      <View style={[s.row, { height: NOTCH }]}>
        <View style={{ width: notch - 6 }}><HalalMark halal={halalFor(product, pick)} size="short" /></View>
        <Press onPress={onDetails} label={t(`About ${product.name[0]}`, `عن ${product.name[1]}`)} style={[s.row, { gap: sp.x1, minHeight: sz.touch, paddingStart: sp.x4 }]}>
          {product.rating !== null && <><Icon name="star" size={14} color={c.gold} /><Txt v="caption" c="onBrand" w={700}>{product.rating}</Txt></>}
          {product.kcal > 0 && w - notch > 165 && <Txt v="caption" c="onBrandMuted">{t(`· ${product.kcal} kcal`, `· ${product.kcal} سعرة`)}</Txt>}
          <Icon name="info" size={16} color={c.onBrandMuted} />
        </Press>
      </View>
      <View style={{ paddingHorizontal: sp.x4, paddingBottom: sp.x4, gap: sp.x3, paddingTop: sp.x2 }}>
        <View style={[s.row, { alignItems: 'flex-start', gap: sp.x3 }]}>
          <Animated.View style={[s.fill, { height: 58 * k * (lang === 'ar' ? 1.12 : 1), overflow: 'hidden' }, words]}>
            <Txt v="title" w={800} c="onBrand" accessibilityRole="header" numberOfLines={2} style={{ fontSize: 22 * (inner < 290 ? Math.min(k, 1.1) : k) }}>{product.name[i]}</Txt>
            <Txt v="caption" c="onBrandMuted" numberOfLines={1} style={{ marginTop: sp.x1 }}>{on.length ? on.map((x) => nameOf(x)[i]).join(' · ') : product.description[i]}</Txt>
          </Animated.View>
          <Price minor={priceOf(world, pick)} c="onBrand" roll />
        </View>
        <View style={stack ? { gap: sp.x2 } : [s.row, { gap: sp.x2 }]}>
          <SizeSwitch product={product} pick={pick} setPick={setPick} width={stack && w ? inner : undefined} />
          <View style={stack ? undefined : s.fill}><Press onPress={onCrust} label={t('Change the crust', 'غيّر العجينة')} style={[s.row, { height: sz.input, borderRadius: rad.full, backgroundColor: c.brandTrack, paddingHorizontal: stack || inner > 302 ? sp.x2 : sp.x4, gap: sp.x1 }]}>
            {(stack || inner > 302) && <IngredientPicture id={pick.crust ?? product.base.crust} size={30} />}
            <View style={s.fill}><Txt v="caption" c="onBrandMuted" style={{ lineHeight: 15 * k }}>{t('Crust', 'العجينة')}</Txt><Txt v="caption" c="onBrand" w={700} numberOfLines={1} style={{ lineHeight: 17 * k }}>{crustName(product, pick)[i]}</Txt></View>
          </Press></View>
        </View>
        <View style={stack ? { gap: sp.x1 } : [s.row, { gap: sp.x2 }]}>
          <Press onPress={onCustomise} label={t('Customise', 'خصّص')} style={stack ? [s.between, { minHeight: sz.touch }] : { /* lint-ok: the longest label, on two lines */ width: 98, minHeight: sz.touch, justifyContent: 'center' }}>
            <View style={[s.row, { gap: 2 }]}><Txt v="label" c="onBrand">{t('Customise', 'خصّص')}</Txt><Icon name="chevron" size={16} color={c.onBrand} rtl={rtl} /></View>
            <Txt v="caption" c="onBrandMuted">{added ? t(`${added} added${extra ? ` · ${moneyInText(extra, world.settings.currency, lang, '+')}` : ''}`, `أُضيف ${added}${extra ? ` · ${moneyInText(extra, world.settings.currency, lang, '+')}` : ''}`) : t('Tap to add', 'اضغط للإضافة')}</Txt>
          </Press>
          <View style={[s.row, !stack && s.fill, { justifyContent: 'space-between' }]}>
            {product.popularExtras.slice(0, fits).map((key) => <Extra key={key} id={key} on={pick.choices.some((x) => x.key === key)} onPress={() => setPick(toggleChoice(pick, key))} />)}
          </View>
        </View>
        <Button icon={out || stack ? undefined : 'bag'} title={out ?? t('Add to order', 'أضف إلى الطلب')} disabled={!!out} price={out ? undefined : priceOf(world, pick)} onPress={onAdd} />
      </View>
    </View>
  )
}
export const crustName = (p: Product, pick: Pick) => p.groups.find((g) => g.key === 'crust')?.options.find((o) => o.key === (pick.crust ?? p.base.crust))?.name ?? nameOf(pick.crust ?? p.base.crust)

export function SizeSwitch({ product, pick, setPick, light, width }: { product: Product; pick: Pick; setPick: (p: Pick) => void; light?: boolean; width?: number }) {
  const c = useColors(), k = useScale(), { t, rtl } = useApp(), W = width ? (width - 8) / Math.max(1, product.variants.length) : light ? 96 : 56, at = Math.max(0, product.variants.findIndex((v) => v.code === pick.size)), x = useTimedValue(at * W, ms.quick)
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * (rtl ? -1 : 1) }] }))
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('Size', 'الحجم')} style={[s.row, { height: sz.input, borderRadius: rad.full, backgroundColor: light ? c.peach : c.brandTrack, padding: sp.x1 }]}>
      <Animated.View style={[{ position: 'absolute', start: sp.x1, top: sp.x1, width: W, height: sz.input - 2 * sp.x1, borderRadius: rad.full, backgroundColor: light ? c.brand : c.onBrand }, pill]} />
      {product.variants.map((v, i) => (
        <Press key={v.code} role="radio" checked={i === at} label={`${v.name[rtl ? 1 : 0]} ${v.sizeLabel ?? ''}`} onPress={() => setPick({ ...pick, size: v.code })} style={[s.row, { width: W, height: sz.input - 2 * sp.x1, justifyContent: 'center', gap: 3 }]}>
          <Txt v="label" w={800} c={i === at ? (light ? 'onBrand' : 'brand') : light ? 'text' : 'onBrand'}>{light ? v.name[rtl ? 1 : 0] : v.code}</Txt>{(!light || W > 78 * k) && <Txt v="caption" c={i === at ? (light ? 'onBrandMuted' : 'brand') : light ? 'textMuted' : 'onBrandMuted'}>{v.sizeLabel}</Txt>}
        </Press>
      ))}
    </View>
  )
}
function Extra({ id, on, onPress }: { id: string; on: boolean; onPress: () => void }) {
  const c = useColors(), k = useScale(), { world, lang, t } = useApp(), price = extraPrice(id), name = nameOf(id)[lang === 'ar' ? 1 : 0], h = halalIn(id), no = h.status === 'NOT_HALAL'
  const cost = price ? `+${formatMoney(price, world.settings.currency, lang).replace(/[.٫]00/, '')}` : t('Free', 'مجانًا')
  return (
    <Press role="checkbox" checked={on} label={`${name}, ${cost}${no ? t(`, ${halalLabel(h)[0]}`, `، ${halalLabel(h)[1]}`) : ''}`} onPress={onPress} style={{ alignItems: 'center', width: 50 * k }}>
      <View style={[s.center, { width: 46 * k, height: 46 * k, borderRadius: rad.full, backgroundColor: on ? c.surfaceRaised : c.brandTrack, borderWidth: no ? 2 : 0, borderColor: c.nonHalal }]}><IngredientPicture id={id} size={34 * k} /></View>
      {on && <View style={[s.center, { position: 'absolute', top: -2, end: 0, width: sp.x5, height: sp.x5, borderRadius: rad.full, backgroundColor: c.gold }]}><Icon name="check" size={12} stroke={3.5} color={c.onGold} /></View>}
      <Txt v="caption" c="onBrandMuted" numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>{cost}</Txt>
    </Press>
  )
}
