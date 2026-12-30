'use client'
import { useRef, useState } from 'react'
import { branchName } from '@/lib/api'
import { useNow, usePick, useT, useWorld } from '@/lib/store'
import { cx, Icon, Money } from '@/ui'
import { PinMap, wayTo } from '@/ui/PinMap'
import { Site, Star, useHours } from './Frame'
import { Digits, Man, Toppings, useSeen, vars, Words } from './motion'
import { Scooter } from './Scooter'
import { Where } from './Where'

const around = [{ art: 'mint-0', x: -4, y: 18, z: 2, big: 1.2 }, { art: 'cherry-tomato-1', x: 104, y: 30, z: 3 }, { art: 'pickles-1', x: 0, y: 82, z: 3 }, { art: 'fresh-basil-0', x: 98, y: 86, z: 2, big: 1.2 }]

/** All of it comes from the dashboard: Settings, "Contact us on the website" and "Where we are". */
export function Contact() {
  const t = useT(), say = usePick(), w = useWorld(), { settings: s } = w, [en, ar] = branchName(w), { open, now, hours } = useHours(), address = say([s.addressEn || s.addressAr, s.addressAr || s.addressEn])
  return (
    <Site rise=".ways > *, .help h2, .help p, .help a, .chat, .road h2" hero={
      <main id="content" className="site-first home-in">
        <div className="home-say"><h1><span><Words text={t('Come by,', 'تفضّل عندنا،')} /></span> <span><Words text={t('or call us.', 'أو اتصل بنا.')} from={2} /></span></h1>
          <Where />
          <p className="home-open"><i className={cx(open && 'is-open')} />{now}<span>{hours}</span></p>
          {s.contactPhone && <div className="home-go"><a className="btn btn-primary site-ring" href={`tel:${s.contactPhone.replace(/[^+\d]/g, '')}`}><Icon name="phone" /><span>{t('Call', 'اتصل')} <Digits text={s.contactPhone} /></span></a></div>}</div>
        <Star><span className="site-caller"><Man /><Toppings bits={around} /></span></Star>
      </main>}>
      <div className="contact">
        <section className="home-in ways">
          <div className="way-map"><h2>{t(`Where we are in ${en}`, `أين نحن في ${ar}`)}</h2>{address ? <p>{address}</p> : <span />}
            <PinMap key={w.branch} at={s} label={t(`Map: Habibizza ${en}`, `الخريطة: حبيبيتزا ${ar}`)} />
            <a className="btn btn-dark" href={wayTo(s)} target="_blank" rel="noreferrer"><Icon name="pin" /><span>{t('Show me the way', 'دلّني على الطريق')}</span></a></div>
          <Clock now={now} hours={hours} />
          {s.contactEmail && <Letter to={s.contactEmail} />}
        </section>
        <section className="home-in help">
          <div><h2>{t('Something wrong with an order?', 'مشكلة في طلب؟')}</h2><p>{t('Help in the app is the fastest way: it already knows which order you mean.', 'المساعدة في التطبيق هي الأسرع: فهو يعرف أي طلب تقصد.')}</p><a className="home-more" href="/app/help">{t('Open Help in the app', 'افتح المساعدة في التطبيق')}<Icon name="next" size="sm" /></a></div>
          <div className="chat" aria-hidden="true">{[t('The toum is missing!', 'نسيتم التوم!'), t('Habibi, no. We fix that.', 'لا يا حبيبي، نصلحها فورًا.')].map((x, i) => <span key={i} style={vars({ '--n': i })}>{x}</span>)}</div>
        </section>
        <Road key={w.branch} />
      </div>
    </Site>
  )
}

