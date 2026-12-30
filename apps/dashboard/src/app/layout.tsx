import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Sans_Arabic, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google'
import type { ReactNode } from 'react'
import '@hbz/tokens/src/tokens.css'
import '@hbz/ui/src/plan.css'
import './base.css'
import './shell.css'
import './floor.css'
import './office.css'
import './plan.css'
import { pageColor, themeScript } from '@/lib/theme-page'
import { Shell } from '@/shell/Shell'

// No generated Arial fallback: it stands before the Arabic font in the list and has Arabic letters, so the Arabic font would never load.
const sans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--f-latin', display: 'swap', adjustFontFallback: false })
const arabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '700'], variable: '--f-arabic', display: 'swap', adjustFontFallback: false })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--f-mono', display: 'swap', adjustFontFallback: false })

export const metadata: Metadata = { title: 'Habibizza staff · الموظفون', description: 'Kitchen, tables, till and management for Habibizza. · المطبخ والطاولات والصندوق والإدارة في حبيبيتزا.', icons: '/brand/icon-256.png' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: pageColor.light }, { media: '(prefers-color-scheme: dark)', color: pageColor.dark }] }

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth" className={`${sans.variable} ${arabic.variable} ${mono.variable}`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body><Shell>{children}</Shell></body></html>
}
