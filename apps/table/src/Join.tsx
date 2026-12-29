'use client'
import { useState, type FormEvent } from 'react'
import { isOpen, type ErrorCode, type Result, type Session, type Table, type World } from '@hbz/fixtures'
import { Avatar, Button, Notice, TextField } from '@hbz/ui'
import { useWords } from './context'
import { memory } from './store'
import { errorText } from './errors'

export function Join({ place, world, table, session, onJoin }: { /** The branch, if there are several. */ place: string; world: World; table: Table; session?: Session; onJoin: (name: string, code?: string) => Result }) {
  const { t, tx } = useWords()
  const [name, setName] = useState(() => memory.get('name') ?? '')
  const [code, setCode] = useState('')
  const [bad, setBad] = useState<ErrorCode | 'NAME' | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setBad('NAME')
    if (session && code.length < 4) return setBad('JOIN_CODE_REQUIRED')
    const r = onJoin(name.trim(), session ? code : undefined)
    setBad(r.ok ? null : r.code)
  }
  const codeError = bad === 'JOIN_CODE_REQUIRED' || bad === 'JOIN_CODE_INVALID'
  return (
    <main className="join">
      <img className="mascot" src="/brand/mascot.png" alt="" />
      <h1>{t('Table', 'طاولة')} <span className="ui-num">{table.number}</span></h1>
      {place && <strong>{t('Habibizza', 'حبيبيتزا')} {place}</strong>}
      <p>{session ? t('Your friends are already here.', 'أصدقاؤك هنا بالفعل.') : t('Welcome, habibi. Order from your phone, pay at the end.', 'أهلًا حبيبي. اطلب من هاتفك وادفع في النهاية.')}</p>
      {session && <div className="faces">{session.guests.map((g) => <span key={g.id}><Avatar name={g.name} color={g.color} />{g.name}</span>)}</div>}
      {!isOpen(world) && <Notice icon="clock" tone="warning">{t('The kitchen is closed now, so you cannot order at the moment.', 'المطبخ مغلق الآن، لذلك لا يمكنك الطلب حاليًا.')}</Notice>}
      <form onSubmit={submit} noValidate>
        <TextField label={t('Your name', 'اسمك')} value={name} maxLength={24} autoComplete="given-name" enterKeyHint={session ? 'next' : 'go'} onChange={(e) => { setName(e.target.value); setBad(null) }} error={bad === 'NAME' ? t('Type your name, so the kitchen knows whose pizza it is.', 'اكتب اسمك ليعرف المطبخ لمن البيتزا.') : undefined} />
        {session && <TextField label={t('4-digit code', 'الرمز من 4 أرقام')} hint={t('It is shown at the top of the first phone.', 'يظهر في أعلى الهاتف الأول.')} value={code} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={4} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setBad(null) }} error={codeError ? tx(errorText(bad)) : undefined} />}
        {bad && bad !== 'NAME' && !codeError && <p role="alert" className="error">{tx(errorText(bad))}</p>}
        <Button type="submit">{session ? t('Join the table', 'انضم إلى الطاولة') : t('Open the table', 'افتح الطاولة')}</Button>
      </form>
    </main>
  )
}
