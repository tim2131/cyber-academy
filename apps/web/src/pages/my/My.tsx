// 學員專區
import { useEffect, useMemo, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { CATEGORIES, MODES, ENROLL_STATUS, ORG_TYPES, PASS_SCORE, SURVEY, profileSchema, changePasswordSchema, type EnrollStatus, type Category, type Mode } from '@cta/shared'
import { api, ApiError, type Paged } from '../../lib/api'
import { useFetch, useQueryState, useTitle } from '../../lib/hooks'
import { useSession, type Me } from '../../lib/session'
import { range, ymd, today, md, initial } from '../../lib/format'
import { I, Pager, SearchBox, FSelect, SegTabs, Found, Skel, Empty, ErrorBox, Reveal, Ring, Fill, StatusBadge, Confirm, Field, PwInput, PwMeter, CountUp, useToast } from '../../components/ui'
import { Cover, MODE_ICON } from '../../components/course'
import { SecTitle } from '../../components/layout'

/* ---------------------------------------------------------------- 型別 */
interface Learn {
  id: number; courseId: number; title: string; code: string; mode: Mode; category: Category; hours: number; cover: number
  startDate: string; endDate: string; location: string; chapters: number; done: number; progress: number; days: string[]; attendance: string[]
  quizScore: number | null; quizTries: number; survey: boolean; completedAt: string | null
  req: { lessons: boolean; attend: boolean; quiz: boolean; survey: boolean; needLessons: boolean; needAttend: boolean }
}
interface Enr { id: number; status: EnrollStatus; note: string | null; createdAt: string; decidedAt: string | null; completed: boolean; canCancel: boolean; canReapply: boolean; course: { id: number; title: string; code: string; mode: Mode; category: Category; hours: number; startDate: string; endDate: string; teachers: string } }
interface EnrRes extends Paged<Enr> { counts: Record<string, number> }
interface History { summary: { courses: number; hours: number; inProgress: number; goal: number; yearHours: number }; byCategory: Record<string, number>; months: number[]; items: Learn[] }

const Title = ({ eyebrow, title, children }: { eyebrow: string; title: string; desc?: string; children?: React.ReactNode }) => {
  const nav = useNavigate()
  return (
    <>
      <div className="my-title"><SecTitle zh={title} en={eyebrow} /></div>
      <div className="page-sub">
        <div>
          <button type="button" className="back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/my'))}><I n="arrow-left" />返回</button>
          <div className="crumbs-l"><Link to="/">首頁</Link><I n="chevron-right" className="small mx-1" /><Link to="/my">學員專區</Link><I n="chevron-right" className="small mx-1" /><span className="cur">{title}</span></div>
        </div>
        {children && <div className="tools">{children}</div>}
      </div>
    </>
  )
}
const Reqs = ({ l }: { l: Learn }) => (
  <div className="steps-req">
    {l.req.needLessons && <span className={`req${l.req.lessons ? ' ok' : ''}`}><I n={l.req.lessons ? 'circle-check' : 'circle'} s={l.req.lessons ? 'solid' : 'regular'} />章節 {l.done}/{l.chapters}</span>}
    {l.req.needAttend && <span className={`req${l.req.attend ? ' ok' : ''}`}><I n={l.req.attend ? 'circle-check' : 'circle'} s={l.req.attend ? 'solid' : 'regular'} />出席 {l.attendance.length}/{l.days.length}</span>}
    <span className={`req${l.req.quiz ? ' ok' : ''}`}><I n={l.req.quiz ? 'circle-check' : 'circle'} s={l.req.quiz ? 'solid' : 'regular'} />測驗{l.quizScore != null ? ` ${l.quizScore} 分` : ''}</span>
    <span className={`req${l.req.survey ? ' ok' : ''}`}><I n={l.req.survey ? 'circle-check' : 'circle'} s={l.req.survey ? 'solid' : 'regular'} />問卷</span>
  </div>
)
const pct = (l: Learn) => { const parts = [l.req.needLessons ? l.done / Math.max(1, l.chapters) : null, l.req.needAttend ? l.attendance.length / Math.max(1, l.days.length) : null, l.req.quiz ? 1 : 0, l.req.survey ? 1 : 0].filter((x): x is number => x !== null); return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) }

