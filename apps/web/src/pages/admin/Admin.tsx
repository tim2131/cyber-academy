// 管理後台：總覽、報名審核、學員、操作紀錄
import { useMemo, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router'
import { motion } from 'motion/react'
import { CATEGORIES, ENROLL_STATUS, MODES, ORG_TYPES, type EnrollStatus, type Mode, type Category } from '@cta/shared'
import { api, ApiError, type Paged } from '../../lib/api'
import { useFetch, useQueryState, useTitle } from '../../lib/hooks'
import { ymd, dt, ago, md, initial, range } from '../../lib/format'
import { I, Pager, SearchBox, FSelect, SegTabs, Found, Skel, Empty, ErrorBox, Reveal, CountUp, Fill, Ring, StatusBadge, Confirm, Modal, useToast } from '../../components/ui'
import { MODE_ICON } from '../../components/course'
import { ADMIN_MENU } from '../../components/layout'
import { useSession } from '../../lib/session'
import { AHead, TableBox, Badge } from './common'
import { CourseList, CourseEdit, NewsAdmin, FaqAdmin, Messages } from './Content'

/* ---------------------------------------------------------------- 營運總覽 */
interface Overview {
  kpi: { openCourses: number; pending: number; waitlist: number; enroll30: number; students: number; newStudents: number; newMessages: number; completed: number; completionRate: number; satisfaction: number }
  trend: { date: string; n: number }[]; categories: Record<Category, number>
  upcoming: { id: number; code: string; title: string; mode: Mode; startDate: string; deadline: string; capacity: number; accepted: number; pending: number }[]
  messages: { id: number; name: string; topic: string; content: string; createdAt: string }[]
}
function Home() {
  useTitle('營運總覽')
  const { data, error, reload } = useFetch(() => api.get<Overview>('/admin/overview'), [])
  if (error) return <ErrorBox msg={error} onRetry={reload} />
  const k = data?.kpi
  const max = Math.max(1, ...(data?.trend.map((t) => t.n) ?? [1]))
  const catTotal = Object.values(data?.categories ?? {}).reduce((a, b) => a + b, 0)
  const COLORS = ['#0F7F7D', '#13324A', '#3D9A2E', '#E0A800']
  return (
    <>
      <AHead title="營運總覽" desc={`今天是 ${ymd(new Date().toISOString())}，以下為近 30 天的平台狀況。`}><Link to="/admin/courses/new" className="btn btn-primary"><I n="plus" />新增課程</Link></AHead>
      <div className="row g-3 mb-4">
        {[
          { ic: 'clipboard-check', k: '待審核報名', v: k?.pending, u: '筆', d: `備取 ${k?.waitlist ?? '–'} 筆`, to: '/admin/enrollments?status=pending', dark: true },
          { ic: 'book-open', k: '開放報名課程', v: k?.openCourses, u: '門', d: `近 30 天報名 ${k?.enroll30 ?? '–'} 筆`, to: '/admin/courses?status=published' },
          { ic: 'users', k: '學員人數', v: k?.students, u: '人', d: `本月新增 ${k?.newStudents ?? '–'} 人`, to: '/admin/students' },
          { ic: 'envelope-open-text', k: '待回覆訊息', v: k?.newMessages, u: '則', d: '平均 1 個工作天內回覆', to: '/admin/messages?status=new' },
        ].map((x, i) => (
          <div key={x.k} className="col-6 col-xl-3"><Reveal delay={i * 0.06} className="h-100"><Link to={x.to} className={`kpi${x.dark ? ' dark' : ''}`}><div className="k"><span className="ic"><I n={x.ic} /></span>{x.k}</div><div className="v">{x.v === undefined ? '–' : <CountUp to={x.v} />}<small>{x.u}</small></div><div className="d">{x.d}</div></Link></Reveal></div>
        ))}
      </div>
      <div className="row g-4 mb-4">
        <div className="col-xl-8"><div className="panel h-100">
          <div className="panel-hd"><h2><I n="chart-column" />近 14 天報名數</h2><span className="small text-secondary">合計 <b className="num text-ink">{data?.trend.reduce((a, b) => a + b.n, 0) ?? '–'}</b> 筆</span></div>
          {data ? <div className="bars" style={{ height: 200 }}>{data.trend.map((t, i) => <div key={t.date} className={`b${t.n ? '' : ' zero'}`} title={`${md(t.date)}：${t.n} 筆`}>{t.n > 0 && <em>{t.n}</em>}<motion.i initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: i * 0.03, duration: 0.6, ease: [0.22, 1, 0.36, 1] }} style={{ height: `calc((100% - 42px) * ${t.n / max})` }} /><span>{(data.trend.length - 1 - i) % 2 === 0 ? md(t.date) : ''}</span></div>)}</div> : <Skel h={200} />}
        </div></div>
        <div className="col-xl-4"><div className="panel h-100">
          <div className="panel-hd"><h2><I n="graduation-cap" />學習成效</h2></div>
          {k ? <>
            <div className="d-flex align-items-center gap-3 mb-3"><Ring value={k.completionRate} size={92} stroke={8} sub="結業率" /><div><div className="num fw-bold fs-3 text-ink">{k.completed}<small className="fs-6 text-secondary fw-normal ms-1">人次結業</small></div><div className="small text-secondary">課後滿意度 <b className="text-ink">{k.satisfaction}</b> / 5</div></div></div>
            <div className="small text-secondary mb-2">各分類有效報名數</div>
            {CATEGORIES.map((c, i) => <div key={c} className="mb-2"><div className="d-flex justify-content-between small mb-1"><span><span className="legend-dot" style={{ background: COLORS[i] }} />{c}</span><b className="num">{data!.categories[c] ?? 0}</b></div><div className="fill"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: catTotal ? (data!.categories[c] ?? 0) / catTotal : 0 }} transition={{ duration: 0.8, delay: i * 0.08 }} style={{ background: COLORS[i] }} /></div></div>)}
          </> : <Skel h={220} />}
        </div></div>
      </div>
      <div className="row g-4">
        <div className="col-xl-8"><div className="panel h-100">
          <div className="panel-hd"><h2><I n="calendar-days" />即將開課</h2><Link to="/admin/courses" className="small">課程管理 <I n="arrow-right" /></Link></div>
          {data ? data.upcoming.length === 0 ? <Empty icon="calendar" title="近期沒有即將開課的課程" /> : (
            <div className="table-card"><div className="scroll"><table className="dtable stack">
              <thead><tr><th>課程</th><th>開課</th><th style={{ width: 180 }}>正取 / 名額</th><th className="r">待審核</th></tr></thead>
              <tbody>{data.upcoming.map((c) => <tr key={c.id}>
                <td className="main"><Link to={`/admin/courses/${c.id}`} className="t1 text-decoration-none">{c.title}</Link><span className="t2 mono"><I n={MODE_ICON[c.mode]} className="me-1" />{c.code}・截止 {md(c.deadline)}</span></td>
                <td data-label="開課" className="mono small">{ymd(c.startDate)}</td>
                <td data-label="正取 / 名額"><div className="d-flex justify-content-between small mb-1"><span className="num">{c.accepted}/{c.capacity}</span><span className="text-secondary">{Math.round((c.accepted / c.capacity) * 100)}%</span></div><Fill v={c.accepted / c.capacity} hot={c.accepted / c.capacity >= 0.9} /></td>
                <td data-label="待審核" className="r">{c.pending ? <Link to={`/admin/enrollments?course=${c.id}&status=pending`} className="badge badge-soft-warning text-decoration-none">{c.pending} 筆 <I n="arrow-right" /></Link> : <span className="text-secondary">—</span>}</td>
              </tr>)}</tbody>
            </table></div></div>
          ) : <Skel h={220} />}
        </div></div>
        <div className="col-xl-4"><div className="panel h-100">
          <div className="panel-hd"><h2><I n="envelope" />最新訊息</h2><Link to="/admin/messages" className="small">全部 <I n="arrow-right" /></Link></div>
          {data ? data.messages.length === 0 ? <Empty icon="envelope-open" title="沒有待回覆的訊息" /> : data.messages.map((m) => (
            <Link key={m.id} to={`/admin/messages?status=new&open=${m.id}`} className="d-flex gap-3 py-2 border-bottom text-decoration-none text-ink">
              <span className="avatar flex-none">{initial(m.name)}</span><div className="min-w-0 flex-grow-1"><div className="d-flex justify-content-between gap-2"><b className="small">{m.name}</b><small className="text-secondary flex-none">{ago(m.createdAt)}</small></div><span className="badge badge-soft-teal me-1">{m.topic}</span><small className="text-secondary text-truncate d-block">{m.content}</small></div>
            </Link>
          )) : <Skel h={220} />}
        </div></div>
      </div>
    </>
  )
}

