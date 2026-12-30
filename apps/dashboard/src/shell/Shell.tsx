'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { branchName, dirOf } from '@/lib/api'
import { setBranch, useAskedBranch, useBusy, useCan, useLang, useMe, usePersonId, usePick, useSend, useT, useWorld, WorldGate } from '@/lib/store'
import { exampleAllowed } from '@/lib/example'
import { fromServer, readAgain } from '@/lib/server'
import { signOut, useStaff } from '@/lib/staff'
import { lastTouch } from '@/lib/tablet'
import { MyPin, useIdleLock } from '@/signin/Pin'
import { NoServer, SignIn } from '@/signin/SignIn'
import { Avatar, Button, cx, Dialog, Empty, Icon, IconButton, LiveBadge, Skeleton } from '@/ui'
import { toast, Toasts } from '@/ui/toast'
import { roleName } from '@/lib/roles'
import { useWaiting } from './waiting'
import { useThemeOnPage } from '@/lib/theme'
import { LangButton, ThemeButton, ThemeChoiceRow } from './Switches'
import { DemoPanel } from './DemoPanel'
import { BranchList, useHere } from './Branches'
import { homeOf, isSite, pages } from './nav'

export function Shell({ children }: { children: ReactNode }) {
  const [lang] = useLang()
  useThemeOnPage()
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = dirOf(lang) }, [lang])
  const front = isSite(usePathname())
  return <WorldGate site={front} lost={<NoAnswer />} fallback={front ? <div className="home-boot"><img src="/brand/logo-light.png" alt="Habibizza" /></div> : <div className="boot"><img src="/brand/mascot.png" alt="" /><Skeleton rows={3} /></div>}><Frame>{children}</Frame></WorldGate>
}

