'use client'
import { useState, type ReactNode } from 'react'
import type { Schemas } from '@hbz/contracts'
import { productFromServer, type Product } from '@/lib/api'
import { refusal } from '@/lib/connect'
import { usePlaces } from '@/lib/places'
import { staffApi as api } from '@/lib/staff'
import { useBusy, usePick, useT } from '@/lib/store'
import { ListState } from '@/office/ListState'
import { Page } from '@/office/parts'
import { useList } from '@/office/use-list'
import { Button, Dialog, Icon, Pizza, Skeleton } from '@/ui'
import { toast } from '@/ui/toast'

/** Dishes that were put away. Old orders still name them, so they are never deleted. */
export function Archive({ tabs }: { tabs: ReactNode }) {
  const t = useT(), { here } = usePlaces()
  return <Page intro={t('Dishes you no longer sell. Bring one back whenever you like.', 'أطباق لم تعد تبيعها. أعد أيًا منها متى شئت.')}>{tabs}{here ? <List branchId={here.branch.id} /> : <Skeleton />}</Page>
}
function List({ branchId }: { branchId: string }) {
  const t = useT(), say = usePick(), [busy, run] = useBusy(), list = useList<Schemas['StaffProduct']>((cursor, signal) => api.get('/staff/products', { query: { branchId, archived: true, limit: 50, ...(cursor ? { cursor } : {}) }, signal }), branchId)
  const back = (p: Product) => run(async () => {
    try { await api.post('/staff/products/{id}/restore', { path: { id: p.id } }); toast({ text: [`${p.name[0]} is back under Dishes, switched off. Check its price, then switch it on.`, `عادت ${p.name[1]} إلى الأطباق، مخفية. راجع سعرها ثم أظهرها.`], tone: 'good' }) } catch (e) { toast({ text: refusal(e), tone: 'bad' }) }
    await list.again()
  })
  return (
    <ListState list={list} icon="slice" none={t('Nothing is put away.', 'لا أطباق في الأرشيف.')}><ul className="menu-list">{list.items?.map((r) => { const p = productFromServer(r.product, { categories: [], groups: r.product.groups }, true); return (
      <li key={p.id} className="card menu-row is-hidden"><span className="menu-open"><Pizza product={p} /><b className="label grow">{say(p.name)}</b></span><Button icon="undo" disabled={busy} onClick={() => back(p)} aria-label={t(`Bring back ${p.name[0]}`, `أعد ${p.name[1]}`)}>{t('Bring back', 'أعده')}</Button></li>) })}</ul></ListState>
  )
}

export function PutAway({ product: p, onDone, onClose }: { product: Product; onDone: () => void; onClose: () => void }) {
  const t = useT(), [busy, run] = useBusy()
  const put = () => run(async () => { try { await api.delete('/staff/products/{id}', { path: { id: p.id } }) } catch (e) { toast({ text: refusal(e), tone: 'bad' }); return } toast({ text: [`${p.name[0]} is in the archive.`, `${p.name[1]} في الأرشيف.`], tone: 'good' }); onDone() })
  return (
    <Dialog title={t(`Put ${p.name[0]} away?`, `نقل ${p.name[1]} إلى الأرشيف؟`)} onClose={onClose} footer={<><Button onClick={onClose}>{t('Keep it', 'إبقاء')}</Button><Button tone="danger" disabled={busy} onClick={put}>{t('Put it away', 'انقله إلى الأرشيف')}</Button></>}>
      <p className="effect"><Icon name="alert" />{t('It leaves the menu in all branches at once. Old orders keep it, and you can bring it back from the archive.', 'يختفي من القائمة في كل الفروع فورًا. تحتفظ به الطلبات القديمة، ويمكنك إعادته من الأرشيف.')}</p>
    </Dialog>
  )
}
