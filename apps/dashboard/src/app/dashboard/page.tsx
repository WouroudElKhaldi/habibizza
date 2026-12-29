'use client'
import Link from 'next/link'
import { People } from '@/shell/Shell'
import { useT } from '@/lib/store'
import { Icon } from '@/ui'

export default function WhoIsWorking() {
  const t = useT()
  return (
    <main className="welcome">
      <header><img className="welcome-mascot" src="/brand/mascot.png" alt="" /><div><h1>{t('Who is working?', 'من يعمل الآن؟')}</h1><p className="muted">{t('Tap your name. You land on your own screen.', 'اضغط على اسمك لتنتقل إلى شاشتك.')}</p></div></header>
      <People />
      <p><Link className="btn" href="/dashboard/demo"><Icon name="columns" /><span>{t('Try the whole restaurant', 'جرّب المطعم كله')}</span></Link></p>
    </main>
  )
}
