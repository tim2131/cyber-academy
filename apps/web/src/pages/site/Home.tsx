// 首頁：依原設計稿——主視覺輪播、最新消息（左分類／右表格）、課程列表（分類膠囊＋表格）
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { CATEGORIES, NEWS_CATEGORIES, type Category } from '@cta/shared'
import { api } from '../../lib/api'
import { useFetch, useTitle, reduced } from '../../lib/hooks'
import { useSession, homeOf } from '../../lib/session'
import { ymd } from '../../lib/format'
import { I, Skel, ErrorBox } from '../../components/ui'
import { SecTitle } from '../../components/layout'
import { type CourseCardT } from '../../components/course'
import { NetCanvas, Terminal } from '../../components/fx'

interface NewsRow { id: number; category: string; title: string; summary: string; pinned: boolean; publishedAt: string }
interface HomeRes { courses: CourseCardT[]; news: NewsRow[]; categories: Record<Category, number> }
interface Paged<T> { data: T[] }

// 主視覺三張：每張是不同的動態背景，不使用外部圖片
const SLIDES = [
  { bg: 'radial-gradient(900px 500px at 75% 30%, rgba(155, 70, 220, .55), transparent 60%), radial-gradient(700px 400px at 20% 80%, rgba(62, 182, 210, .45), transparent 60%), linear-gradient(135deg, #12082A, #1D0F45 50%, #0B2A44)', title: <>把資安能力<br />留在校園裡</>, text: '為學校資訊人員規劃的資安課程：管理制度、攻防實作到國際證照，線上與實體一站完成。', cta: ['/courses', '瀏覽課程'] as const, side: 'terminal' },
  { bg: 'radial-gradient(800px 500px at 70% 40%, rgba(221, 75, 57, .5), transparent 60%), linear-gradient(135deg, #2F3845, #1E2530 60%, #3A2230)', title: <>115 年度課程<br />開放報名中</>, text: '職能、專業、證照、通識四大類課程，依職務選擇起點；額滿課程可登記備取。', cta: ['/courses?state=open', '查看開放課程'] as const, side: 'shield' },
  { bg: 'radial-gradient(800px 500px at 72% 35%, rgba(83, 182, 62, .45), transparent 60%), radial-gradient(600px 400px at 15% 85%, rgba(62, 182, 210, .35), transparent 60%), linear-gradient(135deg, #0E2330, #123A3A 60%, #1C3B22)', title: <>學習歷程<br />與研習證明數位化</>, text: '完成章節、測驗與問卷就能下載研習證明，時數自動累積到個人學習歷程。', cta: ['/login', '示範帳號登入'] as const, side: 'cert' },
]

function Hero() {
  const [i, setI] = useState(0)
  const [pause, setPause] = useState(false)
  useEffect(() => {
    if (pause || reduced()) return
    const t = setTimeout(() => setI((x) => (x + 1) % SLIDES.length), 6500)
    return () => clearTimeout(t)
  }, [i, pause])
  const s = SLIDES[i]
  return (
    <section className="hero-carousel" onMouseEnter={() => setPause(true)} onMouseLeave={() => setPause(false)} aria-roledescription="輪播" aria-label="主視覺">
      <AnimatePresence initial={false}>
        <motion.div key={i} className="slide" style={{ background: s.bg }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
          <NetCanvas density={0.00008} />
          <div className="container-xl h-100 position-relative">
            <div className="row h-100 align-items-center g-4">
              <div className="col-lg-6">
                <div className="copy">
                  <motion.h2 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.15 }}>{s.title}</motion.h2>
                  <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.25 }}>{s.text}</motion.p>
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}><Link to={s.cta[0]} className="btn btn-primary btn-lg px-4">{s.cta[1]}<I n="arrow-right" /></Link></motion.div>
                </div>
              </div>
              <div className="col-lg-6 d-none d-lg-block">
                <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, delay: 0.2 }} className="d-flex justify-content-end">
                  {s.side === 'terminal' && <div style={{ width: 'min(100%, 520px)' }}><Terminal /></div>}
                  {s.side === 'shield' && <img src="/logo.svg" alt="" style={{ height: 300, filter: 'drop-shadow(0 30px 50px rgba(0,0,0,.45))' }} />}
                  {s.side === 'cert' && (
                    <div className="bg-white text-ink rounded-4 p-4 shadow-lg" style={{ width: 380, transform: 'rotate(-3deg)' }}>
                      <div className="d-flex align-items-center gap-2 mb-2"><img src="/logo.svg" alt="" height={34} /><b>研習證明</b></div>
                      <div className="small text-secondary mb-3">CERTIFICATE OF COMPLETION</div>
                      <div className="fw-bold fs-5 mb-1">課程名稱</div>
                      <div className="small text-secondary">研習時數與測驗成績由系統自動帶入</div>
                      <div className="mt-3 pt-3 border-top d-flex justify-content-between small"><span className="mono">證書編號 CSA-…</span><span style={{ color: 'var(--coral)', fontWeight: 800 }}>學院印信</span></div>
                    </div>
                  )}
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
      <button className="arrow l" onClick={() => setI((i + SLIDES.length - 1) % SLIDES.length)} aria-label="上一張"><I n="chevron-left" /></button>
      <button className="arrow r" onClick={() => setI((i + 1) % SLIDES.length)} aria-label="下一張"><I n="chevron-right" /></button>
      <div className="dots">{SLIDES.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`第 ${k + 1} 張`} aria-current={k === i} />)}</div>
    </section>
  )
}

