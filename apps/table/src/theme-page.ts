import { tokens } from '@hbz/tokens'

/** Shared with the staff screens on the same address. */
export const KEY = 'habibizza-theme'
export const pageColour = { light: tokens.color.bg, dark: tokens.dark.bg }
/** Runs in <head> before anything is painted, so a dark page never flashes white. */
export const themeScript = `try{var c=localStorage.getItem('${KEY}')}catch(e){}document.documentElement.dataset.theme=c==='dark'||c==='light'?c:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'`
