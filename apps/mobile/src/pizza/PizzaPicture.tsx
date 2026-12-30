import { memo, useEffect, useState } from 'react'
import { Image, PixelRatio, Platform, View } from 'react-native'
import { hash, iconOf, still, stillNow, type PizzaScene } from '@hbz/pizza'
import { useColors } from '../ui/theme'
import { artUri, loadArt } from './art'
import { files } from './files'
import { stillUri } from './record'
import { SMALL, stills } from './stills'

const kept = new Map<string, string>()
/** The last picture of a scene in any size: shown at once while the right size is being made. */
const any = new Map<string, string>()
/** The phone paints these itself: big ones a little less fine, because that costs much time and is hardly seen. */
const pxOf = (size: number) => Math.round(size * Math.min(PixelRatio.get(), Platform.OS === 'web' || size <= 64 ? 3 : 2))
/** The pizzas of the menu come finished with the app. */
const finished = (key: string, size: number) => { const f = Platform.OS === 'web' ? undefined : stills[hash(key)]; return f && f[size * PixelRatio.get() <= SMALL * 1.1 ? 0 : 1] }
const readyNow = (scene: PizzaScene, px: number, baked: boolean) => (Platform.OS === 'web' ? stillNow(scene, px, baked) : kept.get(JSON.stringify([scene, px, baked])))
async function make(scene: PizzaScene, px: number, baked: boolean) {
  if (Platform.OS === 'web') return still(scene, px, artUri, baked)
  await loadArt(scene, !baked)
  const key = JSON.stringify([scene, px, baked]), uri = kept.get(key) ?? stillUri(scene, px, baked)
  kept.set(key, uri)
  if (kept.size > 80) kept.delete(kept.keys().next().value ?? '')
  return uri
}

/** Still pizza picture: cheap, for lists and small places. The moving one is PizzaCanvas. */
export const PizzaPicture = memo(function PizzaPicture({ scene, size, baked = true }: { scene: PizzaScene; size: number; baked?: boolean }) {
  const c = useColors(), px = pxOf(size), key = JSON.stringify(scene), file = baked ? finished(key, size) : undefined
  // The picture before stays until the new one is painted: no flash.
  const [uri, set] = useState(() => readyNow(scene, px, baked) ?? any.get(key + baked))
  useEffect(() => {
    if (file) return
    let on = true
    const now = JSON.parse(key) as PizzaScene, ready = readyNow(now, px, baked), show = (u: string) => { any.delete(key + baked); any.set(key + baked, u); if (any.size > 40) any.delete(any.keys().next().value ?? ''); if (on) set(u) }
    if (ready) show(ready)
    else { const near = any.get(key + baked); if (near) set(near); make(now, px, baked).then(show, () => undefined) }
    return () => { on = false }
  }, [key, px, baked, file])
  if (file) return <Image aria-hidden accessible={false} fadeDuration={0} source={file} style={{ width: size, height: size }} />
  if (!uri) return <View style={{ width: size, height: size, padding: size * 0.045 }}><View style={{ flex: 1, borderRadius: size, backgroundColor: c.peach }} /></View>
  return <Image aria-hidden accessible={false} fadeDuration={0} source={{ uri }} style={{ width: size, height: size }} />
})

/** One ingredient, for buttons and lists. */
export function IngredientPicture({ id, size }: { id: string; size: number }) {
  const name = iconOf(id)
  return name ? <Image aria-hidden accessible={false} fadeDuration={0} source={files[name]} resizeMode="contain" style={{ width: size, height: size }} /> : <View style={{ width: size, height: size }} />
}