/* ---------------------------------------------------------------- 專區首頁 */
function Dashboard() {
  useTitle('學員專區')
  const { me } = useSession()
  const h = useFetch(() => api.get<History>('/me/history'), [])
  const on = useFetch(() => api.get<{ items: Learn[] }>('/me/learning', { kind: 'online' }), [])
  const off = useFetch(() => api.get<{ items: Learn[] }>('/me/learning', { kind: 'onsite' }), [])
  const en = useFetch(() => api.get<EnrRes>('/me/enrollments'), [])
  const doing = useMemo(() => { const m = new Map<number, Learn>(); [...(on.data?.items ?? []), ...(off.data?.items ?? [])].forEach((x) => !x.completedAt && m.set(x.id, x)); return [...m.values()] }, [on.data, off.data])
  const next = useMemo(() => (off.data?.items ?? []).flatMap((l) => l.days.filter((d) => d >= today()).map((d) => ({ d, l }))).sort((a, b) => a.d.localeCompare(b.d))[0], [off.data])
  const hour = new Date().getHours()
  const s = h.data?.summary
  return (
    <>
      <Reveal className="panel mb-4 position-relative overflow-hidden" y={10}>
        <div className="position-absolute end-0 top-0 h-100 d-none d-md-block" style={{ width: '45%', background: 'radial-gradient(circle at 80% 30%, rgba(69,191,189,.18), transparent 60%)' }} />
        <div className="d-flex flex-wrap align-items-center gap-4 position-relative">
          <span className="avatar xl">{initial(me?.name ?? '')}</span>
          <div className="flex-grow-1 min-w-0">
            <div className="text-secondary small">{hour < 12 ? '早安' : hour < 18 ? '午安' : '晚安'}，今天也一起進步</div>
            <h1 className="h3 mb-1">{me?.name}</h1>
            <div className="small text-secondary">{me?.org}・{me?.jobTitle}</div>
          </div>
          <div className="d-flex align-items-center gap-3">
            {s ? <Ring value={(s.yearHours / s.goal) * 100} size={96} stroke={9} label={<>{s.yearHours}<small className="text-secondary" style={{ fontSize: '.7rem' }}>/{s.goal}</small></>} sub="年度時數" /> : <Skel w={96} h={96} r={48} />}
          </div>
        </div>
      </Reveal>
      <div className="row g-3 mb-4">
        {[['book-open-reader', '進行中課程', s?.inProgress, '門', '/my/online'], ['award', '已完成課程', s?.courses, '門', '/my/history'], ['clock', '累計研習時數', s?.hours, '小時', '/my/history'], ['hourglass-half', '待審核報名', en.data?.counts.pending, '筆', '/my/enrollments?status=pending']].map(([ic, k, v, u, to], i) => (
          <div key={k as string} className="col-6 col-xl-3"><Reveal delay={i * 0.06} className="h-100"><Link to={to as string} className={`kpi${i === 0 ? ' dark' : ''}`}><div className="k"><span className="ic"><I n={ic as string} /></span>{k}</div><div className="v">{v === undefined ? '–' : <CountUp to={v as number} />}<small>{u}</small></div></Link></Reveal></div>
        ))}
      </div>
      <div className="row g-4">
        <div className="col-xl-8">
          <div className="panel h-100">
            <div className="panel-hd"><h2><I n="person-running" />繼續學習</h2><Link to="/my/online" className="small">全部 <I n="arrow-right" /></Link></div>
            {!on.data || !off.data ? <Skel h={180} /> : doing.length === 0 ? <Empty icon="book-open" title="目前沒有進行中的課程" text="去課程專區找一門有興趣的課吧！"><Link to="/courses" className="btn btn-primary">瀏覽課程</Link></Empty>
              : doing.slice(0, 4).map((l, i) => (
                <Reveal key={l.id} delay={i * 0.05} y={10}>
                  <Link to={l.mode === 'onsite' ? '/my/onsite' : `/my/online/${l.id}`} className="d-flex align-items-center gap-3 p-3 rounded-4 border mb-2 text-decoration-none text-ink card-lift">
                    <div className="rounded-3 overflow-hidden flex-none d-none d-sm-block" style={{ width: 92, height: 60 }}><Cover cat={l.category} seed={l.cover} /></div>
                    <div className="flex-grow-1 min-w-0"><b className="d-block text-truncate">{l.title}</b><div className="small text-secondary mb-2"><I n={MODE_ICON[l.mode]} className="me-1" />{MODES[l.mode]}・{range(l.startDate, l.endDate)}</div><Fill v={pct(l) / 100} /></div>
                    <span className="num fw-bold text-teal flex-none">{pct(l)}%</span>
                  </Link>
                </Reveal>
              ))}
          </div>
        </div>
        <div className="col-xl-4 d-flex flex-column gap-4">
          <div className="panel" style={{ background: 'linear-gradient(150deg,#0B2233,#0F3A4E)', color: '#fff', border: 0 }}>
            <div className="small" style={{ color: 'rgba(255,255,255,.6)' }}><I n="calendar-day" className="me-1" />下一堂實體課</div>
            {off.data ? next ? <>
              <div className="d-flex align-items-baseline gap-2 mt-2"><span className="num fw-bold" style={{ fontSize: '2.4rem', color: '#45BFBD' }}>{md(next.d)}</span>{next.d === today() && <span className="badge bg-warning text-dark">今天</span>}</div>
              <b className="d-block">{next.l.title}</b><small style={{ color: 'rgba(255,255,255,.65)' }}><I n="location-dot" className="me-1" />{next.l.location}</small>
              <Link to="/my/onsite" className="btn btn-glow w-100 mt-3"><I n="qrcode" />{next.d === today() ? '前往簽到' : '查看上課日'}</Link>
            </> : <p className="mt-2 mb-0" style={{ color: 'rgba(255,255,255,.7)' }}>近期沒有實體課程</p> : <Skel h={100} className="opacity-25 mt-2" />}
          </div>
          <div className="panel flex-grow-1">
            <div className="panel-hd"><h2><I n="clipboard-list" />報名動態</h2><Link to="/my/enrollments" className="small">全部 <I n="arrow-right" /></Link></div>
            {en.data ? en.data.data.slice(0, 4).map((e) => <div key={e.id} className="d-flex align-items-center gap-2 py-2 border-bottom"><span className="small text-truncate flex-grow-1">{e.course.title}</span><StatusBadge s={e.status} /></div>) : <Skel h={120} />}
          </div>
        </div>
      </div>
    </>
  )
}

