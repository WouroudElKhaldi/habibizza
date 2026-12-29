import { useEffect } from 'react'

export type NoCamera = 'refused' | 'missing'
export type ScannerProps = { onText: (text: string) => void; onReady: () => void; onTrouble: (why: NoCamera) => void }

/** Stand-in until the camera packages are installed: it says that there is no camera, and the guest types the number. */
export function Scanner({ onTrouble }: ScannerProps) {
  useEffect(() => onTrouble('missing'), [])
  return null
}
