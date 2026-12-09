// 版面：前台（玻璃頁首＋頁尾）、學員專區（左側選單）、後台（深色側欄＋手機底部頁籤）
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { BRAND } from '@cta/shared'
import { I } from './ui'
import { useSession, homeOf } from '../lib/session'
import { useScrolled } from '../lib/hooks'
import { initial, n } from '../lib/format'

export const Brand = ({ to = '/', light }: { to?: string; light?: boolean }) => (
  <Link to={to} className="brand" aria-label={`${BRAND.name} 首頁`}>
    <img src="/logo.svg" alt="" width={31} height={42} />
    <span className="min-w-0"><span className="brand-name" style={light ? { color: '#fff' } : undefined}>{BRAND.name}</span><span className="brand-en">{BRAND.en}</span></span>
  </Link>
)

const ABOUT = [
  { to: '/about', icon: 'shield-halved', t: '學院簡介', d: '我們在做什麼、為什麼做' },
  { to: '/about/plan', icon: 'route', t: '培訓計畫', d: '年度課程地圖與三階段學習路徑' },
  { to: '/about/team', icon: 'chalkboard-user', t: '師資團隊', d: '來自校園與業界的實務講師' },
  { to: '/about/org', icon: 'sitemap', t: '組織架構', d: '各組分工與聯絡窗口' },
]
const NAV = [
  { to: '/news', t: '最新消息', icon: 'newspaper' },
  { to: '/courses', t: '課程專區', icon: 'book-open' },
  { to: '/partners', t: '合作單位', icon: 'handshake' },
  { to: '/faq', t: '常見問題', icon: 'circle-question' },
  { to: '/contact', t: '聯絡我們', icon: 'envelope' },
]
const DARK_TOP = (p: string) => p === '/' || /^\/(about|news|courses|partners|faq|contact)(\/|$)/.test(p)

