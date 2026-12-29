import Svg, { Path } from 'react-native-svg'
import { tokens } from '@hbz/tokens'

// One hand-drawn set on a 24 grid. "f:" paths are filled, the rest are strokes.
const paths = {
  slice: ['M4 5.5C9 3 15 3 20 5.5L12 21Z', 'M4.9 8.4C9.3 6.4 14.7 6.4 19.1 8.4', 'f:M10 12a1.3 1.3 0 1 0 .01 0Z', 'f:M13.8 10.4a1.2 1.2 0 1 0 .01 0Z', 'f:M12.2 15.4a1.1 1.1 0 1 0 .01 0Z'],
  search: ['M10.5 4a6.5 6.5 0 1 0 .01 0Z', 'M15.5 15.5L20 20'], bag: ['M5 8h14l-1 12H6Z', 'M9 10V7a3 3 0 0 1 6 0v3'], user: ['M12 4a4 4 0 1 0 .01 0Z', 'M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6'],
  scooter: ['M6 15a3 3 0 1 0 .01 0Z', 'M18 15a3 3 0 1 0 .01 0Z', 'M9 18h6l1.6-9H13', 'M15 6h3.5L19 9', 'M4 12h5l1 3'], check: ['M5 12.5l4.5 4.5L19 7.5'], close: ['M6 6l12 12M18 6L6 18'], back: ['M15 5l-7 7 7 7'], chevron: ['M9 5l7 7-7 7'],
  plus: ['M12 5v14M5 12h14'], minus: ['M5 12h14'], bin: ['M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13'], leaf: ['M5 19C4 10 10 4 20 4c0 10-6 16-15 15Z', 'M5 19L14 10'], flame: ['M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2.5-5 .3 2 1.200 3 2 3C11 9 10.500 6 12 3Z'],
  heart: ['M12 20C5 15.500 3.500 11.800 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 2.800-1.500 6.500-8.500 11Z'], heartFill: ['f:M12 20C5 15.500 3.500 11.800 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 2.800-1.500 6.500-8.500 11Z'],
  star: ['f:M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800Z'], clock: ['M12 4a8 8 0 1 0 .01 0Z', 'M12 8v4.500l3 2'], pin: ['M12 21c-5-5-7-8-7-11a7 7 0 0 1 14 0c0 3-2 6-7 11Z', 'M12 7.500a2.500 2.500 0 1 0 .01 0Z'],
  phone: ['M6 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 6 6l1.500-2 4.500 1.500v3a2 2 0 0 1-2 2C11 20 4 13 4 5.500a2 2 0 0 1 2-2Z'], chat: ['M4 5h16v11H11l-4 4v-4H4Z'], home: ['M4 11l8-7 8 7', 'M6 10v10h12V10', 'M10 20v-6h4v6'],
  up: ['M12 19V5M6 11l6-6 6 6'], locate: ['M12 6a6 6 0 1 0 .01 0Z', 'M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4', 'f:M12 10a2 2 0 1 0 .01 0Z'], pencil: ['M5 19l1-4L16 5l3 3L9 18Z', 'M13.500 7.500l3 3'],
  table: ['M3 9h18', 'M5 9l-1 11M19 9l1 11'],
  oven: ['M4 20v-8a8 8 0 0 1 16 0v8Z', 'M8.500 20v-5a3.500 3.500 0 0 1 7 0v5'], cut: ['M4 4l11 11', 'M17 13a4 4 0 1 0 .01 0Z', 'M4 4v4'], box: ['M4 8l8-4 8 4v9l-8 4-8-4Z', 'M4 8l8 4 8-4M12 12v9'], plate: ['M12 4a8 8 0 1 0 .01 0Z', 'M12 8a4 4 0 1 0 .01 0Z'],
  info: ['M12 4a8 8 0 1 0 .01 0Z', 'M12 11v5M12 8v.100'], undo: ['M9 6L5 10l4 4', 'M5 10h9a5 5 0 0 1 0 10h-3'], bell: ['M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15Z', 'M10.500 21h3'], globe: ['M12 4a8 8 0 1 0 .01 0Z', 'M4 12h16M12 4c-5 5-5 11 0 16M12 4c5 5 5 11 0 16'],
  whish: ['M3 7l3.500 10L10 9l3.500 8L17 7', 'M17 12c1.500-1.500 3-1.500 4 0'], cash: ['M3 7h18v10H3Z', 'M12 9.500a2.500 2.500 0 1 0 .01 0Z', 'M6 12h.100M18 12h.100'], qr: ['M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4Z', 'M14 14h2.500v2.500M20 14v3M14 20h3M20 20h.100'],
  sun: ['M12 8a4 4 0 1 0 .010 0Z', 'M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M5.600 18.400l1.100-1.100M17.300 6.700l1.100-1.100'], moon: ['M19.500 14.500A8 8 0 1 1 9.500 4.500 6.500 6.500 0 0 0 19.500 14.500Z'],
  crescent: ['f:M15.500 4.200A8.200 8.200 0 1 0 19.800 15 6.800 6.800 0 0 1 15.500 4.200Z'], warning: ['M12 4l9 16H3Z', 'M12 10v4.500M12 17.300v.100'], grid: ['M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z'], swap: ['M7 4L4 7l3 3M4 7h13M17 14l3 3-3 3M20 17H7'],
  ticket: ['M6 3h12v18l-2-1.500L14 21l-2-1.500L10 21l-2-1.500L6 21Z', 'M9 8h6M9 12h6'], sliders: ['M4 7h9M17 7h3M4 17h3M11 17h9', 'M15 5a2 2 0 1 0 .01 0Z', 'M9 15a2 2 0 1 0 .01 0Z'], cup: ['M6 8h12l-1.500 13h-9Z', 'M5 8h14M12 8l1.500-5H16'], cedar: ['M12 3l3.500 4.500H13.500L18 12h-3l5 5H4l5-5H6l4.500-4.500H8.500Z', 'M12 17v4'],
} satisfies Record<string, string[]>
export type IconName = keyof typeof paths
/** These point somewhere, so they turn around in Arabic. */
const mirrored: IconName[] = ['back', 'chevron', 'undo']

export function Icon({ name, size = tokens.icon.md, color = tokens.color.text, stroke = 2, rtl = false }: { name: IconName; size?: number; color?: string; stroke?: number; rtl?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={[{ flexShrink: 0 }, rtl && mirrored.includes(name) && { transform: [{ scaleX: -1 }] }]}>
      {paths[name].map((d) => d.startsWith('f:') ? <Path key={d} d={d.slice(2)} fill={color} /> : <Path key={d} d={d} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />)}
    </Svg>
  )
}
