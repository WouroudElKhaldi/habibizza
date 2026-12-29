import { Camera, CameraView } from 'expo-camera'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet } from 'react-native'
import type { ScannerProps } from './Scanner'

/** Reads codes with the phone's own camera. The pictures stay on the phone. */
export function Scanner(p: ScannerProps) {
  const [ok, setOk] = useState(false), latest = useRef(p)
  latest.current = p
  useEffect(() => {
    let live = true
    Camera.requestCameraPermissionsAsync().then((r) => { if (!live) return; if (r.granted) setOk(true); else latest.current.onTrouble('refused') }, () => { if (live) latest.current.onTrouble('missing') })
    return () => { live = false }
  }, [])
  return ok ? <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onCameraReady={() => latest.current.onReady()} onMountError={() => latest.current.onTrouble('missing')} onBarcodeScanned={(r) => latest.current.onText(r.data)} /> : null
}
