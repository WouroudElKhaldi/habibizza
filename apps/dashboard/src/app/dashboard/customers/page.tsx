'use client'
import { dayClock } from '@/lib/format'
import { fromServer } from '@/lib/server'
import { staffApi as api } from '@/lib/staff'
import { useLang, useT } from '@/lib/store'
import { ListState } from '@/office/ListState'
import { Page } from '@/office/parts'
import { useList } from '@/office/use-list'
import { Avatar, Card, Empty } from '@/ui'

export default function CustomersPage() {
  const t = useT()
  return fromServer ? <Customers /> : <Empty icon="user" title={t('The example has no list of customers.', 'لا قائمة زبائن في المطعم التجريبي.')} />
}
function Customers() {
  const t = useT(), [lang] = useLang(), list = useList((cursor, signal) => api.get('/staff/customers', { query: { limit: 50, ...(cursor ? { cursor } : {}) }, signal }))
  return (
    <Page intro={t('People with an account in the app. We hide most of the phone number here. The whole number stands on an order that is running.', 'أشخاص لديهم حساب في التطبيق. نخفي معظم رقم الهاتف هنا، ويظهر الرقم كاملًا على الطلب الجاري.')}>
      <Card><ListState list={list} icon="user" none={t('Nobody has an account yet.', 'لا أحد لديه حساب بعد.')}>
        <div className="table-wrap"><table><thead><tr><th>{t('Name', 'الاسم')}</th><th>{t('Phone', 'الهاتف')}</th><th className="end">{t('Orders', 'الطلبات')}</th><th>{t('Last order', 'آخر طلب')}</th></tr></thead>
          <tbody>{list.items?.map((c) => { const name = c.fullName || t('No name', 'بلا اسم'); return <tr key={c.id}><td><span className="row"><Avatar name={name} /><b className="label">{name}</b></span></td><td className="num nowrap"><bdi dir="ltr">{c.phoneMasked}</bdi></td><td className="end num">{c.orderCount}</td><td className="num nowrap">{c.lastOrderAt ? dayClock(Date.parse(c.lastOrderAt), lang) : t('Not yet', 'ليس بعد')}</td></tr> })}</tbody></table></div>
      </ListState></Card>
    </Page>
  )
}