/* ---------------------------------------------------------------- 報名審核（批次） */
interface AEnr { id: number; status: EnrollStatus; motive: string; note: string | null; createdAt: string; decidedAt: string | null; completed: boolean; student: { id: number; name: string; email: string; org: string; orgType: string; jobTitle: string; done: number }; course: { id: number; code: string; title: string } }
interface AEnrRes extends Paged<AEnr> { counts: Record<string, number>; capacity: { capacity: number; accepted: number; title: string } | null; facets: { courses: { id: number; code: string; title: string; pending: number }[] } }
const DECIDE: { s: EnrollStatus; t: string; ic: string; btn: string }[] = [
  { s: 'accepted', t: '正取', ic: 'circle-check', btn: 'btn-success' }, { s: 'waitlist', t: '備取', ic: 'user-clock', btn: 'btn-info text-white' }, { s: 'rejected', t: '未錄取', ic: 'circle-xmark', btn: 'btn-outline-light' }, { s: 'pending', t: '退回待審', ic: 'rotate-left', btn: 'btn-outline-light' },
]
function Enrollments() {
  useTitle('報名審核')
  const toast = useToast()
  const { q, page, set, clear, active, key } = useQueryState(['course', 'status', 'q', 'orgType', 'sort'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<AEnrRes>('/admin/enrollments', { ...q, page }), [key])
  const [sel, setSel] = useState<number[]>([])
  const [ask, setAsk] = useState<{ s: EnrollStatus; ids: number[] } | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<AEnr | null>(null)
  const rows = data?.data ?? []
  const selectable = rows.filter((r) => r.status !== 'cancelled')
  const allOn = selectable.length > 0 && selectable.every((r) => sel.includes(r.id))
  const decide = async () => {
    if (!ask) return
    setBusy(true)
    try { const r = await api.post<{ message: string }>('/admin/enrollments/decide', { ids: ask.ids, status: ask.s, note: note || undefined }); toast(r.message); setSel([]); setAsk(null); setNote(''); setView(null); void reload() }
    catch (e) { toast(e instanceof ApiError ? e.message : '審核失敗', true) } finally { setBusy(false) }
  }
  const cap = data?.capacity
  return (
    <>
      <AHead title="報名審核" desc="勾選多筆報名後可一次設定正取、備取或未錄取；正取人數不會超過課程名額。" />
      <div className="mb-3"><SegTabs layout="aenr" value={q.status} onChange={(v) => { set({ status: v }); setSel([]) }} items={[{ v: '', t: '全部', n: data?.counts[''] }, ...(['pending', 'accepted', 'waitlist', 'rejected', 'cancelled'] as EnrollStatus[]).map((s) => ({ v: s, t: ENROLL_STATUS[s].label, n: data?.counts[s] ?? 0 }))]} /></div>
      <div className="filter-bar mb-3">
        <SearchBox value={q.q} onSearch={(v) => { set({ q: v }); setSel([]) }} placeholder="學員姓名、信箱或單位" />
        <FSelect label="課程" value={q.course} onChange={(v) => { set({ course: v }); setSel([]) }} all="全部課程" options={(data?.facets.courses ?? []).map((c) => [String(c.id), `${c.code} ${c.title}${c.pending ? `（待審 ${c.pending}）` : ''}`] as [string, string])} />
        <FSelect label="單位類型" value={q.orgType} onChange={(v) => set({ orgType: v })} options={[...ORG_TYPES]} />
      </div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <Found total={data?.total ?? 0} active={active} onClear={() => { clear(); setSel([]) }} />
        <FSelect label="排序" value={q.sort} onChange={(v) => set({ sort: v })} all="待審核優先" options={[['old', '報名時間（舊→新）'], ['name', '學員姓名']]} />
      </div>
      {cap && <div className="panel py-3 mb-3 d-flex flex-wrap align-items-center gap-3"><I n="chair" className="text-teal" /><b className="me-auto">{cap.title}</b><span className="small text-secondary">正取 <b className="num text-ink">{cap.accepted}</b> / 名額 {cap.capacity}，剩 <b className={cap.capacity - cap.accepted <= 3 ? 'text-danger' : 'text-ink'}>{Math.max(0, cap.capacity - cap.accepted)}</b> 位</span><div style={{ width: 160 }}><Fill v={cap.accepted / cap.capacity} hot={cap.accepted / cap.capacity >= 0.9} /></div></div>}
      <TableBox loading={loading} error={error} empty={rows.length === 0} onRetry={reload} onClear={clear} emptyIcon="clipboard-check">
        <table className="dtable stack">
          <thead><tr><th style={{ width: 44 }}><input type="checkbox" className="check" checked={allOn} onChange={() => setSel(allOn ? [] : selectable.map((r) => r.id))} aria-label="全選本頁" /></th><th>學員</th><th>報名課程</th><th>報名動機</th><th>報名時間</th><th>狀態</th><th className="r">操作</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className={sel.includes(r.id) ? 'sel' : ''}>
              <td className="chk">{r.status !== 'cancelled' && <input type="checkbox" className="check" checked={sel.includes(r.id)} onChange={() => setSel(sel.includes(r.id) ? sel.filter((x) => x !== r.id) : [...sel, r.id])} aria-label={`選取 ${r.student.name}`} />}</td>
              <td className="main"><div className="d-flex align-items-center gap-2"><span className="avatar flex-none" style={{ width: 30, height: 30, fontSize: '.8rem' }}>{initial(r.student.name)}</span><div className="min-w-0"><Link to={`/admin/students/${r.student.id}`} className="t1 text-decoration-none">{r.student.name}</Link><span className="t2">{r.student.org}・{r.student.jobTitle}</span></div></div></td>
              <td data-label="課程" className="course"><span className="d-block small fw-semibold">{r.course.title}</span><span className="mono small text-secondary">{r.course.code}</span></td>
              <td data-label="動機" className="full small text-secondary"><span className="d-block text-truncate motive">{r.motive || '—'}</span>{r.note && <span className="d-block text-teal small">備註：{r.note}</span>}</td>
              <td data-label="報名時間" className="mono small">{dt(r.createdAt)}</td>
              <td className="st"><StatusBadge s={r.status} /></td>
              <td className="act r text-nowrap">
                {r.status === 'pending' ? <><button className="btn btn-sm btn-success" onClick={() => setAsk({ s: 'accepted', ids: [r.id] })}><I n="check" />正取</button><button className="btn btn-sm btn-light ms-1" onClick={() => setView(r)}>更多</button></>
                  : <button className="btn btn-sm btn-light" onClick={() => setView(r)}><I n="eye" />檢視</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </TableBox>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => { set({ page: p }); setSel([]) }} />}
      {sel.length > 0 && (
        <motion.div className="sel-bar" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          <span className="me-auto"><I n="square-check" className="me-2" />已選取 <b className="num">{sel.length}</b> 筆</span>
          {DECIDE.map((d) => <button key={d.s} className={`btn btn-sm ${d.btn}`} onClick={() => setAsk({ s: d.s, ids: sel })}><I n={d.ic} />{d.t}</button>)}
          <button className="btn btn-sm btn-link text-white-50" onClick={() => setSel([])}>取消選取</button>
        </motion.div>
      )}
      <Confirm open={!!ask} onClose={() => setAsk(null)} onOk={decide} busy={busy} tone={ask?.s === 'accepted' ? 'success' : ask?.s === 'rejected' ? 'danger' : 'primary'} icon={DECIDE.find((d) => d.s === ask?.s)?.ic}
        title={`將 ${ask?.ids.length ?? 0} 筆報名設為「${ask ? ENROLL_STATUS[ask.s].label : ''}」？`} ok="確定送出" text="系統會寄送通知信給學員（示範環境不會真的寄信）。">
        <label className="form-label mt-3 small">備註（選填，會顯示給學員）</label>
        <input className="form-control" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={ask?.s === 'rejected' ? '例如：名額已滿，歡迎報名下一梯次' : '例如：請攜帶筆電'} />
      </Confirm>
      <Modal open={!!view} onClose={() => setView(null)}>
        {view && <>
          <div className="d-flex align-items-center gap-3 mb-3"><span className="avatar lg">{initial(view.student.name)}</span><div><h3 className="mb-0">{view.student.name}</h3><small className="text-secondary">{view.student.email}</small></div><span className="ms-auto"><StatusBadge s={view.status} /></span></div>
          <div className="info-row"><span><I n="building" />服務單位</span><span>{view.student.org}</span></div>
          <div className="info-row"><span><I n="id-badge" />職稱</span><span>{view.student.jobTitle}（{view.student.orgType}）</span></div>
          <div className="info-row"><span><I n="book" />報名課程</span><span>{view.course.title}</span></div>
          <div className="info-row"><span><I n="clock" />報名時間</span><span>{dt(view.createdAt)}</span></div>
          <div className="info-row"><span><I n="award" />已完成課程</span><span>{view.student.done} 門</span></div>
          <div className="p-3 rounded-3 bg-light mt-3 small"><b className="d-block mb-1">報名動機</b>{view.motive || '（未填寫）'}</div>
          {view.status !== 'cancelled' && <div className="mdl-foot">{DECIDE.filter((d) => d.s !== view.status).map((d) => <button key={d.s} className={`btn btn-sm ${d.s === 'accepted' ? 'btn-success' : d.s === 'waitlist' ? 'btn-info text-white' : 'btn-light'}`} onClick={() => setAsk({ s: d.s, ids: [view.id] })}><I n={d.ic} />{d.t}</button>)}</div>}
        </>}
      </Modal>
    </>
  )
}

