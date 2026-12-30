import { useWindowDimensions } from 'react-native'
import { sp } from './theme'

/** The column of a phone; the widest a form, a sheet or a long text gets; the widest the whole app gets. */
export const PHONE = 480, FORM = 640
const APP = 1400
/**
 * The part of the window the app uses, and where it begins.
 * `wide`: a tablet or an unfolded phone. A phone on its side is as wide but low, so it keeps the phone column.
 * `side`: about as wide as high or wider, so two things stand side by side better than one above the other.
 */
export function useFrame() {
  const window = useWindowDimensions(), { height } = window, wide = window.width >= 600 && height >= 500, width = Math.min(window.width, wide ? APP : PHONE)
  return { width, height, left: (window.width - width) / 2, wide, side: wide && width > height * 0.8 }
}
/** Cards or rows in a list: one on a phone, two or three next to each other on a wide screen. */
export function useColumns(edge: number, gap: number = sp.x3) {
  const { width, wide } = useFrame(), n = !wide ? 1 : width >= 1000 ? 3 : 2
  return { n, cell: Math.floor((width - edge * 2 - gap * (n - 1)) / n) }
}
