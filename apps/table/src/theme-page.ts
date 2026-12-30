import { tokens } from '@hbz/tokens'

/** Shared with the staff screens on the same address. */
export const KEY = 'habibizza-theme'
/** Only for this window: the colours of the phone app a guest came from. */
export const HERE = 'hbz-theme'
/** Only for this window: large text, as chosen here or in the phone app. */
export const BIG = 'hbz-big'
export const pageColour = { light: tokens.color.bg, dark: tokens.dark.bg }
/** Runs in <head> before anything is painted, so a dark page never flashes white. */
export const themeScript = `try{var c=sessionStorage.getItem('${HERE}')||localStorage.getItem('${KEY}');if(sessionStorage.getItem('${BIG}'))document.documentElement.dataset.big='1'}catch(e){}document.documentElement.dataset.theme=c==='dark'||c==='light'?c:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'`
