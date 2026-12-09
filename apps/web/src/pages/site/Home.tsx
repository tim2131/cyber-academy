import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import { CATEGORIES, CATEGORY_INFO, type Category } from '@cta/shared'
import { api } from '../../lib/api'
import { useFetch, useTitle } from '../../lib/hooks'
import { useSession, homeOf } from '../../lib/session'
import { ymd } from '../../lib/format'
import { I, Reveal, CountUp, SegTabs, Skel, ErrorBox } from '../../components/ui'
import { CourseCard, type CourseCardT } from '../../components/course'
import { NetCanvas, Terminal } from '../../components/fx'

interface HomeRes {
  courses: CourseCardT[]
  news: { id: number; category: string; title: string; summary: string; pinned: boolean; publishedAt: string }[]
  stats: { learners: number; hours: number; courses: number; teachers: number; satisfaction: number }
  categories: Record<Category, number>
}
export const PARTNERS: [string, string][] = [
  ['示範大學', 'building-columns'], ['示範科技大學', 'microchip'], ['示範教育大學', 'book'], ['示範高級中學', 'school'], ['示範市教育局', 'landmark'],
  ['示範資安顧問公司', 'shield-halved'], ['示範雲端服務公司', 'cloud'], ['示範資訊學會', 'people-group'], ['示範網路中心', 'network-wired'], ['示範國民中學', 'school-flag'],
]
const STEPS = [
  { icon: 'magnifying-glass', t: '找課程', d: '依職務、分類、上課方式篩選，看清楚時數與名額。' },
  { icon: 'file-signature', t: '線上報名', d: '填寫報名動機送出，審核結果會出現在學員專區。' },
  { icon: 'laptop-code', t: '上課學習', d: '線上課程隨時看，實體課程現場簽到，進度自動記錄。' },
  { icon: 'award', t: '取得證書', d: '完成測驗與問卷就能下載研習證明，時數累積到學習歷程。' },
]

