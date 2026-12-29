'use client'
import type { Table } from '@/lib/api'
import { useT, useWorld } from '@/lib/store'

export function TablePicker({ value, onChange }: { value: Table; onChange: (id: string) => void }) {
  const t = useT(), w = useWorld()
  return (
    <div className="input demo-table"><select aria-label={t('Table number', 'رقم الطاولة')} value={value.id} onChange={(e) => onChange(e.target.value)}>
      {w.tables.map((x) => { const s = x.sessionId ? w.sessions[x.sessionId] : undefined; return <option key={x.id} value={x.id}>{s ? t(`Table ${x.number}, guests, code ${s.code}`, `طاولة ${x.number}، فيها ضيوف، الرمز ${s.code}`) : t(`Table ${x.number}, free`, `طاولة ${x.number}، فارغة`)}</option> })}
    </select></div>
  )
}
