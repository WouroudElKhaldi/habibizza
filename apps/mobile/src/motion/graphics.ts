import { Platform } from 'react-native'

/**
 * Can this device draw moving pictures on its graphics card? Phones can. A browser without one either has no WebGL at all,
 * and Skia then breaks the whole page, or it copies every single frame back through the processor and complains in the console.
 * There the still pictures do the work.
 */
export const canDraw = Platform.OS !== 'web' || hasCard()

function hasCard() {
  // Null without WebGL, and also when it would only be pretended by the processor.
  const gl: WebGL2RenderingContext | null = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  // Browsers allow few of these at a time, so this one goes at once.
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return gl !== null
}
