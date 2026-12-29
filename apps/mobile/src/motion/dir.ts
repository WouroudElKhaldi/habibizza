import { Platform, type ViewProps, type ViewStyle } from 'react-native'

/** Reading direction for everything inside. The web needs the `dir` attribute, phones need the style. */
export function direction(dir: 'ltr' | 'rtl', style?: ViewStyle): ViewProps {
  return Platform.OS === 'web' ? ({ dir, style } as ViewProps) : { style: { ...style, direction: dir } }
}