/* ---------------------------------------------------------------- 報名課程瀏覽及取消 */
function Enrollments() {
  useTitle('報名課程瀏覽及取消')
  const toast = useToast()
  const nav = useNavigate()
  const { q, page, set, clear, active, key } = useQueryState(['status', 'q', 'mode'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<EnrRes>('/me/enrollments', { ...q, page }), [key])
  const [cancel, setCancel] = useState<Enr | null>(null)
  const [busy, setBusy] = useState(false)
  const doCancel = async () => {
    if (!cancel) return
    setBusy(true)
    try { const r = await api.post<{ message: string }>(`/me/enrollments/${cancel.id}/cancel`); toast(r.message); setCancel(null); void reload() }
    catch (e) { toast(e instanceof ApiError ? e.message : '取消失敗', true) } finally { setBusy(false) }
  }
  const tabs = [{ v: '', t: '全部', n: data?.counts[''] }, ...(['pending', 'accepted', 'waitlist', 'rejected', 'cancelled'] as EnrollStatus[]).map((s) => ({ v: s, t: ENROLL_STATUS[s].label, n: data?.counts[s] ?? 0 }))]
  return (
    <>
      <Title eyebrow="My Enrollments" title="報名課程瀏覽及取消" desc="課程開始前可以自行取消；取消後名額會自動遞補給備取學員。"><Link to="/courses" className="btn btn-sm btn-primary"><I n="plus" />報名新課程</Link></Title>
      <div className="mb-3"><SegTabs layout="enr" value={q.status} onChange={(v) => set({ status: v })} items={tabs} /></div>
      <div className="filter-bar mb-3"><SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="課程名稱或代碼" /><FSelect label="上課方式" value={q.mode} onChange={(v) => set({ mode: v })} options={Object.entries(MODES) as [string, string][]} /></div>
      <div className="mb-3"><Found total={data?.total ?? 0} active={active} onClear={clear} /></div>
      {error ? <ErrorBox msg={error} onRetry={reload} /> : (
        <div className="table-card">
          {loading && !data ? <div className="p-4"><Skel h={240} /></div> : data && data.data.length === 0 ? <Empty icon="clipboard-list" title="沒有符合條件的報名紀錄" text={active ? '試試清除篩選條件' : '你還沒有報名任何課程'}>{active ? <button className="btn btn-soft" onClick={clear}>清除條件</button> : <Link to="/courses" className="btn btn-primary">瀏覽課程</Link>}</Empty> : (
            <div className="scroll"><table className="dtable stack" style={{ opacity: loading ? 0.5 : 1 }}>
              <thead><tr><th>開課日期</th><th>課程名稱</th><th>課程時數</th><th>授課教師</th><th>授課方式</th><th>課程狀態</th><th>學員操作</th></tr></thead>
              <tbody>{data?.data.map((e) => (
                <tr key={e.id}>
                  <td data-label="開課日期" className="small">{range(e.course.startDate, e.course.endDate)}</td>
                  <td className="main"><Link to={`/courses/${e.course.id}`} className="t1 text-decoration-none">{e.course.title}</Link><span className="t2">{e.course.code}・報名於 {ymd(e.createdAt)}{e.note ? `・${e.note}` : ''}</span></td>
                  <td data-label="課程時數">{e.course.hours} 小時</td>
                  <td data-label="授課教師">{e.course.teachers || '—'}</td>
                  <td data-label="授課方式">{MODES[e.course.mode]}</td>
                  <td className="st">{e.completed ? <span className="badge badge-soft-green"><I n="award" className="me-1" />已結業</span> : <StatusBadge s={e.status} />}</td>
                  <td className="act r">
                    {e.status === 'accepted' && !e.completed && <button className="btn btn-sm btn-cyan" onClick={() => nav(e.course.mode === 'onsite' ? '/my/onsite' : `/my/online/${e.id}`)}><I n="circle-play" />上課</button>}
                    {e.completed && <Link to={`/my/certificate/${e.id}`} className="btn btn-sm btn-slate"><I n="award" />研習證明</Link>}
                    {e.canReapply && <Link to={`/courses/${e.course.id}`} className="btn btn-sm btn-primary"><I n="paper-plane" />再次報名</Link>}
                    {e.canCancel && <button className="btn btn-sm btn-primary" onClick={() => setCancel(e)}><I n="xmark" />取消報名</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} />}
      <Confirm open={!!cancel} onClose={() => setCancel(null)} onOk={doCancel} busy={busy} title="確定要取消報名嗎？" ok="確定取消"
        text={cancel && <>將取消「<b className="text-ink">{cancel.course.title}</b>」（{range(cancel.course.startDate, cancel.course.endDate)}）的報名。{cancel.status === 'accepted' && '你目前是正取，取消後名額會讓給備取學員，無法恢復。'}</>} />
    </>
  )
}

/* ---------------------------------------------------------------- 線上課程：清單 */
function OnlineList() {
  useTitle('線上課程上課')
  const { data, error, reload } = useFetch(() => api.get<{ items: Learn[] }>('/me/learning', { kind: 'online' }), [])
  const [tab, setTab] = useState('doing')
  const list = (data?.items ?? []).filter((l) => (tab === 'done' ? !!l.completedAt : !l.completedAt))
  return (
    <>
      <Title eyebrow="Online Courses" title="線上課程上課" desc="看完全部章節後即可進行測驗；測驗 80 分以上並填寫問卷就完成課程。" />
      <div className="mb-3"><SegTabs layout="online" value={tab} onChange={setTab} items={[{ v: 'doing', t: '進行中', n: data?.items.filter((l) => !l.completedAt).length }, { v: 'done', t: '已完成', n: data?.items.filter((l) => l.completedAt).length }]} /></div>
      {error ? <ErrorBox msg={error} onRetry={reload} /> : !data ? <Skel h={240} r={18} /> : list.length === 0 ? <div className="panel"><Empty icon="circle-play" title={tab === 'done' ? '還沒有完成的線上課程' : '沒有進行中的線上課程'} text="報名線上或混成課程，錄取後就會出現在這裡。"><Link to="/courses?mode=online" className="btn btn-primary">找線上課程</Link></Empty></div> : (
        <div className="row g-4">{list.map((l, i) => (
          <div key={l.id} className="col-md-6"><Reveal delay={(i % 2) * 0.06} className="h-100">
            <Link to={`/my/online/${l.id}`} className="course-card">
              <div className="cover" style={{ height: 120 }}><Cover cat={l.category} seed={l.cover} code={l.code} /><span className="tag badge bg-light text-ink">{MODES[l.mode]}</span>{l.completedAt && <span className="st badge bg-success"><I n="award" className="me-1" />已完成</span>}</div>
              <div className="body">
                <h3>{l.title}</h3>
                <div className="d-flex align-items-center gap-3"><Ring value={pct(l)} size={60} stroke={6} /><div className="flex-grow-1 min-w-0"><Reqs l={l} /></div></div>
                <div className="foot"><span className="text-secondary"><I n="calendar" className="me-1" />{range(l.startDate, l.endDate)}</span><span className="text-teal fw-semibold">{l.completedAt ? '複習課程' : l.done ? '繼續上課' : '開始上課'} <I n="arrow-right" /></span></div>
              </div>
            </Link>
          </Reveal></div>
        ))}</div>
      )}
    </>
  )
}

/* ---------------------------------------------------------------- 線上課程：上課、測驗、問卷 */
interface LearnDetail { item: Learn; chapters: { title: string; mins: number }[]; lessonsDone: number[]; teachers: { name: string; title: string }[]; survey: { ratings: Record<string, number>; comment: string } | null }
interface QuizRes { title: string; questions: { q: string; options: string[] }[]; tries: number; best: number | null; locked: boolean; pass: number }
interface QuizResult { score: number; best: number; correct: number; total: number; pass: boolean; tries: number; completed: boolean; review: { answer: number; chosen: number }[] }
function OnlineDetail() {
  const { id } = useParams()
  const toast = useToast()
  const { data, error, reload, setData } = useFetch(() => api.get<LearnDetail>(`/me/learning/${id}`), [id])
  const [tab, setTab] = useState('lessons')
  const [cur, setCur] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [prog, setProg] = useState(0)
  useTitle(data?.item.title ?? '線上課程')
  useEffect(() => { if (data) { setCur(Math.min(data.chapters.length - 1, data.lessonsDone.length ? Math.max(...data.lessonsDone) + 1 : 0)); if (data.item.mode === 'onsite') setTab('quiz') } }, [data?.item.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setProg((p) => { if (p >= 100) { clearInterval(t); return 100 } return p + 4 }), 120)
    return () => clearInterval(t)
  }, [playing])
  useEffect(() => {
    if (prog < 100 || !data) return
    setPlaying(false)
    if (data.lessonsDone.includes(cur)) return
    api.post<{ done: number[]; completed: boolean }>(`/me/learning/${id}/lesson`, { index: cur }).then((r) => {
      setData({ ...data, lessonsDone: r.done, item: { ...data.item, done: r.done.length, req: { ...data.item.req, lessons: r.done.length >= data.chapters.length } } })
      toast(`已完成第 ${cur + 1} 章`)
      if (r.done.length >= data.chapters.length) toast('全部章節完成！可以進行測驗了')
    }).catch((e) => toast(e.message, true))
  }, [prog]) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (i: number) => { setCur(i); setProg(0); setPlaying(false); setTab('lessons'); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  if (error) return <ErrorBox msg={error} onRetry={reload} />
  if (!data) return <Skel h={480} r={20} />
  const l = data.item
  const ch = data.chapters[cur]
  return (
    <>
      <div className="d-flex align-items-center gap-2 small mb-2"><Link to={l.mode === 'onsite' ? '/my/onsite' : '/my/online'}><I n="arrow-left" className="me-1" />{l.mode === 'onsite' ? '實體課程' : '線上課程'}</Link><span className="text-secondary">/ {l.code}</span></div>
      <div className="page-title"><div><h1>{l.title}</h1><p>{data.teachers.map((t) => `${t.name}（${t.title}）`).join('、')}</p></div><Reqs l={l} /></div>
      {l.completedAt && <div className="alert alert-success d-flex flex-wrap align-items-center gap-2"><I n="award" /><span className="flex-grow-1">恭喜完成課程！研習證明已核發。</span><Link to={`/my/certificate/${l.id}`} className="btn btn-sm btn-success">查看證書</Link></div>}
      <div className="mb-3"><SegTabs layout="learn" value={tab} onChange={setTab} items={[...(l.mode === 'onsite' ? [] : [{ v: 'lessons', t: '課程章節', icon: 'circle-play', n: data.chapters.length }]), { v: 'quiz', t: '課後測驗', icon: 'pen-to-square' }, { v: 'survey', t: '課程問卷', icon: 'star' }]} /></div>
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {tab === 'lessons' && (
            <div className="row g-4">
              <div className="col-xl-8">
                <div className="player">
                  <div className="scrn"><Cover cat={l.category} seed={cur} big /></div>
                  <div className="position-absolute top-0 start-0 p-3 p-md-4" style={{ zIndex: 2 }}><span className="badge bg-dark bg-opacity-50 mono">CH {String(cur + 1).padStart(2, '0')}</span><div className="fw-bold mt-2" style={{ fontSize: 'clamp(1rem,.8rem + 1vw,1.5rem)', textShadow: '0 2px 12px rgba(0,0,0,.5)' }}>{ch?.title}</div></div>
                  <motion.button className="play" whileTap={{ scale: 0.9 }} onClick={() => { if (prog >= 100) setProg(0); setPlaying(!playing) }} aria-label={playing ? '暫停' : '播放'}><I n={playing ? 'pause' : prog >= 100 ? 'rotate-right' : 'play'} /></motion.button>
                  <div className="ctrl"><span className="mono small">{Math.round((prog / 100) * (ch?.mins ?? 0))}:00</span><div className="prog"><motion.i animate={{ width: `${prog}%` }} transition={{ ease: 'linear', duration: 0.12 }} /></div><span className="mono small">{ch?.mins}:00</span></div>
                </div>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
                  <small className="text-secondary"><I n="circle-info" className="me-1" />示範播放器：按播放後約 3 秒即視為看完本章</small>
                  <div className="d-flex gap-2"><button className="btn btn-light btn-sm" disabled={cur === 0} onClick={() => pick(cur - 1)}><I n="backward-step" />上一章</button><button className="btn btn-light btn-sm" disabled={cur >= data.chapters.length - 1} onClick={() => pick(cur + 1)}>下一章<I n="forward-step" /></button></div>
                </div>
              </div>
              <div className="col-xl-4">
                <div className="panel p-3">
                  <div className="d-flex align-items-center justify-content-between px-2 mb-2"><b>章節進度</b><span className="num small text-teal fw-bold">{data.lessonsDone.length}/{data.chapters.length}</span></div>
                  {data.chapters.map((c, i) => {
                    const done = data.lessonsDone.includes(i)
                    return <button key={i} className={`chapter w-100 text-start${done ? ' done' : ''}${i === cur ? ' now' : ''}`} onClick={() => pick(i)}><span className="no">{done ? <I n="check" /> : i + 1}</span><span className="flex-grow-1 min-w-0"><b className="d-block small">{c.title}</b><small className="text-secondary">{c.mins} 分鐘</small></span>{i === cur && <I n="volume-high" className="text-teal" />}</button>
                  })}
                  {l.req.lessons && <button className="btn btn-primary w-100 mt-3" onClick={() => setTab('quiz')}><I n="pen-to-square" />前往測驗</button>}
                </div>
              </div>
            </div>
          )}
          {tab === 'quiz' && <Quiz id={id!} onDone={(r) => { void reload(); if (r.completed) toast('課程完成！') }} />}
          {tab === 'survey' && <Survey id={id!} existing={data.survey} onDone={() => void reload()} />}
        </motion.div>
      </AnimatePresence>
    </>
  )
}

function Quiz({ id, onDone }: { id: string; onDone: (r: QuizResult) => void }) {
  const { data, error, reload } = useFetch(() => api.get<QuizRes>(`/me/learning/${id}/quiz`), [id])
  const [ans, setAns] = useState<number[]>([])
  const [res, setRes] = useState<QuizResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { if (data) setAns(data.questions.map(() => -1)) }, [data])
  if (error) return <ErrorBox msg={error} onRetry={reload} />
  if (!data) return <Skel h={300} r={18} />
  if (data.locked) return <div className="panel"><Empty icon="lock" title="看完所有章節後才能測驗" text={`及格分數 ${data.pass} 分，共 3 次作答機會，取最高分。`} /></div>
  const passed = data.best != null && data.best >= data.pass
  const left = 3 - data.tries
  const submit = async () => {
    if (ans.some((a) => a < 0)) { setErr(`還有 ${ans.filter((a) => a < 0).length} 題沒有作答`); return }
    setBusy(true); setErr('')
    try { const r = await api.post<QuizResult>(`/me/learning/${id}/quiz`, { answers: ans }); setRes(r); onDone(r); window.scrollTo({ top: 0, behavior: 'smooth' }) }
    catch (e) { setErr(e instanceof ApiError ? e.message : '送出失敗') } finally { setBusy(false) }
  }
  const retry = () => { setRes(null); setAns(data.questions.map(() => -1)); void reload() }
  return (
    <>
      <div className="panel mb-3 d-flex flex-wrap align-items-center gap-4">
        <Ring value={res ? res.score : data.best ?? 0} size={92} stroke={8} color={(res ? res.pass : passed) ? undefined : '#D9472F'} label={res ? res.score : data.best ?? '—'} sub={res ? '本次分數' : '最高分'} />
        <div className="flex-grow-1">
          <h2 className="h5 mb-1">{res ? (res.pass ? '恭喜通過測驗！' : '還差一點點') : passed ? '你已通過測驗' : '課後測驗'}</h2>
          <div className="text-secondary small">{res ? `答對 ${res.correct}/${res.total} 題・已作答 ${res.tries}/3 次` : `共 ${data.questions.length} 題・及格 ${data.pass} 分・已作答 ${data.tries}/3 次，取最高分`}</div>
        </div>
        {res && !res.pass && res.tries < 3 && <button className="btn btn-primary" onClick={retry}><I n="rotate-right" />再試一次（剩 {3 - res.tries} 次）</button>}
        {res?.pass && <span className="badge badge-soft-green fs-6"><I n="circle-check" className="me-1" />下一步：填寫問卷</span>}
      </div>
      {!res && (passed || left <= 0) ? <div className="panel"><Empty icon={passed ? 'circle-check' : 'ban'} title={passed ? `已通過，最高分 ${data.best} 分` : '作答次數已用完'} text={passed ? '不需要再作答，接著填寫課程問卷就完成了。' : '請聯絡平台協助處理。'} /></div> : (
        <>
          {data.questions.map((q, i) => {
            const rv = res?.review[i]
            return (
              <Reveal key={i} delay={Math.min(i, 5) * 0.04} y={10} className="quiz-q">
                <div className="d-flex gap-2"><span className="num fw-bold text-teal">Q{i + 1}</span><b>{q.q}</b>{rv && <I n={rv.answer === rv.chosen ? 'circle-check' : 'circle-xmark'} className={`ms-auto ${rv.answer === rv.chosen ? 'text-success' : 'text-danger'}`} />}</div>
                <div className="opts">{q.options.map((o, k) => {
                  const cls = rv ? (k === rv.answer ? ' right' : k === rv.chosen ? ' wrong' : '') : ans[i] === k ? ' on' : ''
                  return <button key={k} type="button" className={`quiz-opt${cls}`} disabled={!!res} onClick={() => { const a = [...ans]; a[i] = k; setAns(a); setErr('') }}><span className="lt">{'ABCD'[k]}</span>{o}</button>
                })}</div>
              </Reveal>
            )
          })}
          {!res && <div className="sel-bar justify-content-between"><span><I n="list-check" className="me-2" />已作答 <b className="num">{ans.filter((a) => a >= 0).length}</b> / {data.questions.length} 題{err && <span className="ms-3 text-warning">{err}</span>}</span><button className="btn btn-glow" onClick={submit} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}送出答案</button></div>}
        </>
      )}
    </>
  )
}

function Survey({ id, existing, onDone }: { id: string; existing: LearnDetail['survey']; onDone: () => void }) {
  const toast = useToast()
  const [r, setR] = useState<Record<string, number>>(existing?.ratings ?? {})
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(!!existing)
  const submit = async () => {
    if (SURVEY.some((s) => !r[s.k])) { setErr('每一題都要評分'); return }
    setBusy(true); setErr('')
    try { const res = await api.post<{ message: string }>(`/me/learning/${id}/survey`, { ratings: r, comment }); toast(res.message); setDone(true); onDone() }
    catch (e) { setErr(e instanceof ApiError ? e.message : '送出失敗') } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      {done && <div className="alert alert-success d-flex align-items-center gap-2"><I n="heart" />感謝你填寫問卷！你的回饋會幫助我們改善課程。</div>}
      <div className="panel-hd"><h2><I n="star" />課程滿意度問卷</h2><small className="text-secondary">1 分非常不同意，5 分非常同意</small></div>
      {SURVEY.map((s, i) => (
        <div key={s.k} className="d-flex flex-wrap align-items-center justify-content-between gap-2 py-3 border-bottom">
          <span><span className="num text-teal fw-bold me-2">{i + 1}</span>{s.q}</span>
          <div className="star-row" role="radiogroup" aria-label={s.q}>{[1, 2, 3, 4, 5].map((v) => <motion.button key={v} whileTap={{ scale: 0.85 }} type="button" disabled={done} className={(r[s.k] ?? 0) >= v ? 'on' : ''} onClick={() => { setR({ ...r, [s.k]: v }); setErr('') }} aria-label={`${v} 分`}><I n="star" /></motion.button>)}</div>
        </div>
      ))}
      <Field label="其他建議（選填）" className="mt-3 mb-3" hint={`${comment.length}/300`}><textarea className="form-control" rows={3} maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} disabled={done} /></Field>
      {err && <div className="alert alert-danger py-2 small">{err}</div>}
      {!done && <div className="text-end"><button className="btn btn-primary btn-lg" onClick={submit} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}送出問卷</button></div>}
    </div>
  )
}

/* ---------------------------------------------------------------- 實體課程上課（簽到） */
function Onsite() {
  useTitle('實體課程上課')
  const toast = useToast()
  const { data, error, reload, setData } = useFetch(() => api.get<{ items: Learn[] }>('/me/learning', { kind: 'onsite' }), [])
  const [busy, setBusy] = useState('')
  const checkin = async (l: Learn, d: string) => {
    setBusy(`${l.id}${d}`)
    try {
      const r = await api.post<{ attendance: string[]; message: string; completed: boolean }>(`/me/learning/${l.id}/checkin`, { date: d })
      setData({ items: data!.items.map((x) => x.id === l.id ? { ...x, attendance: r.attendance, req: { ...x.req, attend: r.attendance.length >= x.days.length } } : x) })
      toast(r.message)
    } catch (e) { toast(e instanceof ApiError ? e.message : '簽到失敗', true) } finally { setBusy('') }
  }
  const t = today()
  return (
    <>
      <Title eyebrow="On-site Courses" title="實體課程上課" desc="上課當天點選日期完成簽到；全勤並完成測驗與問卷即可取得研習證明。" />
      {error ? <ErrorBox msg={error} onRetry={reload} /> : !data ? <Skel h={240} r={18} /> : data.items.length === 0 ? <div className="panel"><Empty icon="building-columns" title="沒有實體課程" text="報名實體或混成課程並錄取後會出現在這裡。"><Link to="/courses?mode=onsite" className="btn btn-primary">找實體課程</Link></Empty></div> : data.items.map((l, i) => (
        <Reveal key={l.id} delay={i * 0.05} className="panel">
          <div className="d-flex flex-wrap align-items-start gap-3 mb-3">
            <div className="rounded-3 overflow-hidden flex-none d-none d-sm-block" style={{ width: 120, height: 76 }}><Cover cat={l.category} seed={l.cover} /></div>
            <div className="flex-grow-1 min-w-0"><div className="d-flex flex-wrap gap-2 mb-1"><span className="badge badge-soft-teal">{MODES[l.mode]}</span>{l.completedAt && <span className="badge badge-soft-green"><I n="award" className="me-1" />已完成</span>}</div><h2 className="h5 mb-1">{l.title}</h2><div className="small text-secondary"><I n="location-dot" className="me-1" />{l.location}</div></div>
            <Ring value={l.days.length ? (l.attendance.length / l.days.length) * 100 : 0} size={64} stroke={6} label={`${l.attendance.length}/${l.days.length}`} sub="出席" />
          </div>
          <div className="d-flex flex-wrap gap-2 mb-3">
            {l.days.map((d) => {
              const ok = l.attendance.includes(d), now = d === t, past = d < t
              return (
                <motion.button key={d} whileTap={{ scale: 0.95 }} disabled={ok || !now || busy === `${l.id}${d}`} onClick={() => checkin(l, d)} className={`btn ${ok ? 'btn-success' : now ? 'btn-glow' : 'btn-light'} d-flex flex-column align-items-center`} style={{ minWidth: 84, padding: '.55rem .8rem' }}>
                  <span className="num fw-bold">{md(d)}</span>
                  <small style={{ fontSize: '.7rem', opacity: 0.85 }}>{ok ? <><I n="check" /> 已簽到</> : now ? '點我簽到' : past ? '缺席' : '未開始'}</small>
                </motion.button>
              )
            })}
          </div>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-3 border-top">
            <Reqs l={l} />
            {l.completedAt ? <Link to={`/my/certificate/${l.id}`} className="btn btn-sm btn-success"><I n="award" />查看證書</Link> : <Link to={`/my/online/${l.id}`} className="btn btn-sm btn-soft"><I n="pen-to-square" />測驗與問卷</Link>}
          </div>
        </Reveal>
      ))}
    </>
  )
}

/* ---------------------------------------------------------------- 學習歷程 */
function HistoryPage() {
  useTitle('學習歷程')
  const { data, error, reload } = useFetch(() => api.get<History>('/me/history'), [])
  const [cat, setCat] = useState('')
  if (error) return <ErrorBox msg={error} onRetry={reload} />
  const max = Math.max(1, ...(data?.months ?? [1]))
  const now = new Date().getMonth()
  const total = Object.values(data?.byCategory ?? {}).reduce((a, b) => a + b, 0)
  const COLORS: Record<string, string> = { 職能訓練: '#0F7F7D', 專業訓練: '#13324A', 證照訓練: '#3D9A2E', 通識訓練: '#E0A800' }
  const items = (data?.items ?? []).filter((x) => x.completedAt && (!cat || x.category === cat))
  let acc = 0
  return (
    <>
      <Title eyebrow="Learning History" title="學習歷程" desc="完成的課程、研習時數與證書都保存在這裡。"><button className="btn btn-light" onClick={() => window.print()}><I n="print" />列印歷程</button></Title>
      <div className="row g-3 mb-4">
        <div className="col-md-4"><div className="kpi dark h-100"><div className="k"><span className="ic"><I n="bullseye" /></span>年度時數目標</div>{data ? <div className="d-flex align-items-center gap-3 mt-2"><Ring value={(data.summary.yearHours / data.summary.goal) * 100} size={84} stroke={8} label={<span className="text-white">{Math.round((data.summary.yearHours / data.summary.goal) * 100)}%</span>} /><div><div className="v mt-0 text-white">{data.summary.yearHours}<small>/ {data.summary.goal} 小時</small></div><div className="d">還差 {Math.max(0, data.summary.goal - data.summary.yearHours)} 小時達標</div></div></div> : <Skel h={84} className="opacity-25 mt-2" />}</div></div>
        <div className="col-6 col-md-4"><div className="kpi h-100"><div className="k"><span className="ic"><I n="award" /></span>完成課程</div><div className="v">{data ? <CountUp to={data.summary.courses} /> : '–'}<small>門</small></div><div className="d">進行中 {data?.summary.inProgress ?? '–'} 門</div></div></div>
        <div className="col-6 col-md-4"><div className="kpi h-100"><div className="k"><span className="ic"><I n="clock" /></span>累計時數</div><div className="v">{data ? <CountUp to={data.summary.hours} /> : '–'}<small>小時</small></div><div className="d">取得證書 {data?.summary.courses ?? '–'} 張</div></div></div>
      </div>
      <div className="row g-4 mb-4">
        <div className="col-lg-7"><div className="panel h-100">
          <div className="panel-hd"><h2><I n="chart-column" />每月研習時數</h2><small className="text-secondary">{new Date().getFullYear()} 年</small></div>
          {data ? <div className="bars">{data.months.map((v, i) => <div key={i} className={`b${v ? '' : ' zero'}`}>{v > 0 && <em>{v}</em>}<motion.i initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.04, duration: 0.6, ease: [0.22, 1, 0.36, 1] }} style={{ height: `${(v / max) * 100}%`, ...(i === now ? { background: 'linear-gradient(180deg,#9BE37F,#3D9A2E)' } : {}) }} /><span>{i + 1}月</span></div>)}</div> : <Skel h={160} />}
        </div></div>
        <div className="col-lg-5"><div className="panel h-100">
          <div className="panel-hd"><h2><I n="chart-pie" />分類時數</h2></div>
          {data ? total === 0 ? <Empty icon="chart-pie" title="還沒有完成的課程" /> : <div className="d-flex align-items-center gap-4">
            <svg viewBox="0 0 42 42" width="132" height="132" className="flex-none" style={{ transform: 'rotate(-90deg)' }}>
              <circle cx="21" cy="21" r="15.9" fill="none" stroke="#EEF3F5" strokeWidth="6" />
              {CATEGORIES.map((c) => { const v = data.byCategory[c] ?? 0; if (!v) return null; const p = (v / total) * 100; const el = <motion.circle key={c} cx="21" cy="21" r="15.9" fill="none" stroke={COLORS[c]} strokeWidth="6" strokeDasharray={`${p} ${100 - p}`} strokeDashoffset={-acc} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} />; acc += p; return el })}
            </svg>
            <div className="flex-grow-1">{CATEGORIES.map((c) => <div key={c} className="d-flex align-items-center justify-content-between py-1 small"><span><span className="legend-dot" style={{ background: COLORS[c] }} />{c}</span><b className="num">{data.byCategory[c] ?? 0} 小時</b></div>)}</div>
          </div> : <Skel h={132} />}
        </div></div>
      </div>
      <div className="panel">
        <div className="panel-hd"><h2><I n="list-check" />完成課程與證書</h2><FSelect label="分類" value={cat} onChange={setCat} options={[...CATEGORIES]} /></div>
        {!data ? <Skel h={200} /> : items.length === 0 ? <Empty icon="award" title="還沒有完成的課程" text="完成章節、測驗與問卷後，證書會出現在這裡。" /> : (
          <div className="table-card"><div className="scroll"><table className="dtable stack">
            <thead><tr><th>課程</th><th>分類</th><th className="r">時數</th><th className="r">測驗</th><th>完成日期</th><th className="r">證書</th></tr></thead>
            <tbody>{items.map((x) => <tr key={x.id}><td className="main"><span className="t1">{x.title}</span><span className="t2 mono">{x.code}・{MODES[x.mode]}</span></td><td data-label="分類"><span className="legend-dot" style={{ background: COLORS[x.category] }} />{x.category}</td><td data-label="時數" className="r num">{x.hours}</td><td data-label="測驗" className="r num">{x.quizScore ?? '—'}</td><td data-label="完成日期" className="mono small">{ymd(x.completedAt)}</td><td className="act r"><Link to={`/my/certificate/${x.id}`} className="btn btn-sm btn-soft"><I n="award" />研習證明</Link></td></tr>)}</tbody>
          </table></div></div>
        )}
      </div>
    </>
  )
}

