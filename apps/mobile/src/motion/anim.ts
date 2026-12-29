import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import { Easing, ReduceMotion, useReducedMotion as useReducedAtStart, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { springOf, tokens } from '@hbz/tokens'

const [o, io, r] = [tokens.curve.out, tokens.curve.inOut, tokens.curve.route]
export const curves = {
  out: Easing.bezier(o[0], o[1], o[2], o[3]), inOut: Easing.bezier(io[0], io[1], io[2], io[3]), route: Easing.bezier(r[0], r[1], r[2], r[3]),
  linear: Easing.linear, fall: Easing.in(Easing.quad),
}
export const ms = tokens.durationMs
/** Every movement becomes this fade when the phone asks for less motion. */
export const FADE_MS = 150
export const never = ReduceMotion.Never

/** We handle reduced motion ourselves (a short fade), so Reanimated must not skip to the end. */
export function timing(to: number, duration: number, curve: keyof typeof curves = 'out', done?: (finished?: boolean) => void) {
  'worklet'
  return withTiming(to, { duration, easing: curves[curve], reduceMotion: ReduceMotion.Never }, done)
}
export type SpringName = keyof typeof tokens.spring
/** Keeps its speed when the target changes on the way. */
export const spring = (to: number, name: SpringName = 'dock') => withSpring(to, { ...springOf(tokens.spring[name]), reduceMotion: never })

export function useReducedMotion() {
  const [on, set] = useState(useReducedAtStart())
  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) set(v) }, () => {})
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', set)
    return () => { alive = false; sub?.remove() }
  }, [])
  return on
}

/** A number that moves to its target. The first value is shown without moving. */
export function useSpringValue(target: number, name: SpringName = 'dock'): SharedValue<number> {
  const reduced = useReducedMotion()
  const v = useSharedValue(target)
  useEffect(() => { v.value = reduced ? timing(target, FADE_MS) : spring(target, name) }, [target, name, reduced, v])
  return v
}
/** Same, with a duration and a curve. */
export function useTimedValue(target: number, duration: number, curve: keyof typeof curves = 'out'): SharedValue<number> {
  const reduced = useReducedMotion()
  const v = useSharedValue(target)
  useEffect(() => { v.value = timing(target, reduced ? Math.min(duration, FADE_MS) : duration, curve) }, [target, duration, curve, reduced, v])
  return v
}
