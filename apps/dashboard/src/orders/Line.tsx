'use client'
import type { ReactNode } from 'react'
import type { Halal, OrderLine } from '@/lib/api'
import { usePick, useT } from '@/lib/store'
import { Avatar, Chip, cx, HalalMark, Money } from '@/ui'
import { lineTitle, otherLabels, stageName } from './order'

export const halalOfLine = (l: Pick<OrderLine, 'halal' | 'haram'>): Halal => (l.halal ? { status: 'HALAL' } : { status: 'NOT_HALAL', because: l.haram })
const stageTone = { QUEUED: 'plain', OVEN: 'warn', SLICE: 'warn', PACK: 'warn', READY: 'good', SERVED: 'info' } as const

/** One dish of an order, outside the kitchen: who, what, how far, how much. */
export function DishRow({ l, guestColor, stage, price = true, end }: { l: OrderLine; guestColor?: number; stage?: boolean; price?: boolean; end?: ReactNode }) {
  const t = useT(), say = usePick()
  return (
    <li className={cx('dish-row', l.voided && 'is-void')}>
      {l.guestName && <Avatar name={l.guestName} {...(guestColor !== undefined ? { color: guestColor } : {})} />}
      <div className="grow">
        <p className="label">{l.qty > 1 && <span className="num">{l.qty} × </span>}{say(lineTitle(l))}</p>
        {(l.removed.length > 0 || otherLabels(l).length > 0) && <p className="small muted">{[...l.removed.map((r) => t(`no ${r[0]}`, `بدون ${r[1]}`)), ...otherLabels(l).map(say)].join(' · ')}</p>}
        <div className="wrap">{stage && !l.voided && <Chip tone={stageTone[l.stage]}>{say(stageName[l.stage])}</Chip>}{l.voided && <Chip tone="bad">{t('Voided', 'ملغى')}</Chip>}{l.gift && <Chip tone="gold">{t('On the house', 'ضيافة')}</Chip>}{!l.halal && <HalalMark halal={halalOfLine(l)} short />}</div>
      </div>
      {price && <Money minor={l.totalMinor} />}
      {end}
    </li>
  )
}
