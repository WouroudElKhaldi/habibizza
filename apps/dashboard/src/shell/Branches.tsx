'use client'
import Link from 'next/link'
import { branchOf, isOpen, worksIn, type World } from '@/lib/api'
import { setBranch, useBranches, useCan, useMe, useNow, usePick, useT, useWorld } from '@/lib/store'
import { Chip, cx, Icon } from '@/ui'

/** The branches the person who is signed in may work in. */
export function useMyBranches(): World[] { const me = useMe(), list = useBranches(); return me ? list.filter((w) => worksIn(me, w.branch)) : [] }

export function BranchState({ w }: { w: World }) {
  const t = useT(), now = useNow()
  if (!branchOf(w)?.active) return <Chip icon="off">{t('Hidden', 'مخفي')}</Chip>
  if (w.settings.paused) return <Chip tone="bad">{t('Paused', 'متوقف مؤقتًا')}</Chip>
  return isOpen(w, now) ? <Chip tone="good">{t('Open now', 'مفتوح الآن')}</Chip> : <Chip>{t('Closed right now', 'مغلق الآن')}</Chip>
}
export function BranchList({ onDone }: { onDone: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), can = useCan(), mine = useMyBranches()
  return (
    <div className="stack">
      {mine.map((b) => <button key={b.branch} type="button" aria-pressed={b.branch === w.branch} className={cx('person', b.branch === w.branch && 'is-on')} onClick={() => { setBranch(b.branch); onDone() }}><Icon name="pin" /><span><b>{say(branchOf(b)?.name ?? ['', ''])}</b><small>{say([b.settings.addressEn, b.settings.addressAr])}</small></span><BranchState w={b} /></button>)}
      {can('branches.manage') && <Link className="btn btn-quiet" href="/dashboard/branches" onClick={onDone}><Icon name="gear" /><span>{t('Manage branches', 'إدارة الفروع')}</span></Link>}
    </div>
  )
}
