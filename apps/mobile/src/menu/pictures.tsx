import { Image } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { dishOf } from '@hbz/pizza'
import { sketchOf, type Pick, type Product } from '@hbz/fixtures'
import { files } from '../pizza/files'
import { PizzaPicture } from '../pizza/PizzaPicture'
import { useApp } from '../state/app'
import { useColors } from '../ui/theme'
import { defaultPick, isPizza, sceneFor } from './data'

export { IngredientPicture } from '../pizza/PizzaPicture'
export function ProductPicture({ product, pick, size }: { product: Product; pick?: Pick; size: number }) {
  const { world } = useApp(), c = useColors(), scene = isPizza(product) ? sceneFor(world, pick ?? defaultPick(product)) : undefined, dish = dishOf(product.slug)
  if (scene) return <PizzaPicture scene={scene} size={size} />
  if (dish) return <Image aria-hidden accessible={false} source={files[dish]} resizeMode="contain" style={{ width: size, height: size }} />
  return <Svg aria-hidden width={size} height={size} viewBox="-6 -6 60 60">{sketchOf(product).map(([d, fill]) => <Path key={d} d={d} fill={c[fill]} />)}</Svg>
}