function Frame({ children }: { children: ReactNode }) {
  const t = useT(), say = usePick(), path = usePathname(), me = useMe(), can = useCan(), w = useWorld(), { demo } = w, [lang] = useLang()
  const [nav, setNav] = useState(false), [who, setWho] = useState(false), [panel, setPanel] = useState(false), [where, setWhere] = useState(false), [pin, setPin] = useState(false), here = useHere(), asked = useAskedBranch()
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!fromServer && e.ctrlKey && e.key === '.') { e.preventDefault(); setPanel((v) => !v) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  const staff = useStaff(), router = useRouter(), [, setId] = usePersonId()
  // Until the staff pages read from the server too, they show the pretend restaurant to the pretend person with the same name, or else the same screen.
  const twin = staff.me ? w.staff.find((s) => s.name === staff.me?.fullName) ?? w.staff.find((s) => w.roles.some((r) => s.roleIds.includes(r.id) && r.home === staff.me?.homeScreen)) : undefined, twinId = twin?.id, home = staff.me?.homeScreen
  useEffect(() => { if (twinId) setId(twinId) }, [twinId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (home && path === '/dashboard') router.replace(homeOf[home]) }, [home, path, router])
  useIdleLock(!!staff.me, path === '/dashboard/kitchen')
  // The example is another restaurant, not another page: it needs a new start.
  useEffect(() => { if (fromServer && exampleAllowed() && path.startsWith('/dashboard/demo')) location.reload() }, [path])
  const page = pages.find((p) => path === p.path || path.startsWith(p.path + '/'))
  const demoUi = <>{panel && <DemoPanel onClose={() => setPanel(false)} />}<Toasts /></>
  const tools = (
    <>
      {!fromServer && <button type="button" className="demo-mark" onClick={() => setPanel(true)} title="Ctrl + ."><Icon name="demo" size="sm" />{t('Demo', 'تجريبي')}</button>}
      <LangButton /><ThemeButton />
    </>
  )
  // The pages of the public website bring their own top and footer.
  if (isSite(path)) return <>{children}{demoUi}</>
  // With the server, nothing under /dashboard opens without signing in.
  if (fromServer && path.startsWith('/dashboard') && (!staff.me || me?.id !== twin?.id || path === '/dashboard')) return <div className="plain page-in"><div className="plain-tools"><Link href="/" className="plain-logo"><img src="/brand/logo.png" alt="Habibizza" /></Link><div className="plain-slot" />{tools}</div>{staff.me || staff.asking ? <Skeleton rows={3} /> : staff.failed ? <NoServer /> : <SignIn />}{demoUi}</div>
  if (!page) return <div key={path} className="plain page-in"><div className="plain-tools"><Link href={path.startsWith('/dashboard') ? '/dashboard' : '/'} className="plain-logo"><img src="/brand/logo.png" alt="Habibizza" /></Link><div id="plain-slot" className="plain-slot" />{tools}</div>{children}{demoUi}</div>

  const allowed = can(...page.needs), role = w.roles.find((r) => r.id === me?.roleIds[0])
  const office = page.area === 'office'
  const menu = <Nav path={path} onGo={() => setNav(false)} />
  return (
    <div className={cx('shell', office ? 'shell-office' : 'shell-floor', path === '/dashboard/kitchen' && 'night')}>
      <a className="skip" href="#main">{t('Skip to content', 'انتقل إلى المحتوى')}</a>
      {office && <aside className="rail">{menu}</aside>}
      <header className="top">
        <IconButton icon="menu" className="top-menu" label={t('Menu', 'القائمة')} onClick={() => setNav(true)} />
        <h1>{say(page.name)}</h1>
        {here.many ? <button type="button" className="top-branch" onClick={() => setWhere(true)} aria-label={t(`Branch: ${here.name[0]}. Change`, `الفرع: ${here.name[1]}. تغيير`)}><Icon name="pin" size="sm" /><b>{say(here.name)}</b><Icon name="down" size="sm" /></button> : <span className="top-branch"><Icon name="pin" size="sm" /><b>{say(here.name)}</b></span>}
        <LiveBadge />
        <div className="top-end">
          {tools}
          <button type="button" className="me" onClick={() => setWho(true)} aria-label={staff.me ? t(`Signed in as ${staff.me.fullName}. Sign out`, `الموظف ${staff.me.fullName}. تسجيل الخروج`) : me ? t(`Signed in as ${me.name}. Switch person`, `الموظف ${me.name}. تبديل`) : t('Choose a person', 'اختر شخصًا')}>
            <Avatar name={me?.name ?? '?'} /><span><b>{me?.name ?? t('Nobody', 'لا أحد')}</b><small>{role ? roleName(role, lang) : me?.title}</small></span>
          </button>
        </div>
      </header>
      {demo.screen === 'offline' && <p className="offline-bar" role="status"><Icon name="offline" />{t('You are offline. You see the last list we received.', 'أنت غير متصل. ترى آخر قائمة وصلتنا.')}</p>}
      <main key={path + w.branch + (asked ?? '')} id="main" className="page-staff" tabIndex={-1}>
        {!allowed ? <NoAccess onSwitch={() => setWho(true)} /> : demo.screen === 'loading' ? <Skeleton rows={8} /> : demo.screen === 'error' ? <Broken /> : children}
      </main>
      {nav && <Dialog side title={t('Go to', 'انتقل إلى')} onClose={() => setNav(false)}>{menu}</Dialog>}
      {where && <Dialog title={t('Which branch?', 'أي فرع؟')} onClose={() => setWhere(false)}><BranchList onDone={() => setWhere(false)} /></Dialog>}
      {pin && <MyPin onClose={() => setPin(false)} />}
      {who && staff.me && <Dialog title={staff.me.fullName} onClose={() => setWho(false)}>{lastTouch() === undefined && <Button wide icon="key" onClick={() => { setWho(false); setPin(true) }}>{t('My PIN', 'رمزي')}</Button>}<Button wide onClick={() => void signOut().then(() => setWho(false), () => toast({ text: ['No answer from the server. You are still signed in.', 'لا جواب من الخادم. ما زلت مسجل الدخول.'], tone: 'bad' }))}>{t('Sign out', 'تسجيل الخروج')}</Button></Dialog>}
      {who && !staff.me && <Dialog title={t('Who is working?', 'من يعمل الآن؟')} onClose={() => setWho(false)}><People onPick={() => setWho(false)} /></Dialog>}
      {demoUi}
    </div>
  )
}

