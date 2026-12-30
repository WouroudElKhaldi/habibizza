import { Image, Platform } from 'react-native'
import { Asset } from 'expo-asset'
import { Skia, type SkImage } from '@shopify/react-native-skia'
import { artNames, artOf, type ArtName, type PizzaScene } from '@hbz/pizza'
import { files } from './files'
import { stills } from './stills'

/** Every pizza part as a decoded picture. Loaded when first needed, then kept. */
const ready = new Map<ArtName, SkImage>(), busy = new Map<ArtName, Promise<void>>()
export const artUri = (name: ArtName) => Asset.fromModule(files[name]).uri
export const art = (name: ArtName) => ready.get(name)

function load(name: ArtName) {
  const going = busy.get(name)
  if (going) return going
  const made = (async () => {
    const a = await Asset.fromModule(files[name]).downloadAsync()
    const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(a.localUri ?? a.uri))
    if (image) ready.set(name, image)
  })()
  busy.set(name, made)
  made.catch(() => busy.delete(name))
  return made
}
export const hasArt = (scene: PizzaScene) => artOf(scene).every((n) => ready.has(n))
/** A few at a time, so that a picture somebody waits for does not stand in a long queue. */
async function inTurn<T>(list: T[], atOnce: number, work: (x: T) => Promise<unknown>) {
  const rest = [...list]
  await Promise.all(Array.from({ length: atOnce }, async () => { for (let x = rest.shift(); x !== undefined; x = rest.shift()) await work(x).catch(() => undefined) }))
}
/** The builder calls this when it opens: a tapped topping must not wait for its pictures. */
export function warmChoices(keys: string[]) {
  if (Platform.OS === 'web') return
  const wanted = new Set(keys)
  void inTurn(artNames.filter((n) => !/^(icon|dish)\//.test(n) && !ready.has(n) && wanted.has(n.replace(/^\w+\//, '').replace(/-\d$/, ''))), 6, load)
}
/** Where the pictures come over the network, as in Expo Go, all of them are fetched once in the background and kept on the phone. An installed app has them already. */
export function fetchAllArt() {
  if (Platform.OS === 'web') return
  const address = (file: number) => Image.resolveAssetSource(file)?.uri ?? '', pizzas = Object.values(stills).flatMap((x) => (x ? [x] : []))
  if (!address(files['icon/mozzarella']).startsWith('http')) return
  const shown = artNames.filter((n) => /^(icon|dish)\//.test(n)), parts = artNames.filter((n) => !/^(icon|dish)\//.test(n))
  void inTurn([...pizzas.map((x) => x[0]), ...shown.map((n) => files[n]), ...pizzas.map((x) => x[1])], 4, (f) => Image.prefetch(address(f)))
    .then(() => inTurn(parts, 4, (n) => Asset.fromModule(files[n]).downloadAsync()))
}
export const loadArt = (scene: PizzaScene, raw = true) => Promise.all(artOf(scene, raw).filter((n) => !ready.has(n)).map(load)).then(() => undefined)
