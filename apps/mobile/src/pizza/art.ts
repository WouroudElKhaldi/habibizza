import { Asset } from 'expo-asset'
import { Skia, type SkImage } from '@shopify/react-native-skia'
import { artOf, type ArtName, type PizzaScene } from '@hbz/pizza'
import { files } from './files'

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
export const loadArt = (scene: PizzaScene) => Promise.all(artOf(scene).filter((n) => !ready.has(n)).map(load)).then(() => undefined)