function UserMenu() {
  const { me, logout } = useSession()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  if (!me) return null
  const links = me.role === 'admin'
    ? [['/admin', 'gauge-high', '後台總覽'], ['/admin/enrollments', 'clipboard-check', '報名審核'], ['/admin/courses', 'book', '課程管理']]
    : [['/my', 'house-user', '學員專區'], ['/my/enrollments', 'clipboard-list', '我的報名'], ['/my/online', 'circle-play', '線上上課'], ['/my/history', 'chart-line', '學習歷程'], ['/my/profile', 'user-pen', '個人資料']]
  return (
    <div className="position-relative" ref={ref}>
      <button className="user-chip" onClick={() => setOpen(!open)} aria-expanded={open}><span className="avatar">{initial(me.name)}</span><span className="d-none d-xl-inline">{me.name}</span><I n="chevron-down" className="small text-secondary" /></button>
      <AnimatePresence>
        {open && (
          <motion.div className="dropdown-menu show p-2" style={{ right: 0, left: 'auto', top: 'calc(100% + 8px)', minWidth: 230 }} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            <div className="px-3 py-2 border-bottom mb-1"><b className="d-block">{me.name}</b><small className="text-secondary">{me.role === 'admin' ? '管理者' : '學員'}・{me.email}</small></div>
            {links.map(([to, ic, t]) => <Link key={to} className="dropdown-item rounded-3 py-2" to={to} onClick={() => setOpen(false)}><I n={ic} fw className="me-2 text-teal" />{t}</Link>)}
            <div className="dropdown-divider" />
            <button className="dropdown-item rounded-3 py-2 text-danger" onClick={async () => { setOpen(false); await logout(); nav('/') }}><I n="right-from-bracket" fw className="me-2" />登出</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Header() {
  const { pathname } = useLocation()
  const { me } = useSession()
  const scrolled = useScrolled(24)
  const [mega, setMega] = useState(false)
  const [mob, setMob] = useState(false)
  useEffect(() => { setMega(false); setMob(false) }, [pathname])
  const dark = DARK_TOP(pathname)
  const cls = scrolled || !dark ? 'scrolled' : 'on-dark'
  const aboutOn = pathname.startsWith('/about')
  return (
    <>
      <header className={`site-hd ${cls}`}>
        <div className="container-xl inner">
          <Brand />
          <nav className="main-nav" aria-label="主選單">
            <div className="position-relative" onMouseEnter={() => setMega(true)} onMouseLeave={() => setMega(false)}>
              <button className={`nav-link btn btn-link text-decoration-none${aboutOn ? ' active' : ''}`} aria-expanded={mega} onClick={() => setMega(!mega)}>關於學院 <I n="chevron-down" className="small ms-1" /></button>
              <AnimatePresence>
                {mega && (
                  <motion.div className="mega" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.18 }}>
                    {ABOUT.map((a) => <Link key={a.to} to={a.to}><span className="ic"><I n={a.icon} /></span><span><b>{a.t}</b><small>{a.d}</small></span></Link>)}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            {NAV.map((x) => <NavLink key={x.to} to={x.to} className="nav-link">{x.t}</NavLink>)}
          </nav>
          <div className="hd-actions">
            {me ? <div className="d-none d-lg-flex"><UserMenu /></div> : (
              <div className="d-none d-lg-flex gap-2">
                <Link to="/register" className="btn btn-outline-secondary hd-btn-outline">註冊</Link>
                <Link to="/login" className="btn btn-primary"><I n="right-to-bracket" />登入</Link>
              </div>
            )}
            <button className={`burger btn btn-icon ${cls === 'on-dark' ? 'btn-ghost-light' : 'btn-light'}`} onClick={() => setMob(true)} aria-label="開啟選單"><I n="bars" /></button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {mob && (
          <motion.div className="mnav" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.target === e.currentTarget && setMob(false)}>
            <motion.nav className="mnav-panel" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }} aria-label="手機選單">
              <div className="d-flex align-items-center justify-content-between mb-2"><Brand /><button className="btn btn-light btn-icon" onClick={() => setMob(false)} aria-label="關閉選單"><I n="xmark" /></button></div>
              {me ? (
                <Link to={homeOf(me.role)} className="d-flex align-items-center gap-3 p-3 rounded-4 bg-teal-soft text-decoration-none text-ink mb-2"><span className="avatar">{initial(me.name)}</span><span><b className="d-block">{me.name}</b><small className="text-secondary">前往{me.role === 'admin' ? '管理後台' : '學員專區'}</small></span><I n="arrow-right" className="ms-auto text-teal" /></Link>
              ) : (
                <div className="d-grid gap-2 mb-2" style={{ gridTemplateColumns: '1fr 1fr' }}><Link to="/register" className="btn btn-outline-secondary">註冊</Link><Link to="/login" className="btn btn-primary">登入</Link></div>
              )}
              <div className="grp">關於學院</div>
              {ABOUT.map((a) => <NavLink key={a.to} end to={a.to} className="l"><I n={a.icon} fw />{a.t}</NavLink>)}
              <div className="grp">探索</div>
              {NAV.map((x) => <NavLink key={x.to} to={x.to} className="l"><I n={x.icon} fw />{x.t}</NavLink>)}
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function Footer() {
  const { visits } = useSession()
  return (
    <footer className="site-ft">
      <div className="container-xl">
        <div className="row g-4">
          <div className="col-lg-4">
            <div className="d-flex align-items-center gap-3 mb-3"><img src="/logo.svg" alt="" height={52} /><div><b className="brand-name d-block">{BRAND.name}</b><span className="brand-en" style={{ color: 'rgba(255,255,255,.5)' }}>{BRAND.en}</span></div></div>
            <p className="small mb-3" style={{ maxWidth: 340 }}>為校園資訊人員設計的資安課程平台，從制度、技術到證照，陪學校把資安能力留在組織裡。</p>
            <div className="d-inline-flex align-items-center gap-2 small px-3 py-2 rounded-3" style={{ background: 'rgba(255,255,255,.06)' }}><I n="chart-simple" className="text-success" />累計瀏覽 <b className="num text-white">{n(visits)}</b> 人次</div>
          </div>
          <div className="col-6 col-lg-2"><h4>關於學院</h4><ul>{ABOUT.map((a) => <li key={a.to}><Link to={a.to}>{a.t}</Link></li>)}</ul></div>
          <div className="col-6 col-lg-2"><h4>探索</h4><ul>{NAV.map((x) => <li key={x.to}><Link to={x.to}>{x.t}</Link></li>)}</ul></div>
          <div className="col-lg-4">
            <h4>聯絡資訊</h4>
            <ul>
              <li><I n="location-dot" fw className="me-2 text-success" />示範市示範區學府路 100 號 資訊大樓 4 樓</li>
              <li><I n="phone" fw className="me-2 text-success" />(02) 2000-0000 分機 1234</li>
              <li><I n="envelope" fw className="me-2 text-success" />service@example.edu.tw</li>
              <li><I n="clock" fw className="me-2 text-success" />週一至週五 09:00–17:00</li>
            </ul>
          </div>
        </div>
        <div className="copy"><span>© 2026 {BRAND.name} {BRAND.en}</span><span><I n="circle-info" className="me-1" />作品集示範網站：單位、人物與聯絡方式皆為虛構</span></div>
      </div>
    </footer>
  )
}

function DemoBar() {
  return <div className="demo-bar"><I n="flask" className="me-1" />這是作品集示範網站，<b>每位訪客都有獨立的示範資料</b>，可以放心操作；資料 24 小時後自動重置。</div>
}
function ToTop() {
  const s = useScrolled(600)
  return <AnimatePresence>{s && <motion.button className="to-top" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="回到頁首"><I n="arrow-up" /></motion.button>}</AnimatePresence>
}
export function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}
const Page = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation()
  return <motion.div key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>{children}</motion.div>
}

export function PublicLayout() {
  return <><DemoBar /><Header /><main id="main"><Page><Outlet /></Page></main><Footer /><ToTop /></>
}

/** 子頁深色頁首 */
export function PageHead({ eyebrow, title, desc, crumbs, children }: { eyebrow?: string; title: ReactNode; desc?: ReactNode; crumbs?: [string, string?][]; children?: ReactNode }) {
  return (
    <section className="page-hd">
      <div className="grid-bg" />
      <div className="container-xl position-relative">
        {crumbs && <nav className="crumbs" aria-label="麵包屑"><Link to="/"><I n="house" /></Link>{crumbs.map(([t, to], i) => <span key={i} className="d-inline-flex align-items-center gap-2"><I n="chevron-right" />{to ? <Link to={to}>{t}</Link> : <span>{t}</span>}</span>)}</nav>}
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>{title}</motion.h1>
        {desc && <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.08 }}>{desc}</motion.p>}
        {children}
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- 學員專區 */
const MY = [
  { to: '/my', icon: 'house-user', t: '專區首頁', end: true },
  { to: '/my/enrollments', icon: 'clipboard-list', t: '報名課程瀏覽及取消' },
  { to: '/my/online', icon: 'circle-play', t: '線上課程上課' },
  { to: '/my/onsite', icon: 'building-columns', t: '實體課程上課' },
  { to: '/my/history', icon: 'chart-line', t: '學習歷程' },
  { to: '/my/profile', icon: 'user-pen', t: '個人資料修改' },
  { to: '/my/password', icon: 'key', t: '變更密碼' },
]
function SideLinks({ items }: { items: { to: string; icon: string; t: string; end?: boolean; cnt?: number }[] }) {
  return <>{items.map((x) => (
    <NavLink key={x.to} to={x.to} end={x.end} className="side-link">
      {({ isActive }) => <>{isActive && <motion.span layoutId="sidebar" className="bar" />}<I n={x.icon} />{x.t}{!!x.cnt && <span className="cnt">{x.cnt}</span>}</>}
    </NavLink>
  ))}</>
}
export function StudentLayout() {
  const { me } = useSession()
  return (
    <><DemoBar /><Header />
      <main className="container-xl">
        <div className="dash">
          <aside className="dash-side" aria-label="學員選單">
            {me && <div className="who"><span className="avatar lg">{initial(me.name)}</span><div className="min-w-0"><b>{me.name}</b><small>{me.org}</small><small>{me.jobTitle}</small></div></div>}
            <SideLinks items={MY} />
          </aside>
          <div className="min-w-0"><Page><Outlet /></Page></div>
        </div>
      </main>
      <Footer /><ToTop />
    </>
  )
}

/* ---------------------------------------------------------------- 後台 */
const ADM: { g: string; items: { to: string; icon: string; t: string; end?: boolean }[] }[] = [
  { g: '營運', items: [{ to: '/admin', icon: 'gauge-high', t: '營運總覽', end: true }, { to: '/admin/enrollments', icon: 'clipboard-check', t: '報名審核' }, { to: '/admin/courses', icon: 'book', t: '課程管理' }, { to: '/admin/students', icon: 'users', t: '學員管理' }] },
  { g: '內容', items: [{ to: '/admin/news', icon: 'newspaper', t: '最新消息' }, { to: '/admin/faqs', icon: 'circle-question', t: '常見問題' }, { to: '/admin/messages', icon: 'envelope-open-text', t: '聯絡訊息' }] },
  { g: '系統', items: [{ to: '/admin/logs', icon: 'clock-rotate-left', t: '操作紀錄' }] },
]
const MTAB = [['/admin', 'gauge-high', '總覽'], ['/admin/enrollments', 'clipboard-check', '審核'], ['/admin/courses', 'book', '課程'], ['/admin/students', 'users', '學員'], ['/admin/more', 'ellipsis', '更多']]
export function AdminLayout() {
  const { me, logout } = useSession()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const title = ADM.flatMap((g) => g.items).filter((x) => x.end ? pathname === x.to : pathname.startsWith(x.to)).sort((a, b) => b.to.length - a.to.length)[0]?.t ?? (pathname === '/admin/more' ? '更多功能' : '管理後台')
  return (
    <div className="admin-shell">
      <aside className="admin-side" aria-label="後台選單">
        <Brand to="/admin" light />
        {ADM.map((g) => <div key={g.g}><div className="grp-lb">{g.g}</div><SideLinks items={g.items} /></div>)}
        <div className="mt-auto pt-3">
          <Link to="/" className="side-link"><I n="arrow-up-right-from-square" />回到前台網站</Link>
          <button className="side-link w-100 border-0 bg-transparent" onClick={async () => { await logout(); nav('/login') }}><I n="right-from-bracket" />登出</button>
        </div>
      </aside>
      <div className="min-w-0">
        <div className="admin-top">
          <Link to="/admin" className="d-lg-none flex-none"><img src="/logo.svg" alt="資安技能學院" height={34} /></Link>
          <div className="admin-crumb"><span className="d-none d-md-inline">管理後台</span><I n="chevron-right" className="small d-none d-md-inline" /><b>{title}</b></div>
          <div className="ms-auto d-flex align-items-center gap-2">
            <Link to="/" className="btn btn-light btn-sm d-none d-md-inline-flex"><I n="globe" />前台</Link>
            {me && <span className="user-chip"><span className="avatar">{initial(me.name)}</span><span className="d-none d-sm-inline">{me.name}</span></span>}
          </div>
        </div>
        <main className="admin-main"><Page><Outlet /></Page></main>
      </div>
      <nav className="admin-mtab" aria-label="後台頁籤">{MTAB.map(([to, ic, t]) => <NavLink key={to} to={to} end={to === '/admin'}><I n={ic} />{t}</NavLink>)}</nav>
    </div>
  )
}
export const ADMIN_MENU = ADM
