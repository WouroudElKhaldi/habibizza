import { colorsOf, tokens } from '@hbz/tokens'

/** The same name on the table page: both share one address, so one choice counts everywhere. */
export const THEME = 'habibizza-theme'
export const pageColor = { light: tokens.color.bg, dark: tokens.dark.bg }
/** Runs before anything is painted, so a dark page never flashes white. */
export const themeScript = `try{var c=localStorage.getItem('${THEME}')}catch(e){}document.documentElement.dataset.theme=c==='dark'||c==='light'?c:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'`

/** Colours as CSS variables, for one part of a page. */
export const cssColors = (colors: Record<string, string>) => Object.fromEntries(Object.entries(colors).map(([k, v]) => ['--' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), v]))
/** Receipts and table codes are paper: always light, on the screen and in print. */
export const paper = cssColors(colorsOf({}, 'light'))
