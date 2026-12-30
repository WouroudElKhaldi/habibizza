'use client'
import Link from 'next/link'
import type { Schemas } from '@hbz/contracts'
import { branchName, branchOf, isOpen, worksIn, type Text, type World } from '@/lib/api'
import { fromServer } from '@/lib/server'
import { usePlaces } from '@/lib/places'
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
/** The same for a branch of the server, which also knows holidays. */
export function PlaceState({ p }: { p: Schemas['StaffBranch'] }) {
  const t = useT()
  return !p.isActive ? <Chip icon="off">{t('Hidden', 'مخفي')}</Chip> : p.branch.isPaused ? <Chip tone="bad">{t('Paused', 'متوقف مؤقتًا')}</Chip> : p.branch.isOpenNow ? <Chip tone="good">{t('Open now', 'مفتوح الآن')}</Chip> : <Chip>{t('Closed right now', 'مغلق الآن')}</Chip>
}
/** Which branch this window stands in, and between how many this person can choose. */
export function useHere(): { id: string; name: Text; many: boolean } {
  const w = useWorld(), mine = useMyBranches(), { places, here } = usePlaces()
  if (!fromServer) return { id: w.branch, name: branchName(w), many: mine.length > 1 }
  return { id: here?.branch.id ?? '', name: here ? [here.branch.name, here.branch.nameAr ?? here.branch.name] : ['', ''], many: places.length > 1 }
}
export function BranchList({ onDone }: { onDone: () => void }) {
  const t = useT(), say = usePick(), w = useWorld(), can = useCan(), mine = useMyBranches(), { places, here } = usePlaces()
  return (
    <div className="stack">
      {places.map((p) => <button key={p.branch.id} type="button" aria-pressed={p === here} className={cx('person', p === here && 'is-on')} onClick={() => { setBranch(p.branch.id); onDone() }}><Icon name="pin" /><span><b>{say([p.branch.name, p.branch.nameAr ?? p.branch.name])}</b><small>{say([p.branch.addressLine, p.branch.addressLineAr ?? p.branch.addressLine])}</small></span><PlaceState p={p} /></button>)}
      {!fromServer && mine.map((b) => <button key={b.branch} type="button" aria-pressed={b.branch === w.branch} className={cx('person', b.branch === w.branch && 'is-on')} onClick={() => { setBranch(b.branch); onDone() }}><Icon name="pin" /><span><b>{say(branchOf(b)?.name ?? ['', ''])}</b><small>{say([b.settings.addressEn, b.settings.addressAr])}</small></span><BranchState w={b} /></button>)}
      {can('branches.manage') && <Link className="btn btn-quiet" href="/dashboard/branches" onClick={onDone}><Icon name="gear" /><span>{t('Manage branches', 'إدارة الفروع')}</span></Link>}
    </div>
  )
}
