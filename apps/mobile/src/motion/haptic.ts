import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

export type HapticKind = 'light' | 'tick' | 'success' | 'error'
let on = true
/** For the vibration switch in the phone settings. */
export const setHaptics = (v: boolean) => { on = v }

export function haptic(kind: HapticKind) {
  if (!on || Platform.OS === 'web') return
  // The printer ticks are pleasant only on iPhone motors.
  if (kind === 'tick') { if (Platform.OS === 'ios') Haptics.selectionAsync().catch(() => {}); return }
  const run = kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    : Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error)
  run.catch(() => {})
}