function Nav({ path, onGo }: { path: string; onGo: () => void }) {
  const t = useT(), say = usePick(), can = useCan(), list = useRef<HTMLElement>(null)
  // On a low screen the last pages are below the edge: bring the open one into sight.
  useEffect(() => { list.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest' }) }, [path])
  const open = pages.filter((p) => can(...p.needs))
  const waiting = useWaiting()
  return (
    <nav ref={list} className="nav" aria-label={t('Pages', 'الصفحات')}>
      <Link href="/dashboard" className="nav-logo" onClick={onGo}><img src="/brand/logo-light.png" alt="Habibizza" /></Link>
      {(['floor', 'office'] as const).map((area) => {
        const here = open.filter((p) => p.area === area)
        return here.length > 0 && (
          <div key={area}>
            <p className="nav-area">{area === 'floor' ? t('Service', 'الخدمة') : t('Management', 'الإدارة')}</p>
            {here.map((p) => <Link key={p.path} href={p.path} onClick={onGo} aria-current={path === p.path ? 'page' : undefined}><Icon name={p.icon} />{say(p.name)}{!!waiting[p.path] && <b className="count">{waiting[p.path]}</b>}</Link>)}
          </div>
        )
      })}
      <div className="nav-tools"><ThemeChoiceRow /><LangButton /></div>
    </nav>
  )
}

export function People({ onPick }: { onPick?: () => void }) {
  const w = useWorld(), router = useRouter(), t = useT(), say = usePick()
  const groups = [undefined, ...w.branches.map((b) => b.id)].map((id) => ({ id, staff: w.staff.filter((s) => s.status === 'ACTIVE' && (id ? s.branches?.includes(id) : !s.branches?.length)) })).filter((g) => g.staff.length)
  const [, setId] = usePersonId(), me = useMe(), [lang] = useLang()
  return (
    <div className="stack">{groups.map((g) => <section key={g.id ?? ''} className="stack"><h2 className="people-of">{g.id ? say(branchName(w, g.id)) : t('Every branch', 'كل الفروع')}</h2><div className="people">
      {g.staff.map((s) => {
        const role = w.roles.find((r) => r.id === s.roleIds[0])
        return (
          <button key={s.id} type="button" className={cx('person', s.id === me?.id && 'is-on')} onClick={() => { setId(s.id); if (g.id) setBranch(g.id); router.push(homeOf[role?.home ?? 'ADMIN']); onPick?.() }}>
            <Avatar name={s.name} /><span><b>{s.name}</b><small>{role ? roleName(role, lang) : s.title}</small></span>{s.onShift && <i className="on-shift">{t('On shift', 'في الدوام')}</i>}
          </button>
        )
      })}
    </div></section>)}</div>
  )
}
export function ShiftButton() {
  const t = useT(), send = useSend(), me = useMe(), [busy, run] = useBusy()
  if (!me) return null
  return <Button icon="clock" disabled={busy} onClick={() => run(() => send({ type: 'staff.shift', on: !me.onShift }, me.onShift ? ['You are clocked out. Rest well.', 'سجّلت انصرافك. استرح جيدًا.'] : ['You are clocked in.', 'سجّلت حضورك.']))}>{me.onShift ? t('Clock out', 'تسجيل انصراف') : t('Clock in', 'تسجيل حضور')}</Button>
}
function NoAccess({ onSwitch }: { onSwitch: () => void }) {
  const t = useT()
  return <Empty icon="lock" title={t('This page is not part of your role.', 'هذه الصفحة ليست ضمن دورك.')}><Button tone="dark" onClick={onSwitch}>{fromServer ? t('Sign in as somebody else', 'الدخول بحساب آخر') : t('Switch person', 'تبديل الشخص')}</Button></Empty>
}
/** The website without an answer from the server. It keeps asking by itself. */
function NoAnswer() {
  const t = useT()
  return <div className="home-boot"><div className="stack" role="alert"><img src="/brand/logo-light.png" alt="Habibizza" /><p>{t('We cannot load the menu right now.', 'لا يمكننا تحميل القائمة الآن.')}</p><button type="button" className="btn btn-primary" onClick={readAgain}>{t('Try again', 'حاول مجددًا')}</button></div></div>
}
function Broken() {
  const t = useT()
  return <Empty icon="alert" title={t('Something went wrong on our side.', 'حدث خطأ من جهتنا.')}><Button tone="dark" onClick={() => location.reload()}>{t('Try again', 'حاول مجددًا')}</Button></Empty>
}
