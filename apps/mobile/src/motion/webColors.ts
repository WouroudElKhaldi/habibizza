import { Platform } from 'react-native'

// Skia 2.14 on the web always shows its canvas as Display P3, whatever `colorSpace` says, while it paints sRGB values.
// Our tokens then look too strong beside normal views. Ignoring that one setting keeps the browser's own sRGB.
type Gl = { prototype: object }
const gl = (globalThis as { WebGL2RenderingContext?: Gl }).WebGL2RenderingContext
if (Platform.OS === 'web' && gl) Object.defineProperty(gl.prototype, 'drawingBufferColorSpace', { configurable: true, get: () => 'srgb', set: () => {} })
