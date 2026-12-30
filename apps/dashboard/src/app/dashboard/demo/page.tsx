'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { Text } from '@/lib/api'
import { usePick, useT, useWorld } from '@/lib/store'
import { cx, Icon, Pizza } from '@/ui'
import type { IconName } from '@/ui/icons'
import { demoTable } from './tables'
import { TablePicker } from './TablePicker'
import './demo.css'

const staff: { href: string; icon: IconName; name: Text; who: Text; text: Text }[] = [
  { href: '/dashboard/kitchen?as=chef', icon: 'flame', name: ['Kitchen', 'المطبخ'], who: ['as the chef', 'بدور الشيف'], text: ['See every order and move it from oven to ready.', 'شاهد كل الطلبات وانقلها من الفرن حتى تجهز.'] },
  { href: '/dashboard/till?as=cashier', icon: 'till', name: ['Counter', 'الصندوق'], who: ['as the cashier', 'بدور أمين الصندوق'], text: ['Sell at the counter, take money, print the receipt.', 'بِع عند الصندوق واستلم المال واطبع الإيصال.'] },
  { href: '/dashboard/desk?as=order-desk', icon: 'bag', name: ['Online orders', 'طلبات الإنترنت'], who: ['at the order desk', 'في مكتب الطلبات'], text: ['Say yes or no to orders from the phone app.', 'اقبل طلبات تطبيق الهاتف أو ارفضها.'] },
  { href: '/dashboard/waiter?as=waiter', icon: 'table', name: ['Waiter', 'النادل'], who: ['as the waiter', 'بدور النادل'], text: ['All tables, who calls, and the bill.', 'كل الطاولات ومن ينادي والفاتورة.'] },
  { href: '/dashboard/rider?as=rider', icon: 'scooter', name: ['Rider', 'السائق'], who: ['as a rider', 'بدور السائق'], text: ['Pick up an order and bring it to the door.', 'استلم الطلب وأوصله إلى الباب.'] },
  { href: '/dashboard/overview?as=owner', icon: 'chart', name: ['Office', 'الإدارة'], who: ['as the owner', 'بدور المالك'], text: ['Sales, menu, looks, offers, staff and settings.', 'المبيعات والقائمة والمظهر والعروض والموظفون والإعدادات.'] },
]

export default function DemoStart() {
  const t = useT(), say = usePick(), w = useWorld(), [picked, setPicked] = useState<string>()
  const table = demoTable(w, picked), dish = (slug: string) => w.products.find((p) => p.slug === slug)
  const [left, right, phone] = [dish('margherita'), dish('shish-taouk-toum'), dish('sujuk-cheese')]
  return (
    <main className="demo-start">
      <header><img className="welcome-mascot" src="/brand/mascot.png" alt="" /><div><h1>{t('Try the whole restaurant', 'جرّب المطعم كله')}</h1><p className="muted">{t('Everything here is pretend: no real orders and no real money. All windows share one restaurant, so what you do in one shows up in the others.', 'كل شيء هنا للتجربة: لا طلبات حقيقية ولا مال حقيقي. كل النوافذ تعرض المطعم نفسه، وما تفعله في واحدة يظهر في البقية.')}</p></div></header>

      <Link className="demo-main" href="/dashboard/demo/together">{left && right ? <Pizza product={left} other={right} /> : <Icon name="columns" size="xl" />}<span><b>{t('See it all side by side', 'شاهد الكل جنبًا إلى جنب')}</b><span>{t('Phone, table and kitchen on one screen. Order on the left and watch it move.', 'الهاتف والطاولة والمطبخ على شاشة واحدة. اطلب وشاهد الطلب يتحرك.')}</span></span><Icon name="next" size="lg" /></Link>

      <section><h2>{t('Guests', 'الضيوف')}</h2>
        <div className="demo-cards demo-guests">
          <a className={cx('demo-card', phone && 'has-art')} href="/app" target="_blank" rel="noreferrer">{phone && <Pizza product={phone} />}<Icon name="mobile" size="lg" /><b>{t('Phone app', 'تطبيق الهاتف')}</b><span>{t('Order for delivery or pickup, build a pizza, follow the order.', 'اطلب للتوصيل أو الاستلام، اصنع بيتزا وتابع الطلب.')}</span></a>
          <div className="demo-card"><Icon name="qr" size="lg" /><b>{t('At a table', 'على الطاولة')}</b><span>{t('What a guest sees after scanning the code on the table.', 'ما يراه الضيف بعد مسح الرمز على الطاولة.')}</span>
            <div className="row bottom"><TablePicker value={table} onChange={setPicked} /><a className="btn btn-primary" href={`/t/${table.token}`} target="_blank" rel="noreferrer"><span>{t(`Open table ${table.number}`, `افتح طاولة ${table.number}`)}</span></a></div></div>
        </div>
      </section>

      <section><h2>{t('Staff', 'الموظفون')}</h2>
        <div className="demo-cards">{staff.map((s) => <a key={s.href} className="demo-card" href={s.href} target="_blank" rel="noreferrer"><Icon name={s.icon} size="lg" /><b>{say(s.name)} <small>{say(s.who)}</small></b><span>{say(s.text)}</span></a>)}</div>
        <p className="muted">{t('Each one opens in its own tab. On any staff page, tap the name at the top to become someone else.', 'تُفتح كل صفحة في تبويب خاص. في أي صفحة للموظفين، اضغط الاسم في الأعلى لتبديل الشخص.')}</p>
      </section>
    </main>
  )
}
