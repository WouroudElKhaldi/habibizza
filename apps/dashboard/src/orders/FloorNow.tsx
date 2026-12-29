'use client'
import { PlanMap } from '@hbz/ui'
import { tableState, type Table, type TableState, type World } from '@/lib/api'
import { counted, guests, seats } from '@/lib/format'
import { useLang, usePick, useT, useWorld } from '@/lib/store'
import { cx } from '@/ui'
import { isWaitingApproval, stateName } from './TableSheet'

const states: TableState[] = ['FREE', 'ORDERING', 'WAITING', 'EATING', 'BILL', 'NEEDS_HELP']
const party = (w: World, x: Table) => (x.sessionId ? w.sessions[x.sessionId] : undefined)
const approve = (w: World, x: Table) => { const s = party(w, x); return !!s && isWaitingApproval(w.orders, s) }

/** The restaurant as it stands, with what every table is doing right now. */
export function FloorNow({ onOpen }: { onOpen: (tableId: string) => void }) {
  const t = useT(), say = usePick(), w = useWorld(), [lang] = useLang()
  const urgent = (x: Table) => approve(w, x) || tableState(w, x) === 'NEEDS_HELP'
  return (
    <div className="stack-s">
      <PlanMap floors={w.plan.floors} lang={lang} least={0.6} // a table for two is then 48 pixels wide
        counts={w.plan.floors.map((f) => w.tables.filter((x) => urgent(x) && f.spots.some((s) => s.tableId === x.id)).length)}
        table={(id) => {
          const x = w.tables.find((y) => y.id === id)
          if (!x) return undefined
          const state = tableState(w, x), s = party(w, x), word = approve(w, x) ? t('Approve', 'بحاجة لموافقة') : say(stateName[state])
          return { number: x.number, seats: x.seats, look: cx(`floor-${state}`, approve(w, x) && 'floor-approve'), onClick: () => onOpen(x.id), ...(state === 'FREE' ? {} : { badge: word }),
            label: `${t(`Table ${x.number}`, `طاولة ${x.number}`)}: ${word}, ${s ? t(s.guests.length === 1 ? '1 guest' : `${s.guests.length} guests`, counted(s.guests.length, guests)) : t(x.seats === 1 ? '1 seat' : `${x.seats} seats`, counted(x.seats, seats))}` }
        }} />
      <ul className="plan-legend">{states.map((k) => <li key={k}><i className={`floor-${k}`} />{say(stateName[k])} <b className="num">{w.tables.filter((x) => tableState(w, x) === k).length}</b></li>)}</ul>
    </div>
  )
}
