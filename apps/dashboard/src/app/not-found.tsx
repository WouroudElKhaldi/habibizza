'use client'
import Link from 'next/link'
import { useT } from '@/lib/store'
import { Empty } from '@/ui'
export default function NotFound() {
  const t = useT()
  return <main className="welcome"><Empty mascot title={t('There is nothing at this address.', 'لا يوجد شيء في هذا العنوان.')}><Link className="btn btn-dark" href="/">{t('Back to the start', 'العودة إلى البداية')}</Link></Empty></main>
}
