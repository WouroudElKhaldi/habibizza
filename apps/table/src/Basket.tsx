'use client'
import { halalFor, isOpen, sceneOf, type Line } from '@hbz/fixtures'
import { Avatar, Button, Dish, Empty, HalalMark, Icon, IconButton, Notice, PizzaArt, Stepper } from '@hbz/ui'
import { useMoney, useSeat, useWords } from './context'
import { basketQuote, pickAvailable, pickPrice } from './data'
import { opensAt, pickWords } from './words'

export function Basket({ adding, sending, onSend, onEdit, onMenu }: { adding: string[]; sending: boolean; onSend: () => void; onEdit: (l: Line) => void; onMenu: () => void }) {
  const { world, session, me, send, say } = useSeat()
  const { lang, t, tx } = useWords()
  const { main, second } = useMoney()
  const lines = session.basket
  const quote = basketQuote(world, lines)
  const total = quote.totalMinor
  const open = isOpen(world)
  const blocked = lines.some((l) => !pickAvailable(world, l.pick))
  const change = (l: Line, qty: number) => {
    const r = send({ type: 'basket.set', sessionId: session.id, guestId: me.id, lineId: l.id, qty })
    if (r.ok && qty === 0) say(t('Removed from the basket.', 'أُزيل من السلة.'), () => send({ type: 'basket.add', sessionId: session.id, line: l }))
  }
  const people = [...session.guests].sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id))
  return (
    <section className="page" aria-labelledby="basket">
      <h1 id="basket">{t('Our basket', 'سلتنا')}</h1>
      {adding.length > 0 && <p className="adding" role="status">{t(`${adding.join(', ')} ${adding.length > 1 ? 'are' : 'is'} adding…`, `تجري الإضافة: ${adding.join('، ')}…`)}</p>}
      {lines.length === 0 && <Empty title={t('Nothing here yet', 'لا شيء هنا بعد')} text={t('Everyone at the table adds to this one basket.', 'كل من على الطاولة يضيف إلى هذه السلة.')} action={<Button onClick={onMenu}>{t('See the menu', 'افتح القائمة')}</Button>} />}
      {people.map((g) => {
        const own = lines.filter((l) => l.guestId === g.id)
        if (!own.length) return null
        return (
          <section key={g.id} className="person">
            <h2><Avatar name={g.name} color={g.color} />{g.id === me.id ? t('You', 'أنت') : g.name}</h2>
            <ul>{own.map((l) => {
              const p = world.products.find((x) => x.id === l.pick.productId)
              if (!p) return null
              const other = world.products.find((x) => x.id === l.pick.other)
              const mine = g.id === me.id && !sending
              const ok = pickAvailable(world, l.pick)
              return (
                <li key={l.id} className="line">
                  <span className="thumb">{p.base.crust ? <PizzaArt scene={sceneOf(p, l.pick, other)} /> : <Dish product={p} />}</span>
                  <div>
                    <b>{tx(p.name)}{other && ` + ${tx(other.name)}`}</b>
                    <p>{pickWords(p, l.pick, t, tx)}</p>
                    {l.note && <p><bdi>“{l.note}”</bdi></p>}
                    <HalalMark halal={halalFor(p, l.pick, other)} lang={lang} />
                    {!ok && <p className="error"><Icon name="warn" size="sm" />{g.id === me.id ? t('We just ran out of this. Please change it.', 'نفد هذا للتو. غيّره من فضلك.') : t(`We just ran out of this. Ask ${g.name} to change it.`, `نفد هذا للتو. اطلب من ${g.name} تغييره.`)}</p>}
                  </div>
                  <div className="line-foot">
                    {mine ? <Stepper bin value={l.qty} onChange={(n) => change(l, n)} less={l.qty === 1 ? t('Remove', 'إزالة') : t('One less', 'أقل')} more={t('One more', 'أكثر')} /> : <span className="ui-num">× {l.qty}</span>}
                    {mine && p.groups.length > 0 && <IconButton icon="edit" label={t(`Change ${p.name[0]}`, `تعديل ${p.name[1]}`)} onClick={() => onEdit(l)} />}
                    <span className="cost"><span className="ui-num">{main(pickPrice(world, l.pick) * l.qty)}</span></span>
                  </div>
                </li>
              )
            })}</ul>
          </section>
        )
      })}
      {lines.length > 0 && (
        <div className="send">
          <dl><dt>{t('This round', 'هذه الجولة')}</dt><dd><span className="ui-num">{main(total)}</span>{second(total) && <small className="approx">≈ <span className="ui-num">{second(total)}</span></small>}</dd></dl>
          {!session.approved && session.rounds === 0 && world.settings.approveFirstRound && <Notice icon="person">{t('A waiter says yes to your first round. After that it goes straight to the kitchen.', 'يوافق النادل على جولتكم الأولى، وبعدها تصل الطلبات مباشرة إلى المطبخ.')}</Notice>}
          {quote.discountMinor > 0 && <p className="hint">{t('Includes your discount:', 'يشمل الخصم:')} <span className="ui-num">{main(quote.discountMinor)}</span></p>}
          {!open && <Notice icon="clock" tone="warning">{t('The kitchen is closed now. Your basket is safe.', 'المطبخ مغلق الآن. سلتك محفوظة.')}{opensAt(world, t)}</Notice>}
          <Button disabled={sending || blocked || !open} onClick={onSend}>{t('Send to kitchen', 'أرسل إلى المطبخ')}</Button>
          <p className="hint">{t('This sends everyone’s dishes. You pay at the end.', 'يرسل هذا أطباق الجميع. الدفع في النهاية.')}</p>
        </div>
      )}
    </section>
  )
}
