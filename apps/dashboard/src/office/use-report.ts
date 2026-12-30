import { useEffect, useState } from 'react'
import type { Text } from '@/lib/api'
import { fromServer } from '@/lib/server'
import { staffApi as api } from '@/lib/staff'
import { useNow, useWorld } from '@/lib/store'
import { dayStarts, reportFromServer } from './money-from-server'
import { usePlaces } from '@/lib/places'
import { branchName } from '@/lib/api'
import { useMyBranches } from '@/shell/Branches'
import { lateNow, report, type Range, type Reported } from './report'

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }).format(new Date())
async function ask(branchId: string, days: Range, signal: AbortSignal) {
  const one = (report: 'sales' | 'payments' | 'products', from?: string) => api.get('/staff/reports/{report}', { path: { report }, query: { branchId, ...(from ? { from } : {}) }, signal }), from = days === 1 ? dayStarts(today()) : undefined
  return reportFromServer(days, ...(await Promise.all([one('sales'), one('payments', from), one('products', from)])))
}

/** The figures of this branch. Undefined until the server answered; `failed` when it gave none. */
export function useReport(days: Range, may = true): { r: Reported | undefined; failed: boolean; again: () => void } {
  const w = useWorld(), now = useNow(), [got, setGot] = useState<{ of: string; r?: Reported; failed?: boolean }>(), [turn, setTurn] = useState(0), of = `${w.branch} ${days}`
  useEffect(() => {
    if (!fromServer || !may) return
    const off = new AbortController(), read = () => ask(w.branch, days, off.signal).then((r) => setGot({ of, r }), () => { if (!off.signal.aborted) setGot((old) => (old?.of === of && old.r ? old : { of, failed: true })) })
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void read() }, 60_000)
    void read()
    return () => { off.abort(); clearInterval(timer) }
  }, [w.branch, days, of, may, turn])
  const mine = got?.of === of ? got : undefined
  return fromServer ? { r: mine?.r, failed: !!mine?.failed, again: () => { setGot(undefined); setTurn((x) => x + 1) } } : { r: report(w, now, days), failed: false, again: () => {} }
}

type BranchDay = { id: string; name: Text; sales: number; orders: number; /** The server does not count them for other branches. */ late?: number }
/** Today in every branch this person may see. */
export function useBranchDays(may: boolean): BranchDay[] {
  const now = useNow(), mine = useMyBranches(), { places } = usePlaces(), [got, setGot] = useState<BranchDay[]>([]), ids = places.map((p) => p.branch.id).join()
  useEffect(() => {
    if (!fromServer || !may || !places.length) return
    const off = new AbortController(), read = () => Promise.all(places.map(async ({ branch: b }): Promise<BranchDay> => {
      const today = reportFromServer(1, await api.get('/staff/reports/{report}', { path: { report: 'sales' }, query: { branchId: b.id }, signal: off.signal }))
      return { id: b.id, name: [b.name, b.nameAr ?? b.name], sales: today.sales, orders: today.orders }
    })).then(setGot, () => undefined)
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void read() }, 60_000)
    void read()
    return () => { off.abort(); clearInterval(timer) }
  }, [ids, may]) // eslint-disable-line react-hooks/exhaustive-deps
  return fromServer ? got : mine.map((b) => { const r = report(b, now, 1); return { id: b.branch, name: branchName(b), sales: r.sales, orders: r.orders, late: lateNow(b, now).length } })
}
