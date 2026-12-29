import jsQR from 'jsqr'
import { useEffect, useRef } from 'react'

export type NoCamera = 'refused' | 'missing'
export type ScannerProps = { onText: (text: string) => void; onReady: () => void; onTrouble: (why: NoCamera) => void }
/** How often a picture is read, and its longest side in pixels: enough for a code that fills a third of it. */
const EVERY = 180, SIDE = 640

/** Reads codes in the browser. The pictures stay in this window; nothing is sent anywhere. */
export function Scanner(p: ScannerProps) {
  const video = useRef<HTMLVideoElement>(null), latest = useRef(p)
  latest.current = p
  useEffect(() => {
    let live = true, stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout> | undefined
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })
    const look = () => {
      const v = video.current
      if (!live || !v || !ctx) return
      if (v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, SIDE / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k)
        canvas.width = w; canvas.height = h; ctx.drawImage(v, 0, 0, w, h)
        const found = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })
        if (found?.data) latest.current.onText(found.data)
      }
      timer = setTimeout(look, EVERY)
    }
    const start = async () => {
      // A page without https has no camera at all.
      if (!navigator.mediaDevices?.getUserMedia) { latest.current.onTrouble('missing'); return }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        const v = video.current
        if (!live || !v) { stream.getTracks().forEach((t) => t.stop()); return }
        v.srcObject = stream; await v.play()
        if (live) { latest.current.onReady(); look() }
      } catch (e) { if (live) latest.current.onTrouble(e instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(e.name) ? 'refused' : 'missing') }
    }
    void start()
    return () => { live = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [])
  return <video ref={video} muted playsInline aria-hidden="true" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
}