/* ---------------------------------------------------------------- 研習證明 */
interface Cert { no: string; name: string; org: string; title: string; code: string; hours: number; category: string; startDate: string; endDate: string; completedAt: string; score: number | null }
function Certificate() {
  const { id } = useParams()
  const { data, error, reload } = useFetch(() => api.get<{ certificate: Cert }>(`/me/certificates/${id}`), [id])
  useTitle('研習證明')
  if (error) return <><div className="mb-3"><Link to="/my/history"><I n="arrow-left" className="me-1" />學習歷程</Link></div><ErrorBox msg={error} onRetry={reload} /></>
  const c = data?.certificate
  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 no-print"><Link to="/my/history"><I n="arrow-left" className="me-1" />學習歷程</Link><button className="btn btn-primary" onClick={() => window.print()} disabled={!c}><I n="download" />列印／另存 PDF</button></div>
      {!c ? <Skel h={520} /> : (
        <motion.div className="cert" initial={{ opacity: 0, y: 30, rotateX: 8 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} style={{ transformPerspective: 1200 }}>
          <div className="position-absolute" style={{ right: '-6%', bottom: '-14%', opacity: 0.06, width: '46%' }}><img src="/logo.svg" alt="" className="w-100" /></div>
          <div className="d-flex align-items-center justify-content-center gap-2 mb-2"><img src="/logo.svg" alt="" style={{ height: 'clamp(28px,5vw,52px)' }} /><div className="text-start"><b className="d-block" style={{ fontSize: 'clamp(.8rem,1.6vw,1.1rem)' }}>資安技能學院</b><span className="mono" style={{ fontSize: 'clamp(.45rem,.9vw,.65rem)', letterSpacing: '.2em', color: '#5B6B77' }}>CYBERSKILLS ACADEMY</span></div></div>
          <h2 className="font-display mb-0" style={{ fontSize: 'clamp(1.2rem,4vw,2.6rem)', letterSpacing: '.3em', color: '#0F7F7D' }}>研 習 證 明</h2>
          <div className="mono" style={{ fontSize: 'clamp(.45rem,1vw,.75rem)', letterSpacing: '.3em', color: '#5B6B77' }}>CERTIFICATE OF COMPLETION</div>
          <div className="my-auto" style={{ fontSize: 'clamp(.7rem,1.6vw,1.05rem)', lineHeight: 2 }}>
            <div><b style={{ fontSize: '1.6em', borderBottom: '2px solid #45BFBD', padding: '0 .6em' }}>{c.name}</b>　君（{c.org}）</div>
            <div>於 {ymd(c.startDate)} 至 {ymd(c.endDate)} 參加</div>
            <div>「<b>{c.title}</b>」課程，研習時數 <b>{c.hours}</b> 小時{c.score != null && <>，測驗成績 <b>{c.score}</b> 分</>}</div>
            <div>成績合格，特此證明。</div>
          </div>
          <div className="d-flex justify-content-between align-items-end" style={{ fontSize: 'clamp(.5rem,1vw,.78rem)', color: '#5B6B77' }}>
            <div className="text-start mono">證書編號 {c.no}<br />課程代碼 {c.code}・{c.category}</div>
            <div className="text-end"><div className="d-inline-grid" style={{ width: 'clamp(44px,8vw,84px)', height: 'clamp(44px,8vw,84px)', borderRadius: '50%', border: '2px solid #D9472F', color: '#D9472F', placeItems: 'center', transform: 'rotate(-12deg)', fontWeight: 800, fontSize: '1.1em' }}>學院<br />印信</div><div>核發日期 {ymd(c.completedAt)}</div></div>
          </div>
        </motion.div>
      )}
      <p className="small text-secondary text-center mt-3 no-print">示範證書：姓名與單位為虛構資料</p>
    </>
  )
}

