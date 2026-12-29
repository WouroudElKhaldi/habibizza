const paths = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5',
  bin: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16.2 16.2L21 21', bell: 'M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 21h4M12 5V3',
  bag: 'M5 8h14l1 12H4zM9 8V7a3 3 0 016 0v1', bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', slice: 'M4 6c5-3 11-3 16 0l-8 15zM5 8c5-2 9-2 14 0M10 12h.01M14 11h.01M12 15h.01',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 8h.01', no: 'M12 3a9 9 0 100 18 9 9 0 000-18zM5.8 5.8l12.4 12.4', warn: 'M12 4l9 16H3zM12 10v4M12 17h.01', flame: 'M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z',
  leaf: 'M5 19C4 10 10 5 20 4c0 10-5 16-14 14M5 19c2-5 5-8 9-10', water: 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z', person: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-5 4-7 8-7s7 2 8 7',
  cash: 'M3 6h18v12H3zM12 9a3 3 0 100 6 3 3 0 000-6zM6 9v.01M18 15v.01', phone: 'M7 3h10v18H7zM11 18h2', offline: 'M3 3l18 18M5 12a10 10 0 014-2.4M2 8.5A15 15 0 017 6M19 12a10 10 0 00-4-2.6M22 8.5A15 15 0 0011 5M9 15.500a4.500 4.500 0 016 0M12 19h.01', edit: 'M4 20l1-4L16 5l3 3L8 19z', clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
} as const
export type IconName = keyof typeof paths
export function Icon({ name, size = 'md' }: { name: IconName; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return <svg className={`ui-icon ui-icon-${size}${name === 'back' || name === 'next' ? ' ui-flip' : ''}`} viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
}
