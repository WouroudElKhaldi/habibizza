'use client'
import { useEffect, useRef, useState } from 'react'
import { tokens, unreadable, type ColorToken } from '@hbz/tokens'
import type { HomeSection, Look, LookTokens, Text } from '@/lib/api'
import { dayClock } from '@/lib/format'
import { fromServer } from '@/lib/server'
import { Connected } from '@/lib/connect'
import { looksSource } from '@/office/looks-source'
import { useCan, useSend, useLang, usePick, useT, useWorld } from '@/lib/store'
import { Page } from '@/office/parts'
import { Button, Card, Chip, Dialog, Field, Icon, IconButton, Segmented, Switch } from '@/ui'
import { Phone, type Tab } from './Phone'

const colorName: Record<keyof LookTokens, Text> = { brand: ['Cards and headings', 'البطاقات والعناوين'], tomato: ['Main button', 'الزر الرئيسي'], ember: ['Highlights', 'الإبراز'], bg: ['Page', 'الصفحة'], surface: ['White areas', 'المساحات البيضاء'] }
const sectionName: Record<HomeSection['type'], Text> = { hero: ['Big pizza', 'البيتزا الكبيرة'], reorder: ['Your usual', 'طلبك المعتاد'], categories: ['Categories', 'الفئات'], best: ['Best sellers', 'الأكثر طلبًا'], banner: ['Offer banner', 'شريط العرض'], collection: ['Collection', 'المجموعة'], builder: ['Build your own', 'اصنع بيتزاك'] }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const wordName: Partial<Record<ColorToken, Text>> = { ...colorName, text: ['Text', 'النص'], textMuted: ['Small text', 'النص الثانوي'], brandInk: ['Words in the card colour', 'كلمات بلون البطاقات'], tomatoInk: ['Words in the button colour', 'كلمات بلون الزر'], onBrand: ['Words on cards', 'الكلمات على البطاقات'], onBrandMuted: ['Small words on cards', 'النص الثانوي على البطاقات'], onTomato: ['Words on the button', 'الكلمات على الزر'], onEmber: ['Words on highlights', 'الكلمات على الإبراز'], gold: ['Gold words', 'الكلمات الذهبية'], star: ['Stars', 'النجوم'], halal: ['Halal mark', 'علامة الحلال'], nonHalal: ['Not halal mark', 'علامة غير الحلال'], nightBg: ['Kitchen screen', 'شاشة المطبخ'], peach: ['Soft areas', 'المساحات الناعمة'], surfaceRaised: ['White areas', 'المساحات البيضاء'], success: ['Good news', 'رسائل النجاح'], danger: ['Warnings', 'التحذيرات'], warning: ['Notes', 'الملاحظات'], info: ['Information', 'المعلومات'] }

