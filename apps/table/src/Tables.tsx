'use client'
import { tablesByBranch, useWorld } from './store'
import { useLanguage, WordsContext } from './context'
import { Header } from './Header'

/** Stands in for the QR stickers while there are no real tables. */
export function Tables() {
  const world = useWorld()
  const branches = world ? tablesByBranch(world) : []
  const words = useLanguage()
  const { t, tx } = words
  return (
    <WordsContext value={words}>
      <div className="app">
        <Header look={world?.look.live.tokens} />
        <main className="join">
          <img className="mascot" src="/brand/mascot.png" alt="" />
          <h1>{t('Scan the code on your table', 'امسح الرمز الموجود على طاولتك')}</h1>
          <p>{t('Demo: choose a table instead.', 'عرض تجريبي: اختر طاولة بدلًا من ذلك.')}</p>
          {branches.map((b) => <section key={b.id} className="tables-at">{branches.length > 1 && <h2>{tx(b.name)}</h2>}<ul className="tables">{b.tables.map((x) => <li key={x.id}><a href={`/t/${x.token}`}><b className="ui-num">{x.number}</b><small>{x.sessionId ? t('Taken', 'مشغولة') : t('Free', 'فارغة')}</small></a></li>)}</ul></section>)}
        </main>
      </div>
    </WordsContext>
  )
}