export default function Home() {
  useTitle('')
  const nav = useNavigate()
  const { me } = useSession()
  const { data, error, reload } = useFetch(() => api.get<HomeRes>('/home'), [])
  const [cat, setCat] = useState('')
  const [kw, setKw] = useState('')
  const list = useMemo(() => (data?.courses ?? []).filter((c) => !cat || c.category === cat).slice(0, 6), [data, cat])
  const pinned = data?.news.find((x) => x.pinned) ?? data?.news[0]
  const rest = (data?.news ?? []).filter((x) => x !== pinned).slice(0, 5)

  return (
    <>
      {/* 主視覺 */}
      <section className="hero">
        <div className="grid-bg" />
        <NetCanvas />
        <div className="container-xl position-relative">
          <div className="row align-items-center g-5">
            <div className="col-lg-6">
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="hero-pill mb-4"><b>NEW</b>115 年度課程開放報名中<I n="arrow-right" className="small" /></motion.div>
              <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}>
                把資安能力<br /><span className="grad">留在校園裡</span>
              </motion.h1>
              <motion.p className="lead mt-3 mb-4" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.18 }}>
                為學校資訊人員設計的資安課程平台。從管理制度、攻防實作到國際證照，線上與實體課程一站完成報名、上課、測驗與證書。
              </motion.p>
              <motion.form initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.26 }} className="d-flex gap-2 mb-4" style={{ maxWidth: 520 }} onSubmit={(e) => { e.preventDefault(); nav(`/courses${kw.trim() ? `?q=${encodeURIComponent(kw.trim())}` : ''}`) }}>
                <div className="position-relative flex-grow-1">
                  <I n="magnifying-glass" className="position-absolute top-50 translate-middle-y" />
                  <input className="form-control form-control-lg" style={{ paddingLeft: '2.75rem', background: 'rgba(255,255,255,.96)', border: 0 }} placeholder="搜尋課程，例如：滲透測試、ISO 27001" value={kw} onChange={(e) => setKw(e.target.value)} aria-label="搜尋課程" />
                </div>
                <button className="btn btn-glow btn-lg flex-none">搜尋</button>
              </motion.form>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="d-flex flex-wrap gap-2">
                <Link to="/courses" className="btn btn-ghost-light"><I n="book-open" />瀏覽全部課程</Link>
                {me ? <Link to={homeOf(me.role)} className="btn btn-ghost-light"><I n="house-user" />前往{me.role === 'admin' ? '管理後台' : '學員專區'}</Link>
                  : <Link to="/login" className="btn btn-ghost-light"><I n="user-shield" />示範帳號登入</Link>}
              </motion.div>
            </div>
            <div className="col-lg-6 d-none d-md-block">
              <motion.div className="position-relative" initial={{ opacity: 0, y: 30, rotate: -1 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}>
                <Terminal />
                <motion.div className="float-badge" style={{ left: -28, bottom: -26 }} animate={{ y: [0, -8, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}>
                  <span className="ic" style={{ background: 'var(--green)' }}><I n="certificate" /></span><span><b className="d-block">研習證明已核發</b><small className="text-secondary">個人資料保護法校園實務</small></span>
                </motion.div>
                <motion.div className="float-badge" style={{ right: -14, top: -24 }} animate={{ y: [0, 8, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 1 }}>
                  <span className="ic" style={{ background: 'var(--teal)' }}><I n="user-check" /></span><span><b className="d-block">正取通知</b><small className="text-secondary">網頁滲透測試入門</small></span>
                </motion.div>
              </motion.div>
            </div>
          </div>
          <div className="stat-strip">
            {data ? <>
              <div><b><CountUp to={data.stats.learners} /></b><span>累計學員人次</span></div>
              <div><b><CountUp to={data.stats.hours} suffix="+" /></b><span>累計研習時數</span></div>
              <div><b><CountUp to={data.stats.courses} /></b><span>開設課程</span></div>
              <div><b><CountUp to={data.stats.satisfaction} dec={1} suffix=" / 5" /></b><span>課後滿意度</span></div>
            </> : [0, 1, 2, 3].map((i) => <div key={i}><Skel h={34} w={90} className="mb-2 opacity-25" /><Skel h={12} w={70} className="opacity-25" /></div>)}
          </div>
        </div>
      </section>

      {/* 課程分類 */}
      <section className="section">
        <div className="container-xl">
          <Reveal className="text-center mb-5"><div className="eyebrow">Learning tracks</div><h2 className="section-title">四大類課程，對應不同職務</h2><p className="lead-muted mx-auto">不論是第一次接觸資安的教職員，還是要考國際證照的資訊組長，都能找到適合的起點。</p></Reveal>
          <div className="row g-3 g-lg-4">
            {CATEGORIES.map((c, i) => (
              <div key={c} className="col-6 col-lg-3">
                <Reveal delay={i * 0.08} className="h-100">
                  <Link to={`/courses?category=${encodeURIComponent(c)}`} className={`cat-tile tone-${CATEGORY_INFO[c].tone}`}>
                    <span className="n">0{i + 1}</span>
                    <span className="ic"><I n={CATEGORY_INFO[c].icon} /></span>
                    <h3>{c}</h3>
                    <p className="d-none d-sm-block">{CATEGORY_INFO[c].desc}</p>
                    <span className="go">{data ? `${data.categories[c] ?? 0} 門課程` : '…'}<I n="arrow-right" /></span>
                  </Link>
                </Reveal>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 開放報名課程 */}
      <section className="section pt-0">
        <div className="container-xl">
          <Reveal className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
            <div><div className="eyebrow">Open for enrollment</div><h2 className="section-title mb-0">近期開放報名</h2></div>
            <Link to="/courses?state=open" className="btn btn-soft">全部開放課程<I n="arrow-right" /></Link>
          </Reveal>
          <div className="mb-4"><SegTabs layout="home" value={cat} onChange={setCat} items={[{ v: '', t: '全部' }, ...CATEGORIES.map((c) => ({ v: c, t: c }))]} /></div>
          {error ? <ErrorBox msg={error} onRetry={reload} /> : (
            <div className="row g-4">
              {data ? list.map((c, i) => <div key={c.id} className="col-md-6 col-lg-4"><Reveal delay={(i % 3) * 0.06} className="h-100"><CourseCard c={c} /></Reveal></div>)
                : [0, 1, 2].map((i) => <div key={i} className="col-md-6 col-lg-4"><Skel h={360} r={18} /></div>)}
              {data && list.length === 0 && <div className="col-12 text-center text-secondary py-5">這個分類目前沒有開放報名的課程，<Link to={`/courses?category=${encodeURIComponent(cat)}`}>看看已截止的課程</Link></div>}
            </div>
          )}
        </div>
      </section>

      {/* 學習流程 */}
      <section className="section" style={{ background: 'linear-gradient(160deg,#071A27,#0B2233 60%,#0D3346)', color: '#fff' }}>
        <div className="container-xl">
          <Reveal className="text-center mb-5"><div className="eyebrow" style={{ color: 'var(--teal-bright)' }}>How it works</div><h2 className="section-title text-white">四個步驟，完成一門課</h2></Reveal>
          <div className="row g-4 position-relative">
            <motion.div className="d-none d-lg-block position-absolute" style={{ top: 34, left: '12.5%', right: '12.5%', width: 'auto', padding: 0, height: 2, background: 'linear-gradient(90deg,#45BFBD,#53B63E,#F4D70B)', transformOrigin: 'left', zIndex: 0 }} initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} />
            {STEPS.map((s, i) => (
              <div key={s.t} className="col-6 col-lg-3 text-center position-relative">
                <Reveal delay={0.2 + i * 0.15}>
                  <div className="mx-auto mb-3 d-grid" style={{ width: 68, height: 68, borderRadius: 20, placeItems: 'center', background: '#0F2E40', border: '1px solid rgba(69,191,189,.4)', color: 'var(--teal-bright)', fontSize: '1.5rem', position: 'relative', zIndex: 1 }}><I n={s.icon} /></div>
                  <div className="mono small" style={{ color: 'rgba(255,255,255,.45)' }}>STEP 0{i + 1}</div>
                  <h3 className="h5 text-white mt-1">{s.t}</h3>
                  <p className="small mb-0" style={{ color: 'rgba(255,255,255,.65)' }}>{s.d}</p>
                </Reveal>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 最新消息 */}
      <section className="section">
        <div className="container-xl">
          <Reveal className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
            <div><div className="eyebrow">Latest news</div><h2 className="section-title mb-0">最新消息</h2></div>
            <Link to="/news" className="btn btn-soft">更多消息<I n="arrow-right" /></Link>
          </Reveal>
          <div className="row g-4">
            <div className="col-lg-5">
              {pinned ? (
                <Reveal className="h-100">
                  <Link to={`/news/${pinned.id}`} className="d-flex flex-column h-100 p-4 rounded-4 text-decoration-none card-lift" style={{ background: 'linear-gradient(150deg,#0F7F7D,#13324A)', color: '#fff', minHeight: 280 }}>
                    <div className="d-flex gap-2 mb-3"><span className="badge bg-warning text-dark"><I n="thumbtack" className="me-1" />置頂</span><span className="badge" style={{ background: 'rgba(255,255,255,.15)' }}>{pinned.category}</span></div>
                    <h3 className="h4 text-white" style={{ lineHeight: 1.45 }}>{pinned.title}</h3>
                    <p style={{ color: 'rgba(255,255,255,.75)' }}>{pinned.summary}</p>
                    <div className="mt-auto d-flex justify-content-between align-items-center small" style={{ color: 'rgba(255,255,255,.7)' }}><span className="mono">{ymd(pinned.publishedAt)}</span><span className="fw-semibold text-white">閱讀全文 <I n="arrow-right" /></span></div>
                  </Link>
                </Reveal>
              ) : <Skel h={280} r={16} />}
            </div>
            <div className="col-lg-7">
              <div className="table-card">
                {data ? rest.map((x, i) => (
                  <Reveal key={x.id} delay={i * 0.05} y={10}>
                    <Link to={`/news/${x.id}`} className="d-flex align-items-center gap-3 px-4 py-3 text-decoration-none text-ink border-bottom news-row">
                      <span className="mono small text-secondary flex-none" style={{ width: 86 }}>{ymd(x.publishedAt)}</span>
                      <span className="badge badge-soft-teal flex-none">{x.category}</span>
                      <span className="fw-semibold text-truncate flex-grow-1">{x.title}</span>
                      <I n="chevron-right" className="small text-secondary flex-none" />
                    </Link>
                  </Reveal>
                )) : [0, 1, 2, 3, 4].map((i) => <div key={i} className="px-4 py-3 border-bottom"><Skel h={18} /></div>)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 合作單位 */}
      <section className="section-sm pt-0">
        <div className="container-xl">
          <p className="text-center text-secondary small mb-3"><I n="handshake" className="me-1 text-teal" />與各級學校及教育單位一起推動校園資安（示範名稱）</p>
          <div className="marquee"><div className="track">{[...PARTNERS, ...PARTNERS].map(([t, ic], i) => <span key={i} className="partner-chip"><I n={ic} />{t}</span>)}</div></div>
        </div>
      </section>

      {/* 行動呼籲 */}
      <section className="section-sm">
        <div className="container-xl">
          <Reveal>
            <div className="position-relative overflow-hidden rounded-5 p-4 p-lg-5 text-white" style={{ background: 'radial-gradient(500px 240px at 90% 0%, rgba(244,215,11,.25), transparent 60%), linear-gradient(120deg,#0F7F7D,#13324A)' }}>
              <div className="row align-items-center g-4">
                <div className="col-lg-8"><h2 className="text-white mb-2" style={{ fontSize: 'clamp(1.5rem,1.1rem + 1.2vw,2.2rem)' }}>今年的研習時數，從這裡開始累積</h2><p className="mb-0" style={{ color: 'rgba(255,255,255,.8)' }}>註冊帳號後即可報名課程；也可以直接用示範帳號體驗學員與管理者兩種角色。</p></div>
                <div className="col-lg-4 d-flex flex-wrap gap-2 justify-content-lg-end">
                  <Link to="/register" className="btn btn-light btn-lg text-ink"><I n="user-plus" />免費註冊</Link>
                  <Link to="/login" className="btn btn-ghost-light btn-lg">示範登入</Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