/** On the server every letter would be a request. The screen changes at once, and the draft is sent when the hand rests. */
function useDraft() {
  const w = useWorld(), act = useSend(), [mine, setMine] = useState<Look | null>(null), waiting = useRef<Look | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), sending = useRef<Promise<boolean>>(Promise.resolve(true))
  /** Sends what is not sent yet. False: it did not arrive, and the screen shows what the server has. */
  const flush = () => {
    clearTimeout(timer.current)
    sending.current = sending.current.then(async () => {
      const look = waiting.current
      if (!look) return true
      waiting.current = null
      const ok = await act({ type: 'look.draft', look })
      // Something newer may have been typed in the meantime.
      if (!waiting.current) setMine(null)
      return ok
    })
    return sending.current
  }
  const last = useRef(flush)
  useEffect(() => { last.current = flush })
  useEffect(() => () => { if (waiting.current) void last.current() }, [])
  const save = (look: Look) => {
    if (!fromServer) { void act({ type: 'look.draft', look }); return }
    setMine(look); waiting.current = look
    clearTimeout(timer.current); timer.current = setTimeout(() => void last.current(), 700)
  }
  return { look: mine ?? w.look.draft, save, flush }
}
export default function LooksPage() { return <Connected make={looksSource}><Looks /></Connected> }
function Looks() {
  const t = useT(), say = usePick(), w = useWorld(), act = useSend(), [busy, setBusy] = useState(false), can = useCan(), [lang] = useLang()
  const { look, save: keep, flush } = useDraft(), [ask, setAsk] = useState<'publish' | 'back' | null>(null), [tab, setTab] = useState<Tab>('home')
  const save = (x: Partial<Look>) => keep({ ...look, ...x })
  const bad = unreadable(look.tokens) /* the same list the publish step checks */, dirty = !same(look, w.look.live), last = w.look.past[0]
  const section = (i: number, x: Partial<HomeSection>) => save({ sections: look.sections.map((s, j) => (j === i ? { ...s, ...x } : s)) })
  const shift = (i: number, by: 1 | -1) => { const s = [...look.sections], [one] = s.splice(i, 1); if (one) s.splice(i + by, 0, one); save({ sections: s }) }
  return (
    <Page intro={dirty ? t('You are changing a draft. Customers see it only after you publish.', 'أنت تعدّل مسودة. لا يراها الزبائن إلا بعد النشر.') : t('Customers see exactly this look now.', 'هذا هو المظهر الذي يراه الزبائن الآن.')}
      end={<>{last && can('looks.publish') && <Button icon="undo" onClick={() => setAsk('back')}>{t('Go back to the last one', 'العودة إلى السابق')}</Button>}{dirty && <Button onClick={() => save(w.look.live)}>{t('Drop the draft', 'تجاهل المسودة')}</Button>}{can('looks.publish') && <Button tone="primary" disabled={!dirty || bad.length > 0} onClick={() => setAsk('publish')}>{t('Publish', 'انشر')}</Button>}</>}>
      <div className="looks">
        <div className="stack">
          <Card title={t('Colours', 'الألوان')} end={<Button small onClick={() => save({ tokens: { brand: tokens.color.brand, tomato: tokens.color.tomato, ember: tokens.color.ember, bg: tokens.color.bg, surface: tokens.color.surface } })}>{t('Habibizza colours', 'ألوان هابيبيتزا')}</Button>}>
            <div className="two">{(Object.keys(colorName) as (keyof LookTokens)[]).map((k) => <label key={k} className="swatch"><input type="color" value={look.tokens[k]} onChange={(e) => save({ tokens: { ...look.tokens, [k]: e.target.value.toUpperCase() } })} /><span><b className="label">{say(colorName[k])}</b><br /><span className="mono" dir="ltr">{look.tokens[k]}</span></span></label>)}</div>
            {bad.length > 0 ? <div className="note note-warn"><Icon name="alert" /><div><b>{t('Some text would be hard to read, so this cannot be published yet.', 'بعض النصوص ستكون صعبة القراءة، لذلك لا يمكن النشر بعد.')}</b><ul>{bad.slice(0, 6).map((b) => <li key={b.theme + b.front + b.back}>{b.theme === 'dark' ? t('Dark', 'داكن') : t('Light', 'فاتح')}: {[b.front, b.back].map((k) => say(wordName[k] ?? ['another colour', 'لون آخر'])).join(' / ')}, <span className="num">{b.ratio.toFixed(1)}</span> ({t('needs', 'المطلوب')} <span className="num">{b.needed}</span>)</li>)}</ul>{bad.length > 6 && <p>{t(`And ${bad.length - 6} more.`, `و${bad.length - 6} غيرها.`)}</p>}</div></div> : <p className="paid"><Icon name="check" />{t('Everything is easy to read, light and dark.', 'كل شيء سهل القراءة، فاتحًا وداكنًا.')}</p>}
            <p className="field-hint">{t('On dark screens the page and the white areas become dark by themselves. Your card, button and highlight colours stay.', 'على الشاشات الداكنة تصبح الصفحة والمساحات البيضاء داكنة تلقائيًا، وتبقى ألوان البطاقات والزر والإبراز كما اخترتها.')}</p>
            <fieldset><legend>{t('Corners', 'الزوايا')}</legend><Segmented label={t('Corners', 'الزوايا')} value={look.corners} onChange={(corners) => save({ corners })} options={[{ value: 'round', label: t('Round', 'مستديرة') }, { value: 'soft', label: t('Soft', 'ناعمة') }]} /></fieldset>
          </Card>
          <Card title={t('Home screen of the app', 'الشاشة الرئيسية للتطبيق')}>
            <div>{look.sections.map((s, i) => <div key={s.id ?? s.type} className="section-row"><IconButton icon="up" label={t(`Move ${sectionName[s.type][0]} up`, `ارفع ${sectionName[s.type][1]}`)} disabled={i === 0} onClick={() => shift(i, -1)} /><IconButton icon="down" label={t(`Move ${sectionName[s.type][0]} down`, `أنزل ${sectionName[s.type][1]}`)} disabled={i === look.sections.length - 1} onClick={() => shift(i, 1)} />
              <Field label={say(sectionName[s.type])} disabled={!s.on} value={say(s.title)} onChange={(e) => section(i, { title: lang === 'ar' ? [s.title[0], e.target.value] : [e.target.value, s.title[1]] })} /><Switch on={s.on} onChange={(on) => section(i, { on })} label={<span className="sr">{say(sectionName[s.type])}</span>} /></div>)}</div>
            <p className="field-hint">{t('Titles are per language. Switch the language at the top to write the other one.', 'العناوين لكل لغة على حدة. بدّل اللغة من الأعلى لكتابة الأخرى.')}</p>
          </Card>
          {w.look.past.length > 0 && <Card title={t('Published before', 'نُشر سابقًا')}><ul>{w.look.past.slice(0, 5).map((p) => <li key={p.at} className="dish-row"><span className="wrap">{Object.values(p.look.tokens).map((c, i) => <i key={i} className="dot" style={{ background: c }} />)}</span><span className="grow">{p.by}</span><span className="muted small">{dayClock(p.at, lang)}</span></li>)}</ul></Card>}
        </div>
        <div className="phone-wrap"><div className="row"><Chip tone={dirty ? 'warn' : 'good'}>{dirty ? t('Draft', 'مسودة') : t('Live', 'منشور')}</Chip><Segmented label={t('Page', 'الصفحة')} value={tab} onChange={setTab} options={[{ value: 'home', label: t('Home', 'الرئيسية') }, { value: 'menu', label: t('Menu', 'القائمة') }]} /></div><div className="phones"><Phone look={look} theme="light" tab={tab} /><Phone look={look} theme="dark" tab={tab} /></div></div>
      </div>
      {ask && <Dialog title={ask === 'publish' ? t('Publish this look?', 'نشر هذا المظهر؟') : t('Go back to the last look?', 'العودة إلى المظهر السابق؟')} onClose={() => setAsk(null)} footer={<><Button onClick={() => setAsk(null)}>{t('Not yet', 'ليس بعد')}</Button><Button tone="primary" disabled={busy} onClick={async () => { setBusy(true); const ok = await flush() && await act({ type: ask === 'publish' ? 'look.publish' : 'look.back' }, ask === 'publish' ? ['Published. Customers see it now.', 'نُشر. يراه الزبائن الآن.'] : ['The last look is back.', 'عاد المظهر السابق.']); setBusy(false); if (ok) setAsk(null) }}>{ask === 'publish' ? t('Publish now', 'انشر الآن') : t('Go back', 'ارجع')}</Button></>}><p>{ask === 'publish' ? t('The app and the table pages change for everyone at once. You can go back with one button.', 'يتغير التطبيق وصفحات الطاولات للجميع فورًا. ويمكنك الرجوع بزر واحد.') : t('The look published before this one returns, and your draft is replaced by it.', 'يعود المظهر المنشور سابقًا ويحل محل مسودتك.')}</p></Dialog>}
    </Page>
  )
}
