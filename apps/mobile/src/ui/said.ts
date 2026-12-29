import { Platform, type AccessibilityRole } from 'react-native'

type State = { selected?: boolean; checked?: boolean; disabled?: boolean }
/** What a screen reader says about a control. The web build ignores `accessibilityState`, so the browser gets the words it knows. */
export function said(role: AccessibilityRole, { selected, checked, disabled }: State) {
  if (Platform.OS !== 'web') return { accessibilityState: { disabled: !!disabled, ...(selected !== undefined ? { selected } : {}), ...(checked !== undefined ? { checked } : {}) } }
  // A radio, a box and a switch are checked, a tab is selected, a button is pressed.
  const on = checked ?? selected, name = role === 'tab' ? 'aria-selected' : ['radio', 'checkbox', 'switch'].includes(role) ? 'aria-checked' : 'aria-pressed'
  return { ...(disabled ? { 'aria-disabled': true } : {}), ...(on !== undefined ? { [name]: on } : {}) }
}
