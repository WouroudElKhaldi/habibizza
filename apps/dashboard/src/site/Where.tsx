'use client'
import { branchName, isOpen, openBranches } from '@/lib/api'
import { setSiteBranch, useBranches, useNow, usePick, useT, useWorld } from '@/lib/store'
import { cx } from '@/ui'

/** Which branch the visitor means. Hours, map, phone and delivery on the website follow it. Nothing to choose with one branch. */
export function Where() {
  const t = useT(), say = usePick(), w = useWorld(), now = useNow(), all = useBranches(), list = openBranches(w)
  if (list.length < 2) return null
  return (
    <div className="where" role="group" aria-label={t('Choose a branch', 'اختر فرعًا')}>
      {list.map((b) => { const view = all.find((x) => x.branch === b.id), open = !!view && isOpen(view, now); return (
        <button key={b.id} type="button" className="where-one" aria-pressed={b.id === w.branch} onClick={() => setSiteBranch(b.id)}>
          <b>{say(branchName(w, b.id))}</b><span><i className={cx(open && 'is-open')} />{open ? t('Open now', 'مفتوح الآن') : t('Closed right now', 'مغلق الآن')}</span>
        </button>) })}
    </div>
  )
}
