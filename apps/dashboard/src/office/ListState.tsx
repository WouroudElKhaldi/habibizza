'use client'
import type { ReactNode } from 'react'
import type { Text } from '@/lib/api'
import { useBusy, usePick, useT } from '@/lib/store'
import { Button, Empty, Skeleton } from '@/ui'
import type { IconName } from '@/ui/icons'

/** Around a list of the server: still loading, not answered, empty, or the list with the way to older ones. */
export function ListState({ list, icon, none, children }: { list: { items: unknown[] | undefined; failed: Text | undefined; again: () => Promise<void>; more: (() => Promise<void>) | undefined }; icon: IconName; none: string; children: ReactNode }) {
  const t = useT(), say = usePick(), [busy, run] = useBusy()
  if (!list.items) return list.failed ? <Empty icon="alert" title={say(list.failed)}><Button tone="dark" onClick={() => void list.again()}>{t('Try again', 'حاول مجددًا')}</Button></Empty> : <Skeleton rows={6} />
  return <>
    {list.failed && <p className="offline-bar" role="status">{t('No answer from the server. You see the last list we received.', 'لا جواب من الخادم. ترى آخر قائمة وصلتنا.')}</p>}
    {list.items.length ? children : <Empty icon={icon} title={none} />}
    {list.more && <Button disabled={busy} onClick={() => run(list.more ?? (() => Promise.resolve()))}>{t('Show older', 'الأقدم')}</Button>}
  </>
}