/* ---------------------------------------------------------------- 學員管理 */
interface AStu { id: number; name: string; email: string; phone: string; org: string; orgType: string; jobTitle: string; status: 'active' | 'suspended'; verified: boolean; createdAt: string; lastLoginAt: string | null; active: number; done: number; hours: number }
function Students() {
  useTitle('學員管理')
  const nav = useNavigate()
  const { q, page, set, clear, active, key } = useQueryState(['status', 'q', 'orgType', 'verified', 'sort'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<Paged<AStu> & { counts: Record<string, number> }>('/admin/students', { ...q, page }), [key])
  return (
    <>
      <AHead title="學員管理" desc="查看學員報名與學習狀況，必要時可以停權或重設密碼。" />
      <div className="mb-3"><SegTabs layout="stu" value={q.status} onChange={(v) => set({ status: v })} items={[{ v: '', t: '全部', n: data?.counts[''] }, { v: 'active', t: '啟用中', n: data?.counts.active ?? 0 }, { v: 'suspended', t: '已停權', n: data?.counts.suspended ?? 0 }]} /></div>
      <div className="filter-bar mb-3">
        <SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="姓名、信箱、單位或電話" />
        <FSelect label="單位類型" value={q.orgType} onChange={(v) => set({ orgType: v })} options={[...ORG_TYPES]} />
        <FSelect label="信箱驗證" value={q.verified} onChange={(v) => set({ verified: v })} options={[['1', '已驗證'], ['0', '未驗證']]} />
      </div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3"><Found total={data?.total ?? 0} active={active} onClear={clear} unit="位" /><FSelect label="排序" value={q.sort} onChange={(v) => set({ sort: v })} all="最新註冊" options={[['active', '最近登入'], ['hours', '研習時數'], ['name', '姓名']]} /></div>
      <TableBox loading={loading} error={error} empty={!data?.data.length} onRetry={reload} onClear={clear} emptyIcon="users">
        <table className="dtable stack">
          <thead><tr><th>學員</th><th>服務單位</th><th className="r">進行中</th><th className="r">已完成</th><th className="r">時數</th><th>最近登入</th><th>狀態</th></tr></thead>
          <tbody>{data?.data.map((s) => (
            <tr key={s.id} className="go" onClick={() => nav(`/admin/students/${s.id}`)}>
              <td className="main"><div className="d-flex align-items-center gap-2"><span className="avatar flex-none" style={{ width: 32, height: 32, fontSize: '.8rem', ...(s.status === 'suspended' ? { background: '#B8C4CB' } : {}) }}>{initial(s.name)}</span><div className="min-w-0"><span className="t1">{s.name}{!s.verified && <span className="badge badge-soft-amber ms-2">未驗證</span>}</span><span className="t2">{s.email}</span></div></div></td>
              <td data-label="服務單位" className="small"><span className="d-block">{s.org}</span><span className="text-secondary">{s.jobTitle}</span></td>
              <td data-label="進行中" className="r num">{s.active}</td>
              <td data-label="已完成" className="r num">{s.done}</td>
              <td data-label="時數" className="r num">{s.hours}</td>
              <td data-label="最近登入" className="small text-secondary">{s.lastLoginAt ? ago(s.lastLoginAt) : '從未登入'}</td>
              <td className="st"><Badge s={s.status} /></td>
            </tr>
          ))}</tbody>
        </table>
      </TableBox>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} unit="位" />}
    </>
  )
}
interface StuDetail { student: AStu & { locked: boolean }; enrollments: { id: number; status: EnrollStatus; createdAt: string; completedAt: string | null; quizScore: number | null; progress: number; attend: string; course: { id: number; code: string; title: string; mode: Mode; category: string; hours: number; startDate: string } }[]; hours: number }
function Student() {
  const { id } = useParams()
  const toast = useToast()
  const { data, error, reload } = useFetch(() => api.get<StuDetail>(`/admin/students/${id}`), [id])
  const [ask, setAsk] = useState<'suspend' | 'activate' | 'reset' | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  useTitle(data?.student.name ?? '學員資料')
  const act = async () => {
    setBusy(true)
    try {
      const r = ask === 'reset' ? await api.post<{ message?: string }>(`/admin/students/${id}/reset`) : await api.patch<{ message?: string }>(`/admin/students/${id}/status`, { status: ask === 'suspend' ? 'suspended' : 'active', reason: reason || undefined })
      toast(r.message ?? '已更新'); setAsk(null); setReason(''); void reload()
    } catch (e) { toast(e instanceof ApiError ? e.message : '操作失敗', true) } finally { setBusy(false) }
  }
  if (error) return <ErrorBox msg={error} onRetry={reload} />
  if (!data) return <Skel h={400} />
  const s = data.student
  return (
    <>
      <Link to="/admin/students" className="small d-inline-block mb-3"><I n="arrow-left" className="me-1" />學員列表</Link>
      <div className="row g-4">
        <div className="col-xl-4">
          <div className="panel text-center">
            <span className="avatar xl mx-auto mb-3" style={s.status === 'suspended' ? { background: '#B8C4CB' } : undefined}>{initial(s.name)}</span>
            <h1 className="h4 mb-1">{s.name}</h1><div className="text-secondary small mb-2">{s.email}</div>
            <div className="d-flex justify-content-center gap-2 mb-3"><Badge s={s.status} />{s.verified ? <span className="badge badge-soft-teal"><I n="envelope-circle-check" className="me-1" />已驗證</span> : <span className="badge badge-soft-amber">未驗證</span>}{s.locked && <span className="badge badge-soft-danger"><I n="lock" className="me-1" />登入鎖定中</span>}</div>
            <div className="text-start">
              <div className="info-row"><span><I n="building" />單位</span><span>{s.org}</span></div>
              <div className="info-row"><span><I n="id-badge" />職稱</span><span>{s.jobTitle}</span></div>
              <div className="info-row"><span><I n="sitemap" />類型</span><span>{s.orgType}</span></div>
              <div className="info-row"><span><I n="phone" />電話</span><span>{s.phone}</span></div>
              <div className="info-row"><span><I n="calendar-plus" />註冊</span><span>{ymd(s.createdAt)}</span></div>
              <div className="info-row"><span><I n="right-to-bracket" />最近登入</span><span>{s.lastLoginAt ? dt(s.lastLoginAt) : '從未登入'}</span></div>
            </div>
            <div className="d-grid gap-2 mt-3">
              <button className="btn btn-light" onClick={() => setAsk('reset')}><I n="key" />寄送重設密碼信</button>
              {s.status === 'active' ? <button className="btn btn-outline-danger" onClick={() => setAsk('suspend')}><I n="user-slash" />停權帳號</button> : <button className="btn btn-success" onClick={() => setAsk('activate')}><I n="user-check" />恢復啟用</button>}
            </div>
          </div>
        </div>
        <div className="col-xl-8">
          <div className="row g-3 mb-3">
            {[['clipboard-list', '報名紀錄', data.enrollments.length, '筆'], ['award', '已結業', data.enrollments.filter((e) => e.completedAt).length, '門'], ['clock', '研習時數', data.hours, '小時']].map(([ic, k, v, u]) => <div key={k as string} className="col-4"><div className="kpi"><div className="k"><span className="ic d-none d-sm-grid"><I n={ic as string} /></span>{k}</div><div className="v"><CountUp to={v as number} /><small>{u}</small></div></div></div>)}
          </div>
          <div className="panel">
            <div className="panel-hd"><h2><I n="list" />報名與學習紀錄</h2></div>
            {data.enrollments.length === 0 ? <Empty icon="clipboard" title="尚未報名任何課程" /> : (
              <div className="table-card"><div className="scroll"><table className="dtable stack">
                <thead><tr><th>課程</th><th>開課</th><th>學習進度</th><th className="r">測驗</th><th>狀態</th></tr></thead>
                <tbody>{data.enrollments.map((e) => <tr key={e.id}>
                  <td className="main"><Link to={`/admin/courses/${e.course.id}`} className="t1 text-decoration-none">{e.course.title}</Link><span className="t2 mono">{e.course.code}・{MODES[e.course.mode]}・{e.course.hours} 小時</span></td>
                  <td data-label="開課" className="mono small">{ymd(e.course.startDate)}</td>
                  <td data-label="進度" className="small">{e.status === 'accepted' ? <>{e.course.mode !== 'onsite' && <div style={{ width: 110 }}><Fill v={e.progress / 100} /><small className="text-secondary">章節 {e.progress}%</small></div>}{e.course.mode !== 'online' && <small className="text-secondary d-block">出席 {e.attend}</small>}</> : '—'}</td>
                  <td data-label="測驗" className="r num">{e.quizScore ?? '—'}</td>
                  <td className="st">{e.completedAt ? <span className="badge badge-soft-green"><I n="award" className="me-1" />已結業</span> : <StatusBadge s={e.status} />}</td>
                </tr>)}</tbody>
              </table></div></div>
            )}
          </div>
        </div>
      </div>
      <Confirm open={!!ask} onClose={() => setAsk(null)} onOk={act} busy={busy} tone={ask === 'suspend' ? 'danger' : ask === 'activate' ? 'success' : 'primary'} icon={ask === 'suspend' ? 'user-slash' : ask === 'activate' ? 'user-check' : 'key'}
        title={ask === 'suspend' ? `停權「${s.name}」？` : ask === 'activate' ? `恢復「${s.name}」的帳號？` : `寄送重設密碼信給「${s.name}」？`} ok={ask === 'suspend' ? '確定停權' : '確定'}
        text={ask === 'suspend' ? '停權後學員將無法登入，已錄取的課程不會自動取消。' : ask === 'reset' ? `重設連結會寄到 ${s.email}（示範環境不會真的寄信）。` : '學員可以重新登入並繼續上課。'}>
        {ask === 'suspend' && <><label className="form-label mt-3 small">停權原因（選填）</label><input className="form-control" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={100} placeholder="例如：帳號共用" /></>}
      </Confirm>
    </>
  )
}