function NewsBlock() {
  const nav = useNavigate()
  const [cat, setCat] = useState('')
  const { data, error, reload } = useFetch(() => api.get<Paged<NewsRow>>('/news', { category: cat }), [cat])
  const rows = (data?.data ?? []).slice(0, 5)
  return (
    <section className="news-split">
      <div className="l">
        <SecTitle zh="最新消息" en="News" />
        <div className="cat-pills" role="tablist" aria-label="消息分類">
          {[['', '全部消息'], ...NEWS_CATEGORIES.map((c) => [c, c])].map(([v, t]) => (
            <motion.button key={v || 'all'} role="tab" aria-selected={cat === v} className={cat === v ? 'on' : ''} onClick={() => setCat(v)} whileTap={{ scale: 0.96 }}>{t}</motion.button>
          ))}
        </div>
      </div>
      <div className="r">
        {error ? <ErrorBox msg={error} onRetry={reload} /> : (
          <div style={{ borderRadius: 4, overflow: 'hidden' }}>
            <table className="otable">
              <thead><tr><th style={{ width: 130 }}>發布日期</th><th style={{ width: 110 }}>文章分類</th><th>文章標題</th></tr></thead>
              <tbody>
                <AnimatePresence mode="popLayout">
                  {data ? rows.map((x, k) => (
                    <motion.tr key={`${cat}-${x.id}`} className="go" onClick={() => nav(`/news/${x.id}`)} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: k * 0.05 }}>
                      <td className="mono small">{ymd(x.publishedAt)}</td>
                      <td><span className="tag-cyan">{x.category}</span></td>
                      <td className="t">{x.pinned && <I n="thumbtack" className="me-2" />}<Link to={`/news/${x.id}`} className="text-reset text-decoration-none">{x.title}</Link></td>
                    </motion.tr>
                  )) : [0, 1, 2, 3, 4].map((k) => <tr key={k}><td colSpan={3}><Skel h={18} /></td></tr>)}
                </AnimatePresence>
                {data && rows.length === 0 && <tr><td colSpan={3} className="text-secondary py-4">這個分類目前沒有消息</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="text-center text-lg-end mt-4"><Link to={`/news${cat ? `?category=${encodeURIComponent(cat)}` : ''}`} className="btn-more">查看更多</Link></div>
      </div>
    </section>
  )
}

function CourseBlock({ data }: { data: HomeRes | null }) {
  const nav = useNavigate()
  const [cat, setCat] = useState('')
  const list = useMemo(() => (data?.courses ?? []).filter((c) => !cat || c.category === cat).slice(0, 5), [data, cat])
  return (
    <section className="course-sec">
      <div className="container-xl">
        <SecTitle zh="課程列表" en="Course List" />
        <div className="tab-pills" role="tablist" aria-label="課程分類">
          {[['', '全部課程'], ...CATEGORIES.map((c) => [c, `資安${c.replace('訓練', '')}訓練課程`])].map(([v, t]) => (
            <motion.button key={v || 'all'} role="tab" aria-selected={cat === v} className={cat === v ? 'on' : ''} onClick={() => setCat(v)} whileTap={{ scale: 0.96 }}>{t}</motion.button>
          ))}
        </div>
        <div className="shadow-sm" style={{ borderRadius: 4, overflow: 'hidden' }}>
          <table className="otable">
            <thead><tr><th style={{ width: 140 }}>開課日期</th><th style={{ width: 170 }}>開課類別</th><th>課程名稱</th><th style={{ width: 140 }}>報名截止日</th><th style={{ width: 140 }}>課程瀏覽</th></tr></thead>
            <tbody>
              <AnimatePresence mode="popLayout">
                {data ? list.map((c, k) => (
                  <motion.tr key={`${cat}-${c.id}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: k * 0.05 }}>
                    <td className="mono small">{ymd(c.startDate)}</td>
                    <td>資安{c.category}課程</td>
                    <td className="t">{c.title}<span className="d-block small text-secondary fw-normal">{c.code}・{c.hours} 小時・名額 {c.taken}/{c.capacity}</span></td>
                    <td className="mono small">{ymd(c.deadline)}</td>
                    <td className="btns"><button className="btn-view" onClick={() => nav(`/courses/${c.id}`)}><I n="eye" />查看課程</button></td>
                  </motion.tr>
                )) : [0, 1, 2, 3, 4].map((k) => <tr key={k}><td colSpan={5}><Skel h={18} /></td></tr>)}
              </AnimatePresence>
              {data && list.length === 0 && <tr><td colSpan={5} className="text-secondary py-4">這個分類目前沒有開放報名的課程，<Link to={`/courses?category=${encodeURIComponent(cat)}`}>看看全部課程</Link></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="text-center text-md-end mt-4"><Link to={`/courses${cat ? `?category=${encodeURIComponent(cat)}` : ''}`} className="btn-more">查看更多</Link></div>
      </div>
    </section>
  )
}

export default function Home() {
  useTitle('')
  const { me } = useSession()
  const { data, error, reload } = useFetch(() => api.get<HomeRes>('/home'), [])
  return (
    <>
      <Hero />
      <NewsBlock />
      {error ? <div className="container-xl py-4"><ErrorBox msg={error} onRetry={reload} /></div> : <CourseBlock data={data} />}
      {me && <div className="text-center py-3" style={{ background: 'var(--cream)' }}><Link to={homeOf(me.role)} className="btn btn-slate btn-sm"><I n="house-user" />前往{me.role === 'admin' ? '管理後台' : '學員專區'}</Link></div>}
    </>
  )
}
