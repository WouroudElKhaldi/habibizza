import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { IBM_Plex_Sans_Arabic, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google'
import { pageColour, themeScript } from '../src/theme-page'
import '@hbz/tokens/src/tokens.css'
import '@hbz/ui/src/ui.css'
import '@hbz/ui/src/plan.css'
import './table.css'

const latin = Plus_Jakarta_Sans({ adjustFontFallback: false, subsets: ['latin'], variable: '--font-latin' })
const arabic = IBM_Plex_Sans_Arabic({ adjustFontFallback: false, subsets: ['arabic'], weight: ['400', '500', '700'], variable: '--font-arabic' })
const mono = JetBrains_Mono({ adjustFontFallback: false, subsets: ['latin'], variable: '--font-ticket' })

export const metadata: Metadata = { title: 'Habibizza · حبيبيتزا', description: 'Made with love, habibi. صُنعت بحب، حبيبي.', robots: { index: false }, icons: '/brand/icon-256.png' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: pageColour.light }, { media: '(prefers-color-scheme: dark)', color: pageColour.dark }] }

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" dir="ltr" className={`${latin.variable} ${arabic.variable} ${mono.variable}`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body>{children}</body></html>
}
