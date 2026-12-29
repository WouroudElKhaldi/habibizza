'use client'
import type { Action, Demo, Session, World } from '@hbz/fixtures'
import { Button, Pill, Sheet } from '@hbz/ui'
import { useWords } from './context'

const screens: [Demo['screen'], string, string][] = [['normal', 'Normal', 'عادي'], ['loading', 'Loading', 'تحميل'], ['empty', 'Empty menu', 'قائمة فارغة'], ['offline', 'Offline', 'غير متصل'], ['error', 'Error', 'خطأ'], ['soldout', 'Sold out', 'نفد'], ['closed', 'Closed', 'مغلق']]
const payments: [Demo['payment'], string, string][] = [['paid', 'Paid', 'ينجح'], ['failed', 'Fails', 'يفشل'], ['slow', 'Slow', 'بطيء'], ['unknown', 'Unknown', 'غير معروف']]
export function DemoPanel({ world, session, dispatch, onSeat, onClose }: { world: World; session?: Session; dispatch: (a: Action) => void; onSeat: (guestId: string) => void; onClose: () => void }) {
  const { t } = useWords()
  const set = (patch: Partial<Demo>) => dispatch({ type: 'demo.set', patch })
  return (
    <Sheet title={t('Demo panel', 'لوحة العرض')} close={t('Close', 'إغلاق')} onClose={onClose}>
      <section className="block"><h3>{t('What the screen shows', 'حالة الشاشة')}</h3><div className="wrap">{screens.map(([k, en, ar]) => <Pill key={k} on={world.demo.screen === k} onClick={() => set({ screen: k })}>{t(en, ar)}</Pill>)}</div></section>
      <section className="block"><h3>{t('The next Whish payment', 'دفعة Whish التالية')}</h3><div className="wrap">{payments.map(([k, en, ar]) => <Pill key={k} on={world.demo.payment === k} onClick={() => set({ payment: k })}>{t(en, ar)}</Pill>)}</div></section>
      {session && <section className="block"><h3>{t('Sit as this guest in this window', 'اجلس مكان هذا الضيف في هذه النافذة')}</h3><p>{t('Join code:', 'رمز الانضمام:')} <span className="ui-num">{session.code}</span></p><div className="wrap">{session.guests.map((g) => <Pill key={g.id} on={false} onClick={() => { onSeat(g.id); onClose() }}>{g.name}</Pill>)}</div></section>}
      <Button look="danger" onClick={() => { dispatch({ type: 'demo.reset' }); onClose() }}>{t('Start the demo again in every window', 'ابدأ العرض من جديد في كل النوافذ')}</Button>
    </Sheet>
  )
}
