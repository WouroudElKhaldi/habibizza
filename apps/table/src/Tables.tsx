'use client'
import { useWorld } from './store'
import { useLanguage, WordsContext } from './context'
import { Header } from './Header'

/** Stands in for the QR stickers while there are no real tables. */
export function Tables() {
  const world = useWorld()
  const words = useLanguage()
  const { t } = words
  return (
    <WordsContext value={words}>
      <div className="app">
        <Header look={world?.look.live.tokens} />
        <main className="join">
          <img className="mascot" src="/brand/mascot.png" alt="" />
          <h1>{t('Scan the code on your table', 'امسح الرمز الموجود على طاولتك')}</h1>
          <p>{t('Demo: choose a table instead.', 'عرض تجريبي: اختر طاولة بدلًا من ذلك.')}</p>
          <ul className="tables">{world?.tables.map((x) => <li key={x.id}><a href={`/t/${x.token}`}><b className="ui-num">{x.number}</b><small>{x.sessionId ? t('Taken', 'مشغولة') : t('Free', 'فارغة')}</small></a></li>)}</ul>
        </main>
      </div>
    </WordsContext>
  )
}