/* ---------------------------------------------------------------- 操作紀錄 */
interface Log { id: number; action: string; target: string; detail: string; actor: string; createdAt: string }
const LOG_IC: Record<string, string> = { 登入: 'right-to-bracket', 審核報名: 'clipboard-check', 新增課程: 'plus', 修改課程: 'pen', 發布消息: 'bullhorn', 回覆訊息: 'reply', 停權學員: 'user-slash', 恢復學員: 'user-check' }
function Logs() {
  useTitle('操作紀錄')
  const { q, page, set, clear, active, key } = useQueryState(['action', 'q', 'range'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<Paged<Log> & { facets: { actions: string[] } }>('/admin/logs', { ...q, page }), [key])
  const groups = useMemo(() => { const m: [string, Log[]][] = []; for (const l of data?.data ?? []) { const d = ymd(l.createdAt); const g = m.find((x) => x[0] === d); if (g) g[1].push(l); else m.push([d, [l]]) } return m }, [data])
  return (
    <>
      <AHead title="操作紀錄" desc="後台的重要操作都會留下紀錄，方便追查與稽核。" />
      <div className="filter-bar mb-3">
        <SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="操作對象或內容" />
        <FSelect label="動作" value={q.action} onChange={(v) => set({ action: v })} options={data?.facets.actions ?? []} />
        <FSelect label="期間" value={q.range} onChange={(v) => set({ range: v })} all="全部期間" options={[['7d', '近 7 天'], ['30d', '近 30 天'], ['90d', '近 90 天']]} />
      </div>
      <div className="mb-3"><Found total={data?.total ?? 0} active={active} onClear={clear} /></div>
      {error ? <ErrorBox msg={error} onRetry={reload} /> : loading && !data ? <Skel h={300} /> : !data?.data.length ? <div className="panel"><Empty icon="clock-rotate-left" title="沒有符合條件的紀錄"><button className="btn btn-soft" onClick={clear}>清除條件</button></Empty></div> : (
        <div className="panel" style={{ opacity: loading ? 0.5 : 1 }}>
          {groups.map(([d, list]) => (
            <div key={d} className="mb-3">
              <div className="mono small text-secondary mb-2">{d}</div>
              <div className="timeline">{list.map((l) => (
                <div key={l.id} className="tl pb-3"><div className="d-flex flex-wrap align-items-center gap-2"><span className="badge badge-soft-teal"><I n={LOG_IC[l.action] ?? 'circle-dot'} className="me-1" />{l.action}</span><b className="small">{l.target}</b><span className="ms-auto mono small text-secondary">{dt(l.createdAt).slice(11)}</span></div><div className="small text-secondary mt-1">{l.detail || '—'}・操作者 {l.actor}</div></div>
              ))}</div>
            </div>
          ))}
        </div>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} />}
    </>
  )
}

/* ---------------------------------------------------------------- 手機「更多」 */
function More() {
  useTitle('更多功能')
  const { logout } = useSession()
  const nav = useNavigate()
  return (
    <>
      <AHead title="更多功能" />
      {ADMIN_MENU.map((g) => (
        <div key={g.g} className="mb-4"><div className="small text-secondary mb-2">{g.g}</div><div className="row g-2">{g.items.map((x) => <div key={x.to} className="col-6"><Link to={x.to} className="kpi d-flex align-items-center gap-3 py-3"><span className="ic flex-none" style={{ width: 38, height: 38, borderRadius: 11, display: 'grid', placeItems: 'center', background: 'var(--teal-soft)', color: 'var(--teal)' }}><I n={x.icon} /></span><b className="small">{x.t}</b></Link></div>)}</div></div>
      ))}
      <div className="d-grid gap-2"><Link to="/" className="btn btn-light w-100"><I n="globe" />回到前台網站</Link><button type="button" className="btn btn-outline-danger w-100" onClick={async () => { await logout(); nav('/login') }}><I n="right-from-bracket" />登出</button></div>
    </>
  )
}

export default function Admin() {
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="enrollments" element={<Enrollments />} />
      <Route path="courses" element={<CourseList />} />
      <Route path="courses/new" element={<CourseEdit />} />
      <Route path="courses/:id" element={<CourseEdit />} />
      <Route path="students" element={<Students />} />
      <Route path="students/:id" element={<Student />} />
      <Route path="news" element={<NewsAdmin />} />
      <Route path="faqs" element={<FaqAdmin />} />
      <Route path="messages" element={<Messages />} />
      <Route path="logs" element={<Logs />} />
      <Route path="more" element={<More />} />
      <Route path="*" element={<Empty icon="map" title="找不到這個頁面"><Link to="/admin" className="btn btn-primary">回總覽</Link></Empty>} />
    </Routes>
  )
}
export { range }