/* ---------------------------------------------------------------- 個人資料、變更密碼 */
function Profile() {
  useTitle('個人資料修改')
  const { me, setMe } = useSession()
  const toast = useToast()
  const [f, setF] = useState({ name: me?.name ?? '', phone: me?.phone ?? '', org: me?.org ?? '', orgType: me?.orgType ?? '', jobTitle: me?.jobTitle ?? '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const dirty = me && (Object.keys(f) as (keyof typeof f)[]).some((k) => f[k] !== me[k])
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setErrs({ ...errs, [k]: '' }) }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = profileSchema.safeParse(f)
    if (!r.success) { const m: Record<string, string> = {}; for (const i of r.error.issues) m[String(i.path[0])] ??= i.message; setErrs(m); return }
    setBusy(true)
    try { const res = await api.put<{ me: Me }>('/me', r.data); setMe(res.me); toast('個人資料已更新') }
    catch (er) { if (er instanceof ApiError) { setErrs(er.fields); toast(er.message, true) } } finally { setBusy(false) }
  }
  const inp = (k: keyof typeof f, p: Record<string, unknown> = {}) => <input className={`form-control${errs[k] ? ' is-invalid' : ''}`} value={f[k]} onChange={up(k)} {...p} />
  return (
    <>
      <Title eyebrow="Edit Profile" title="個人資料修改" desc="服務單位與職稱會顯示在研習證明上，請保持最新。" />
      <form className="panel" onSubmit={submit} noValidate>
        <div className="d-flex align-items-center gap-3 pb-4 mb-4 border-bottom"><span className="avatar xl">{initial(f.name || me?.name || '')}</span><div><b className="d-block fs-5">{me?.name}</b><span className="text-secondary small">{me?.email}</span><div className="small text-secondary">登入帳號（電子信箱）無法修改</div></div></div>
        <div className="row gx-3">
          <div className="col-md-6"><Field label="姓名" req error={errs.name}>{inp('name', { autoComplete: 'name' })}</Field></div>
          <div className="col-md-6"><Field label="聯絡電話" req error={errs.phone}>{inp('phone', { autoComplete: 'tel' })}</Field></div>
          <div className="col-md-6"><Field label="單位類型" req error={errs.orgType}><select className={`form-select${errs.orgType ? ' is-invalid' : ''}`} value={f.orgType} onChange={up('orgType')}><option value="">請選擇</option>{ORG_TYPES.map((o) => <option key={o}>{o}</option>)}</select></Field></div>
          <div className="col-md-6"><Field label="職稱" req error={errs.jobTitle}>{inp('jobTitle')}</Field></div>
          <div className="col-12"><Field label="服務單位" req error={errs.org}>{inp('org')}</Field></div>
        </div>
        <div className="d-flex justify-content-end gap-2"><button type="button" className="btn btn-light" disabled={!dirty || busy} onClick={() => me && setF({ name: me.name, phone: me.phone, org: me.org, orgType: me.orgType, jobTitle: me.jobTitle })}>還原</button><button className="btn btn-primary" disabled={!dirty || busy}>{busy && <span className="spinner-border spinner-border-sm" />}儲存變更</button></div>
      </form>
    </>
  )
}
function Password() {
  useTitle('變更密碼')
  const toast = useToast()
  const { password } = useSession()
  const [f, setF] = useState({ current: '', next: '', confirm: '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const set = (k: keyof typeof f) => (v: string) => { setF({ ...f, [k]: v }); setErrs({ ...errs, [k]: '' }) }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = changePasswordSchema.safeParse(f)
    if (!r.success) { const m: Record<string, string> = {}; for (const i of r.error.issues) m[String(i.path[0])] ??= i.message; setErrs(m); return }
    setBusy(true)
    try { await api.post('/auth/password', r.data); setOk(true); toast('密碼已更新') }
    catch (er) { if (er instanceof ApiError) setErrs(Object.keys(er.fields).length ? er.fields : { current: er.message }) } finally { setBusy(false) }
  }
  return (
    <>
      <Title eyebrow="Change Password" title="變更密碼" desc="建議定期更換密碼，並避免與其他網站使用相同密碼。" />
      <div className="row g-4">
        <div className="col-lg-7">
          {ok ? <div className="panel ok-card"><motion.div className="ic" initial={{ scale: 0 }} animate={{ scale: 1 }}><I n="shield-halved" /></motion.div><h2 className="h4">密碼變更完成</h2><p className="text-secondary">下次登入請使用新密碼。</p><button className="btn btn-light" onClick={() => { setOk(false); setF({ current: '', next: '', confirm: '' }) }}>完成</button></div> : (
            <form className="panel" onSubmit={submit} noValidate>
              <Field label="目前密碼" req error={errs.current} hint={<>示範帳號的密碼是 <code>{password}</code></>}><PwInput value={f.current} onChange={set('current')} invalid={!!errs.current} /></Field>
              <Field label="新密碼" req error={errs.next}><PwInput value={f.next} onChange={set('next')} invalid={!!errs.next} autoComplete="new-password" />{!errs.next && <PwMeter v={f.next} />}</Field>
              <Field label="確認新密碼" req error={errs.confirm}><PwInput value={f.confirm} onChange={set('confirm')} invalid={!!errs.confirm} autoComplete="new-password" /></Field>
              <div className="text-end"><button className="btn btn-primary" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}更新密碼</button></div>
            </form>
          )}
        </div>
        <div className="col-lg-5"><div className="panel bg-teal-soft border-0"><h2 className="h6"><I n="lightbulb" className="me-2 text-teal" />好密碼的條件</h2><ul className="small mb-0 ps-3">{['至少 8 個字元，越長越安全', '同時包含英文字母與數字', '加入符號可以大幅提高強度', '不要使用生日、電話或帳號名稱', '每個網站使用不同密碼'].map((t) => <li key={t} className="mb-1">{t}</li>)}</ul></div></div>
      </div>
    </>
  )
}

export default function My() {
  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="enrollments" element={<Enrollments />} />
      <Route path="online" element={<OnlineList />} />
      <Route path="online/:id" element={<OnlineDetail />} />
      <Route path="onsite" element={<Onsite />} />
      <Route path="history" element={<HistoryPage />} />
      <Route path="certificate/:id" element={<Certificate />} />
      <Route path="profile" element={<Profile />} />
      <Route path="password" element={<Password />} />
      <Route path="*" element={<Empty icon="map" title="找不到這個頁面"><Link to="/my" className="btn btn-primary">回學員專區</Link></Empty>} />
    </Routes>
  )
}