/** The day as a clock of 24 hours. The hand turns to the time it is now. */
function Clock({ now, hours }: { now: string; hours: string }) {
  const { settings: s } = useWorld(), time = useNow(), box = useRef<HTMLDivElement>(null), seen = useSeen(box), d = new Date(time), part = (h: number) => (h / 24) * 100
  return (
    <div className="way-clock" ref={box}><div><h2>{now}</h2><p>{hours}</p></div>
      <svg className="dial" viewBox="0 0 100 100" aria-hidden="true" style={vars({ '--from': part(s.openHour), '--day': seen ? part(Math.min(24, s.closeHour - s.openHour)) : 0, '--now': seen ? part(d.getHours() + d.getMinutes() / 60) : 0 })}>
        <circle cx="50" cy="50" r="44" /><circle className="dial-open" cx="50" cy="50" r="44" pathLength="100" />
        {[0, 6, 12, 18].map((h) => <text key={h} x={50 + 31 * Math.sin((h / 12) * Math.PI)} y={53 - 31 * Math.cos((h / 12) * Math.PI)}>{h}</text>)}
        <line x1="50" y1="50" x2="50" y2="27" /><circle className="dial-dot" cx="50" cy="50" r="4" /></svg></div>
  )
}

/** The letter comes out of the envelope. Copying helps everyone without a mail program. */
function Letter({ to }: { to: string }) {
  const t = useT(), box = useRef<HTMLDivElement>(null), seen = useSeen(box), [done, setDone] = useState(false)
  const copy = () => { navigator.clipboard.writeText(to).then(() => setDone(true), () => setDone(false)) }
  return (
    <div className="way-letter" ref={box}><div><h2>{t('Write to us', 'اكتب لنا')}</h2><a href={`mailto:${to}`}><bdi dir="ltr">{to}</bdi></a>
      <button type="button" className="copy" onClick={copy}>{done && <Icon name="check" size="sm" />}<span role="status">{done ? t('Copied', 'تم النسخ') : t('Copy the address', 'انسخ العنوان')}</span></button></div>
      <svg className={cx('env', seen && 'is-open')} viewBox="0 0 120 100" aria-hidden="true"><path className="env-back" d="M0 40h120v60H0Z" /><path className="env-flap" d="M0 40h120L60 82Z" /><g className="env-letter"><rect x="12" y="18" width="96" height="78" rx="4" /><path d="M60 58C46 47 42 41 42 35a9 9 0 0 1 18-3 9 9 0 0 1 18 3C78 41 74 47 60 58Z" /></g><path className="env-front" d="M0 40l60 38 60-38v56a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4Z" /></svg></div>
  )
}

/** How far away are you? The pin is the reader; the man drives to it, as far as he delivers. */
function Road() {
  const t = useT(), { settings: s } = useWorld(), most = Math.ceil(s.deliveryKm * 1.5), [km, setKm] = useState(Math.round(s.deliveryKm * 1.5) / 2), box = useRef<HTMLDivElement>(null), seen = useSeen(box, 0.6), far = km > s.deliveryKm
  const say = t(`${km} km`, `${km} كم`)
  return (
    <section className="road"><div className="home-in"><h2>{t('How far away are you?', 'كم تبعد عنا؟')}</h2>
      <p role="status" className={cx('road-say', far && 'is-far')}><b>{far ? t(`${km} km is too far for him.`, `${km} كم بعيدة عليه.`) : t(`${km} km? He is on his way.`, `${km} كم؟ هو في الطريق إليك.`)}</b><span>{far ? <>{t(`He delivers up to ${s.deliveryKm} km. Pickup is free.`, `يوصل حتى ${s.deliveryKm} كم. والاستلام مجاني.`)}</> : <>{t('Delivery costs', 'كلفة التوصيل')} <Money minor={s.deliveryFeeMinor} />. {t('Pickup is free.', 'والاستلام مجاني.')}</>}</span></p></div>
      <div ref={box} className="road-way" style={vars({ '--q': km / most, '--at': seen ? Math.min(km, s.deliveryKm) / most : 0, '--reach': s.deliveryKm / most })}>
        <span className="road-line" aria-hidden="true" />
        <input type="range" min={0.5} max={most} step={0.5} value={km} aria-label={t('Your distance in kilometres', 'المسافة بالكيلومترات')} aria-valuetext={say} onChange={(e) => setKm(Number(e.target.value))} />
        <span className={cx('road-ride', seen && 'is-new', far && 'is-far')} aria-hidden="true"><Scooter /></span><span className="road-pin" aria-hidden="true"><Icon name="pin" /></span>
        <ol className="road-km" aria-hidden="true">{[0, s.deliveryKm, most].map((k) => <li key={k} style={vars({ '--k': k / most })}><bdi className="num">{k}</bdi> {t('km', 'كم')}</li>)}</ol></div>
    </section>
  )
}
