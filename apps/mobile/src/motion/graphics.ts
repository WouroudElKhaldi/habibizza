import { Platform } from 'react-native'

/**
 * Can this device draw moving pictures on its graphics card? Phones can. A browser without one either has no WebGL at all,
 * and Skia then breaks the whole page, or the processor draws in its place: slow, hard on the battery, and Chrome complains in the console.
 * There the still pictures do the work.
 */
export const canDraw = Platform.OS !== 'web' || hasCard()

function hasCard() {
  const gl: WebGL2RenderingContext | null = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  if (!gl) return false
  // Chrome does not count its own SwiftShader as a "major performance caveat", so the name is asked too. Firefox gives it at once and complains about the extension.
  let name = String(gl.getParameter(gl.RENDERER))
  const more = name === 'WebKit WebGL' && gl.getExtension('WEBGL_debug_renderer_info')
  if (more) name = String(gl.getParameter(more.UNMASKED_RENDERER_WEBGL))
  // Browsers allow few of these at a time, so this one goes at once.
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|softpipe|microsoft basic render/i.test(name)
}
