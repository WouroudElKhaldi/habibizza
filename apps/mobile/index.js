// Skia needs its WebAssembly file before any screen is loaded. Phones have it built in.
import { Platform } from 'react-native'

if (Platform.OS === 'web') {
  const { LoadSkiaWeb } = require('@shopify/react-native-skia/lib/module/web')
  // EXPO_BASE_URL is '/app' in the copy the dashboard serves, and empty on port 8081.
  LoadSkiaWeb({ locateFile: () => `${process.env.EXPO_BASE_URL ?? ''}/canvaskit.wasm` }).then(() => require('expo-router/entry'))
} else {
  require('expo-router/entry')
}
