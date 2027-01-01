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

interface NewsRow { id: number; category: string; title: string; summary: string; pinned: boolean; publishedAt: string }
interface HomeRes { courses: CourseCardT[]; news: NewsRow[]; categories: Record<Category, number> }
interface Paged<T> { data: T[] }

// 主視覺三張：原創的光點＋程式碼背景圖（tools/gen-hero.py 產生），文字壓在左側暗部
const SLIDES = [
  { img: 'hero-1', title: <>把資安能力<br />留在校園裡</>, text: '為學校資訊人員規劃的資安課程：管理制度、攻防實作到國際證照，線上與實體一站完成。', cta: ['/courses', '瀏覽課程'] as const },
  { img: 'hero-2', title: <>{new Date().getFullYear() - 1911} 年度課程<br />開放報名中</>, text: '職能、專業、證照、通識四大類課程，依職務選擇起點；額滿課程可登記備取。', cta: ['/courses?state=open', '查看開放課程'] as const },
  { img: 'hero-3', title: <>學習歷程<br />與研習證明數位化</>, text: '完成章節、測驗與問卷就能下載研習證明，時數自動累積到個人學習歷程。', cta: ['/login', '示範帳號登入'] as const },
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
        <motion.div key={i} className="slide" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
          <picture className="bg"><source srcSet={`/img/${s.img}.webp`} type="image/webp" /><img src={`/img/${s.img}.jpg`} alt="" width={1920} height={720} fetchPriority={i === 0 ? 'high' : 'auto'} /></picture>
          <div className="container-xl copy-wrap">
            <div className="copy">
              <motion.h2 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>{s.title}</motion.h2>
              <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.25 }}>{s.text}</motion.p>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}><Link to={s.cta[0]} className="btn btn-primary">{s.cta[1]}<I n="arrow-right" /></Link></motion.div>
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
                      <td>{ymd(x.publishedAt)}</td>
                      <td>{x.category}</td>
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
                    <td>{ymd(c.startDate)}</td>
                    <td>資安{c.category}課程</td>
                    <td className="t">{c.title}</td>
                    <td>{ymd(c.deadline)}</td>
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
