// 管理後台：課程、最新消息、常見問題、聯絡訊息
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { AnimatePresence, motion, Reorder } from 'motion/react'
import { CATEGORIES, LEVELS, MODES, NEWS_CATEGORIES, FAQ_CATEGORIES, MESSAGE_TOPICS, SURVEY, courseSchema, quizSchema, newsSchema, faqSchema, replySchema, ENROLL_STATUS, type EnrollStatus, type Mode, type Category } from '@cta/shared'
import { api, ApiError, type Paged } from '../../lib/api'
import { useFetch, useQueryState, useTitle } from '../../lib/hooks'
import { ymd, dt, ago, range, today, initial, n as fmt } from '../../lib/format'
import { I, Pager, SearchBox, FSelect, SegTabs, Found, Skel, Empty, ErrorBox, Fill, Ring, Confirm, Modal, Drawer, Field, useToast } from '../../components/ui'
import { MODE_ICON, STATE, type CourseCardT } from '../../components/course'
import { AHead, TableBox, Badge } from './common'

const issues = (e: { issues: { path: PropertyKey[]; message: string }[] }) => { const m: Record<string, string> = {}; for (const i of e.issues) m[i.path.map(String).join('.')] ??= i.message; return m }

/* ================================================================ 課程列表 */
type ACourse = CourseCardT & { accepted: number; pending: number; waitlist: number }
export function CourseList() {
  useTitle('課程管理')
  const toast = useToast()
  const nav = useNavigate()
  const { q, page, set, clear, active, key } = useQueryState(['status', 'q', 'category', 'mode', 'sort'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<Paged<ACourse> & { counts: Record<string, number> }>('/admin/courses', { ...q, page }), [key])
  const [del, setDel] = useState<ACourse | null>(null)
  const [busy, setBusy] = useState(false)
  const dup = async (c: ACourse) => { try { const r = await api.post<{ id: number; message: string }>(`/admin/courses/${c.id}/duplicate`); toast(r.message); nav(`/admin/courses/${r.id}`) } catch (e) { toast(e instanceof ApiError ? e.message : '複製失敗', true) } }
  const remove = async () => { if (!del) return; setBusy(true); try { const r = await api.del<{ message: string }>(`/admin/courses/${del.id}`); toast(r.message); setDel(null); void reload() } catch (e) { toast(e instanceof ApiError ? e.message : '刪除失敗', true) } finally { setBusy(false) } }
  return (
    <>
      <AHead title="課程管理" desc="新增、編輯課程內容與測驗；草稿不會出現在前台。"><Link to="/admin/courses/new" className="btn btn-primary"><I n="plus" />新增課程</Link></AHead>
      <div className="mb-3"><SegTabs layout="acourse" value={q.status} onChange={(v) => set({ status: v })} items={[{ v: '', t: '全部', n: data?.counts[''] }, { v: 'published', t: '開放報名', n: data?.counts.published ?? 0 }, { v: 'closed', t: '已截止', n: data?.counts.closed ?? 0 }, { v: 'draft', t: '草稿', n: data?.counts.draft ?? 0 }]} /></div>
      <div className="filter-bar mb-3">
        <SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="課程名稱或代碼" />
        <FSelect label="分類" value={q.category} onChange={(v) => set({ category: v })} options={[...CATEGORIES]} />
        <FSelect label="上課方式" value={q.mode} onChange={(v) => set({ mode: v })} options={Object.entries(MODES) as [string, string][]} />
      </div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3"><Found total={data?.total ?? 0} active={active} onClear={clear} unit="門" /><FSelect label="排序" value={q.sort} onChange={(v) => set({ sort: v })} all="開課日期（新→舊）" options={[['pending', '待審核最多'], ['fill', '額滿程度']]} /></div>
      <TableBox loading={loading} error={error} empty={!data?.data.length} onRetry={reload} onClear={clear} emptyIcon="book">
        <table className="dtable stack">
          <thead><tr><th>課程</th><th>上課日期</th><th style={{ width: 170 }}>正取 / 名額</th><th className="r">待審</th><th>狀態</th><th className="r">操作</th></tr></thead>
          <tbody>{data?.data.map((c) => (
            <tr key={c.id}>
              <td className="main"><Link to={`/admin/courses/${c.id}`} className="t1 text-decoration-none">{c.title}</Link><span className="t2"><span className="mono">{c.code}</span>・{c.category}・<I n={MODE_ICON[c.mode]} className="me-1" />{MODES[c.mode]}</span></td>
              <td data-label="上課日期" className="mono small">{range(c.startDate, c.endDate)}</td>
              <td data-label="正取 / 名額"><div className="d-flex justify-content-between small mb-1"><span className="num">{c.accepted}/{c.capacity}</span>{c.waitlist > 0 && <span className="text-secondary">備取 {c.waitlist}</span>}</div><Fill v={c.accepted / c.capacity} hot={c.accepted / c.capacity >= 0.9} /></td>
              <td data-label="待審" className="r">{c.pending ? <Link to={`/admin/enrollments?course=${c.id}&status=pending`} className="badge badge-soft-warning text-decoration-none">{c.pending}</Link> : <span className="text-secondary">0</span>}</td>
              <td className="st">{c.status === 'draft' ? <Badge s="draft" /> : <span className={`badge ${STATE[c.state].c}`}>{STATE[c.state].t}</span>}</td>
              <td className="act r text-nowrap">
                <Link to={`/admin/courses/${c.id}`} className="btn btn-sm btn-soft"><I n="pen" />編輯</Link>
                <button className="btn btn-sm btn-light ms-1" onClick={() => dup(c)} title="複製為新草稿"><I n="copy" /><span className="d-md-none">複製</span></button>
                {c.status === 'draft' && <button className="btn btn-sm btn-outline-danger ms-1" onClick={() => setDel(c)} title="刪除草稿"><I n="trash-can" /><span className="d-md-none">刪除</span></button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </TableBox>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} unit="門" />}
      <Confirm open={!!del} onClose={() => setDel(null)} onOk={remove} busy={busy} title="刪除這份草稿？" ok="刪除" icon="trash-can" text={<>「<b className="text-ink">{del?.title}</b>」刪除後無法復原。</>} />
    </>
  )
}

/* ================================================================ 課程編輯 */
interface Q { q: string; options: string[]; answer: number }
interface CourseForm { title: string; category: string; mode: string; level: string; hours: string | number; startDate: string; endDate: string; deadline: string; location: string; capacity: string | number; teacherIds: number[]; summary: string; intro: string; chapters: { key: number; title: string; mins: string | number }[]; notes: string; status: string }
interface Stats { enroll: Record<EnrollStatus, number>; completed: number; progressAvg: number | null; quizAvg: number | null; quizPass: number; quizTaken: number; surveyAvg: Record<string, number | null>; surveyCount: number; comments: string[] }
const blank = (): CourseForm => ({ title: '', category: '', mode: 'online', level: '入門', hours: 6, startDate: '', endDate: '', deadline: '', location: '線上（學習平台）', capacity: 40, teacherIds: [], summary: '', intro: '', chapters: [{ key: 1, title: '', mins: 60 }], notes: '', status: 'draft' })
let seq = 100
export function CourseEdit() {
  const { id } = useParams()
  const isNew = !id
  const nav = useNavigate()
  const toast = useToast()
  const teachers = useFetch(() => api.get<{ teachers: { id: number; name: string; title: string; org: string }[] }>('/admin/teachers'), [])
  const det = useFetch(async () => (isNew ? null : api.get<{ course: CourseCardT & { teacherIds: number[]; intro: string; chapters: { title: string; mins: number }[]; notes: string; quiz: Q[]; updatedAt: string | null }; stats: Stats }>(`/admin/courses/${id}`)), [id])
  const [f, setF] = useState<CourseForm>(blank)
  const [quiz, setQuiz] = useState<Q[]>([])
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [tab, setTab] = useState('base')
  const [busy, setBusy] = useState(false)
  useTitle(isNew ? '新增課程' : det.data?.course.title ?? '編輯課程')
  useEffect(() => {
    const c = det.data?.course
    if (!c) { if (isNew) { setF(blank()); setQuiz([]) } return }
    setF({ title: c.title, category: c.category, mode: c.mode, level: c.level, hours: c.hours, startDate: c.startDate, endDate: c.endDate, deadline: c.deadline, location: c.location, capacity: c.capacity, teacherIds: c.teacherIds, summary: c.summary, intro: c.intro, chapters: c.chapters.map((x) => ({ key: ++seq, ...x })), notes: c.notes, status: c.status })
    setQuiz(c.quiz)
  }, [det.data, isNew])
  const up = <K extends keyof CourseForm>(k: K, v: CourseForm[K]) => { setF((p) => ({ ...p, [k]: v })); setErrs((e) => ({ ...e, [k]: '' })) }
  const TAB_OF: Record<string, string> = { title: 'base', category: 'base', mode: 'base', level: 'base', hours: 'base', startDate: 'base', endDate: 'base', deadline: 'base', location: 'base', capacity: 'base', teacherIds: 'base', status: 'base', summary: 'content', intro: 'content', chapters: 'content', notes: 'content' }
  const save = async (status?: string) => {
    const body = { ...f, status: status ?? f.status, chapters: f.chapters.map(({ title, mins }) => ({ title, mins })) }
    const r = courseSchema.safeParse(body)
    if (!r.success) { const m = issues(r.error); setErrs(m); const first = Object.keys(m)[0].split('.')[0]; setTab(TAB_OF[first] ?? 'base'); toast(Object.values(m)[0], true); return }
    setBusy(true)
    try {
      if (isNew) { const res = await api.post<{ id: number; message: string }>('/admin/courses', r.data); toast(res.message); nav(`/admin/courses/${res.id}`, { replace: true }) }
      else { const res = await api.put<{ message: string }>(`/admin/courses/${id}`, r.data); toast(res.message); setF((p) => ({ ...p, status: r.data.status })); void det.reload() }
    } catch (e) { if (e instanceof ApiError) { setErrs(e.fields); toast(e.message, true) } } finally { setBusy(false) }
  }
  const saveQuiz = async () => {
    const r = quizSchema.safeParse({ quiz })
    if (!r.success) { setErrs(issues(r.error)); toast(r.error.issues[0].message, true); return }
    setBusy(true)
    try { const res = await api.put<{ message: string }>(`/admin/courses/${id}/quiz`, r.data); toast(res.message); setErrs({}) } catch (e) { toast(e instanceof ApiError ? e.message : '儲存失敗', true) } finally { setBusy(false) }
  }
  if (det.error) return <ErrorBox msg={det.error} onRetry={det.reload} />
  if (!isNew && !det.data) return <Skel h={480} />
  const st = det.data?.stats
  const inp = (k: keyof CourseForm, p: Record<string, unknown> = {}) => <input className={`form-control${errs[k] ? ' is-invalid' : ''}`} value={f[k] as string} onChange={(e) => up(k, e.target.value as never)} {...p} />
  const tabs = [{ v: 'base', t: '基本資料', icon: 'sliders' }, { v: 'content', t: '課程內容', icon: 'file-lines' }, ...(isNew ? [] : [{ v: 'quiz', t: '測驗題目', icon: 'list-check', n: quiz.length }, { v: 'stats', t: '報名與成效', icon: 'chart-simple' }])]
  return (
    <>
      <Link to="/admin/courses" className="small d-inline-block mb-2"><I n="arrow-left" className="me-1" />課程列表</Link>
      <AHead title={isNew ? '新增課程' : f.title || '編輯課程'} en={isNew ? 'New Course' : 'Edit Course'} parent={['課程管理', '/admin/courses']} desc={isNew ? '先存成草稿，確認內容後再開放報名。' : `${det.data?.course.code}・最後更新 ${det.data?.course.updatedAt ? dt(det.data.course.updatedAt) : '—'}`}>
        {!isNew && <Link to={`/courses/${id}`} target="_blank" className="btn btn-light"><I n="arrow-up-right-from-square" />前台預覽</Link>}
        {tab !== 'quiz' && tab !== 'stats' && <><button className="btn btn-light" onClick={() => save('draft')} disabled={busy}><I n="floppy-disk" />存成草稿</button><button className="btn btn-primary" onClick={() => save(f.status === 'draft' ? 'published' : f.status)} disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : <I n="paper-plane" />}{f.status === 'draft' ? '儲存並開放報名' : '儲存變更'}</button></>}
      </AHead>
      <div className="mb-3"><SegTabs layout="cedit" value={tab} onChange={setTab} items={tabs} /></div>
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {tab === 'base' && (
            <div className="row g-4">
              <div className="col-xl-8"><div className="panel">
                <Field label="課程名稱" req error={errs.title}>{inp('title', { maxLength: 60, placeholder: '例如：網頁應用程式滲透測試入門' })}</Field>
                <div className="row gx-3">
                  <div className="col-md-4"><Field label="分類" req error={errs.category}><select className={`form-select${errs.category ? ' is-invalid' : ''}`} value={f.category} onChange={(e) => up('category', e.target.value)}><option value="">請選擇</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field></div>
                  <div className="col-md-4"><Field label="上課方式" req error={errs.mode}><select className="form-select" value={f.mode} onChange={(e) => up('mode', e.target.value)}>{Object.entries(MODES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field></div>
                  <div className="col-md-4"><Field label="難度" req><select className="form-select" value={f.level} onChange={(e) => up('level', e.target.value)}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></Field></div>
                  <div className="col-md-4"><Field label="開課日期" req error={errs.startDate}>{inp('startDate', { type: 'date' })}</Field></div>
                  <div className="col-md-4"><Field label="結訓日期" req error={errs.endDate}>{inp('endDate', { type: 'date', min: f.startDate })}</Field></div>
                  <div className="col-md-4"><Field label="報名截止" req error={errs.deadline}>{inp('deadline', { type: 'date', max: f.startDate })}</Field></div>
                  <div className="col-md-4"><Field label="時數（小時）" req error={errs.hours}>{inp('hours', { type: 'number', min: 1, max: 200 })}</Field></div>
                  <div className="col-md-4"><Field label="名額" req error={errs.capacity} hint={!isNew && st ? `目前正取 ${st.enroll.accepted} 人` : undefined}>{inp('capacity', { type: 'number', min: 5, max: 500 })}</Field></div>
                  <div className="col-md-4"><Field label="狀態" req><select className="form-select" value={f.status} onChange={(e) => up('status', e.target.value)}><option value="draft">草稿</option><option value="published">開放報名</option><option value="closed">已截止</option></select></Field></div>
                </div>
                <Field label="上課地點" req error={errs.location}>{inp('location', { maxLength: 60 })}</Field>
              </div></div>
              <div className="col-xl-4"><div className="panel">
                <div className="panel-hd"><h3><I n="chalkboard-user" />授課講師</h3><small className="text-secondary">{f.teacherIds.length}/4</small></div>
                {errs.teacherIds && <div className="alert alert-danger py-2 small">{errs.teacherIds}</div>}
                {teachers.data ? teachers.data.teachers.map((t) => {
                  const on = f.teacherIds.includes(t.id)
                  return <label key={t.id} className={`d-flex align-items-center gap-2 p-2 rounded-3 mb-1 ${on ? 'bg-teal-soft' : ''}`} style={{ cursor: 'pointer' }}><input type="checkbox" className="check" checked={on} disabled={!on && f.teacherIds.length >= 4} onChange={() => up('teacherIds', on ? f.teacherIds.filter((x) => x !== t.id) : [...f.teacherIds, t.id])} /><span className="min-w-0"><b className="small d-block">{t.name}</b><small className="text-secondary text-truncate d-block">{t.title}・{t.org}</small></span></label>
                }) : <Skel h={200} />}
              </div></div>
            </div>
          )}
          {tab === 'content' && (
            <div className="row g-4">
              <div className="col-xl-7"><div className="panel">
                <Field label="課程摘要" req error={errs.summary} hint={`${f.summary.length}/160・顯示在課程卡片上`}><textarea className={`form-control${errs.summary ? ' is-invalid' : ''}`} rows={2} maxLength={160} value={f.summary} onChange={(e) => up('summary', e.target.value)} /></Field>
                <Field label="課程簡介" req error={errs.intro} hint={`${f.intro.length}/3000`}><textarea className={`form-control${errs.intro ? ' is-invalid' : ''}`} rows={8} maxLength={3000} value={f.intro} onChange={(e) => up('intro', e.target.value)} /></Field>
                <Field label="注意事項" error={errs.notes} className="mb-0"><textarea className="form-control" rows={6} maxLength={2000} value={f.notes} onChange={(e) => up('notes', e.target.value)} /></Field>
              </div></div>
              <div className="col-xl-5"><div className="panel">
                <div className="panel-hd"><h3><I n="list-ol" />課程章節</h3><small className="text-secondary">拖曳排序・共 {f.chapters.reduce((a, c) => a + (Number(c.mins) || 0), 0)} 分鐘</small></div>
                {errs.chapters && <div className="alert alert-danger py-2 small">{errs.chapters}</div>}
                <Reorder.Group axis="y" values={f.chapters} onReorder={(v) => up('chapters', v)} className="list-unstyled m-0 d-grid gap-2">
                  {f.chapters.map((c, i) => (
                    <Reorder.Item key={c.key} value={c} className="d-flex align-items-start gap-2 p-2 rounded-3 border bg-white" whileDrag={{ scale: 1.02, boxShadow: '0 12px 30px -10px rgba(11,34,51,.3)' }}>
                      <span className="text-secondary pt-2" style={{ cursor: 'grab' }} aria-label="拖曳排序"><I n="grip-vertical" /></span>
                      <span className="num fw-bold text-teal pt-2" style={{ width: 22 }}>{i + 1}</span>
                      <div className="flex-grow-1 min-w-0"><input className={`form-control form-control-sm${errs[`chapters.${i}.title`] ? ' is-invalid' : ''}`} value={c.title} placeholder="章節名稱" onChange={(e) => up('chapters', f.chapters.map((x) => x.key === c.key ? { ...x, title: e.target.value } : x))} />{errs[`chapters.${i}.title`] && <div className="invalid-feedback d-block">{errs[`chapters.${i}.title`]}</div>}</div>
                      <div style={{ width: 84 }} className="flex-none"><div className="input-group input-group-sm"><input className="form-control" type="number" min={5} value={c.mins} onChange={(e) => up('chapters', f.chapters.map((x) => x.key === c.key ? { ...x, mins: e.target.value } : x))} aria-label="分鐘" /><span className="input-group-text px-1">分</span></div></div>
                      <button type="button" className="btn btn-sm btn-light flex-none" disabled={f.chapters.length <= 1} onClick={() => up('chapters', f.chapters.filter((x) => x.key !== c.key))} aria-label="刪除章節"><I n="xmark" /></button>
                    </Reorder.Item>
                  ))}
                </Reorder.Group>
                <button type="button" className="btn btn-soft w-100 mt-2" disabled={f.chapters.length >= 20} onClick={() => up('chapters', [...f.chapters, { key: ++seq, title: '', mins: 60 }])}><I n="plus" />新增章節</button>
              </div></div>
            </div>
          )}
          {tab === 'quiz' && (
            <>
              <div className="panel py-3 mb-3 d-flex flex-wrap align-items-center gap-3"><I n="circle-info" className="text-teal" /><span className="small flex-grow-1">學員 80 分及格，最多作答 3 次；題目與選項順序固定。點選選項左側的圓圈設定正確答案。</span><button className="btn btn-soft btn-sm" disabled={quiz.length >= 20} onClick={() => setQuiz([...quiz, { q: '', options: ['', '', '', ''], answer: 0 }])}><I n="plus" />新增題目</button><button className="btn btn-primary btn-sm" onClick={saveQuiz} disabled={busy}><I n="floppy-disk" />儲存題目</button></div>
              {quiz.map((x, i) => (
                <motion.div key={i} layout className="quiz-q">
                  <div className="d-flex align-items-center gap-2 mb-2"><span className="num fw-bold text-teal">Q{i + 1}</span><input className={`form-control${errs[`quiz.${i}.q`] ? ' is-invalid' : ''}`} value={x.q} placeholder="題目" onChange={(e) => setQuiz(quiz.map((y, k) => k === i ? { ...y, q: e.target.value } : y))} /><button className="btn btn-light btn-sm flex-none" disabled={quiz.length <= 3} onClick={() => setQuiz(quiz.filter((_, k) => k !== i))} aria-label="刪除題目"><I n="trash-can" /></button></div>
                  <div className="opts mt-0">{x.options.map((o, k) => (
                    <div key={k} className={`quiz-opt p-1 ps-2${x.answer === k ? ' right' : ''}`}>
                      <button type="button" className="lt border-0" onClick={() => setQuiz(quiz.map((y, j) => j === i ? { ...y, answer: k } : y))} aria-label={`設 ${'ABCD'[k]} 為正解`} title="設為正確答案">{x.answer === k ? <I n="check" /> : 'ABCD'[k]}</button>
                      <input className="form-control form-control-sm border-0 bg-transparent" value={o} placeholder={`選項 ${'ABCD'[k]}`} onChange={(e) => setQuiz(quiz.map((y, j) => j === i ? { ...y, options: y.options.map((p, m) => m === k ? e.target.value : p) } : y))} />
                    </div>
                  ))}</div>
                </motion.div>
              ))}
            </>
          )}
          {tab === 'stats' && st && (
            <>
              <div className="row g-3 mb-4">
                {(['pending', 'accepted', 'waitlist', 'rejected', 'cancelled'] as EnrollStatus[]).map((s) => <div key={s} className="col-6 col-md"><Link to={`/admin/enrollments?course=${id}&status=${s}`} className="kpi"><div className="k">{ENROLL_STATUS[s].label}</div><div className="v">{st.enroll[s]}<small>人</small></div></Link></div>)}
              </div>
              <div className="row g-4">
                <div className="col-lg-5"><div className="panel h-100">
                  <div className="panel-hd"><h3><I n="graduation-cap" />學習成效</h3></div>
                  <div className="d-flex flex-wrap justify-content-around gap-3 text-center">
                    <div><Ring value={st.enroll.accepted ? (st.completed / st.enroll.accepted) * 100 : 0} size={92} stroke={8} sub="結業率" /><div className="small text-secondary mt-1">{st.completed}/{st.enroll.accepted} 人</div></div>
                    {st.progressAvg != null && <div><Ring value={st.progressAvg} size={92} stroke={8} sub="平均進度" /><div className="small text-secondary mt-1">線上章節</div></div>}
                    <div><Ring value={st.quizAvg ?? 0} size={92} stroke={8} label={st.quizAvg ?? '—'} sub="測驗平均" /><div className="small text-secondary mt-1">及格 {st.quizPass}/{st.quizTaken}</div></div>
                  </div>
                </div></div>
                <div className="col-lg-7"><div className="panel h-100">
                  <div className="panel-hd"><h3><I n="star" />問卷滿意度</h3><small className="text-secondary">{st.surveyCount} 份</small></div>
                  {st.surveyCount === 0 ? <Empty icon="star" title="還沒有學員填寫問卷" /> : SURVEY.map((s) => { const v = st.surveyAvg[s.k] ?? 0; return <div key={s.k} className="mb-2"><div className="d-flex justify-content-between small mb-1"><span>{s.q}</span><b className="num">{v.toFixed(1)}</b></div><Fill v={v / 5} /></div> })}
                  {st.comments.length > 0 && <div className="mt-3">{st.comments.slice(0, 4).map((c, i) => <div key={i} className="p-2 px-3 rounded-3 bg-light small mb-2"><I n="quote-left" className="text-teal me-2" />{c}</div>)}</div>}
                </div></div>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </>
  )
}

/* ================================================================ 最新消息 */
interface ANews { id: number; category: string; title: string; summary: string; pinned: boolean; status: string; views: number; publishedAt: string }
type NewsForm = { id?: number; title: string; category: string; summary: string; body: string; pinned: boolean; status: string; publishedAt: string }
export function NewsAdmin() {
  useTitle('最新消息管理')
  const toast = useToast()
  const { q, page, set, clear, active, key } = useQueryState(['status', 'q', 'category'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<Paged<ANews> & { counts: Record<string, number> }>('/admin/news', { ...q, page }), [key])
  const [edit, setEdit] = useState<NewsForm | null>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [del, setDel] = useState<ANews | null>(null)
  const open = async (x?: ANews) => {
    setErrs({})
    if (!x) { setEdit({ title: '', category: '', summary: '', body: '', pinned: false, status: 'draft', publishedAt: today() }); return }
    try { const r = await api.get<{ news: NewsForm }>(`/admin/news/${x.id}`); setEdit({ ...r.news, publishedAt: r.news.publishedAt.slice(0, 10) }) } catch (e) { toast(e instanceof ApiError ? e.message : '載入失敗', true) }
  }
  const save = async () => {
    if (!edit) return
    const r = newsSchema.safeParse(edit)
    if (!r.success) { setErrs(issues(r.error)); return }
    setBusy(true)
    try { const res = edit.id ? await api.put<{ message?: string }>(`/admin/news/${edit.id}`, r.data) : await api.post<{ message?: string }>('/admin/news', r.data); toast(res.message ?? '已儲存'); setEdit(null); void reload() }
    catch (e) { if (e instanceof ApiError) { setErrs(e.fields); toast(e.message, true) } } finally { setBusy(false) }
  }
  const pin = async (x: ANews) => { try { const r = await api.patch<{ message: string }>(`/admin/news/${x.id}/pin`); toast(r.message); void reload() } catch (e) { toast(e instanceof ApiError ? e.message : '操作失敗', true) } }
  const remove = async () => { if (!del) return; setBusy(true); try { const r = await api.del<{ message?: string }>(`/admin/news/${del.id}`); toast(r.message ?? '已刪除'); setDel(null); void reload() } catch (e) { toast(e instanceof ApiError ? e.message : '刪除失敗', true) } finally { setBusy(false) } }
  const e = edit
  const upd = (k: keyof NewsForm, v: string | boolean) => { setEdit((p) => p && { ...p, [k]: v }); setErrs((x) => ({ ...x, [k]: '' })) }
  return (
    <>
      <AHead title="最新消息" desc="發布公告、招生與活動資訊；置頂消息會顯示在首頁最醒目的位置。"><button className="btn btn-primary" onClick={() => open()}><I n="plus" />新增消息</button></AHead>
      <div className="mb-3"><SegTabs layout="anews" value={q.status} onChange={(v) => set({ status: v })} items={[{ v: '', t: '全部', n: data?.counts[''] }, { v: 'published', t: '已發布', n: data?.counts.published ?? 0 }, { v: 'draft', t: '草稿', n: data?.counts.draft ?? 0 }]} /></div>
      <div className="filter-bar mb-3"><SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="標題或摘要" /><FSelect label="分類" value={q.category} onChange={(v) => set({ category: v })} options={[...NEWS_CATEGORIES]} /></div>
      <div className="mb-3"><Found total={data?.total ?? 0} active={active} onClear={clear} unit="則" /></div>
      <TableBox loading={loading} error={error} empty={!data?.data.length} onRetry={reload} onClear={clear} emptyIcon="newspaper">
        <table className="dtable stack">
          <thead><tr><th>標題</th><th>分類</th><th>發布日期</th><th className="r">瀏覽</th><th>狀態</th><th className="r">操作</th></tr></thead>
          <tbody>{data?.data.map((x) => (
            <tr key={x.id}>
              <td className="main"><span className="t1">{x.pinned && <I n="thumbtack" className="text-warning me-2" />}{x.title}</span><span className="t2 text-truncate d-block" style={{ maxWidth: 420 }}>{x.summary}</span></td>
              <td data-label="分類"><span className="badge badge-soft-teal">{x.category}</span></td>
              <td data-label="發布日期" className="mono small">{ymd(x.publishedAt)}</td>
              <td data-label="瀏覽" className="r num">{fmt(x.views)}</td>
              <td className="st"><span className={`badge ${x.status === 'published' ? 'badge-soft-success' : 'badge-soft-amber'}`}>{x.status === 'published' ? '已發布' : '草稿'}</span></td>
              <td className="act r text-nowrap">
                <button className="btn btn-sm btn-soft" onClick={() => open(x)}><I n="pen" />編輯</button>
                <button className={`btn btn-sm ms-1 ${x.pinned ? 'btn-warning' : 'btn-light'}`} onClick={() => pin(x)} title={x.pinned ? '取消置頂' : '置頂'}><I n="thumbtack" /><span className="d-md-none">{x.pinned ? '取消置頂' : '置頂'}</span></button>
                <button className="btn btn-sm btn-outline-danger ms-1" onClick={() => setDel(x)} title="刪除"><I n="trash-can" /><span className="d-md-none">刪除</span></button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </TableBox>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} unit="則" />}
      <Drawer open={!!e} onClose={() => !busy && setEdit(null)} title={e?.id ? '編輯消息' : '新增消息'} foot={<><button className="btn btn-light" onClick={() => setEdit(null)} disabled={busy}>取消</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}{e?.status === 'published' ? '儲存並發布' : '儲存草稿'}</button></>}>
        {e && <>
          <Field label="標題" req error={errs.title}><input className={`form-control${errs.title ? ' is-invalid' : ''}`} value={e.title} maxLength={80} onChange={(v) => upd('title', v.target.value)} /></Field>
          <div className="row gx-3">
            <div className="col-6"><Field label="分類" req error={errs.category}><select className={`form-select${errs.category ? ' is-invalid' : ''}`} value={e.category} onChange={(v) => upd('category', v.target.value)}><option value="">請選擇</option>{NEWS_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field></div>
            <div className="col-6"><Field label="發布日期" req error={errs.publishedAt}><input type="date" className="form-control" value={e.publishedAt} onChange={(v) => upd('publishedAt', v.target.value)} /></Field></div>
          </div>
          <Field label="摘要" req error={errs.summary} hint={`${e.summary.length}/200`}><textarea className={`form-control${errs.summary ? ' is-invalid' : ''}`} rows={2} maxLength={200} value={e.summary} onChange={(v) => upd('summary', v.target.value)} /></Field>
          <Field label="內文" req error={errs.body} hint={`${e.body.length}/6000`}><textarea className={`form-control${errs.body ? ' is-invalid' : ''}`} rows={10} maxLength={6000} value={e.body} onChange={(v) => upd('body', v.target.value)} /></Field>
          <div className="d-flex flex-wrap gap-4">
            <div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="np" checked={e.pinned} onChange={(v) => upd('pinned', v.target.checked)} /><label className="form-check-label" htmlFor="np">置頂</label></div>
            <div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="ns" checked={e.status === 'published'} onChange={(v) => upd('status', v.target.checked ? 'published' : 'draft')} /><label className="form-check-label" htmlFor="ns">立即發布</label></div>
          </div>
        </>}
      </Drawer>
      <Confirm open={!!del} onClose={() => setDel(null)} onOk={remove} busy={busy} title="刪除這則消息？" ok="刪除" icon="trash-can" text={<>「<b className="text-ink">{del?.title}</b>」刪除後無法復原。</>} />
    </>
  )
}

/* ================================================================ 常見問題（拖曳排序） */
interface AFaq { id: number; category: string; q: string; a: string; sort: number }
export function FaqAdmin() {
  useTitle('常見問題管理')
  const toast = useToast()
  const [cat, setCat] = useState('')
  const [kw, setKw] = useState('')
  const { data, error, reload, setData } = useFetch(() => api.get<{ faqs: AFaq[]; counts: Record<string, number> }>('/admin/faqs'), [])
  const [edit, setEdit] = useState<Partial<AFaq> | null>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [del, setDel] = useState<AFaq | null>(null)
  const [dirty, setDirty] = useState(false)
  const list = useMemo(() => (data?.faqs ?? []).filter((f) => (!cat || f.category === cat) && (!kw || (f.q + f.a).includes(kw))), [data, cat, kw])
  const canSort = !kw
  const reorder = (v: AFaq[]) => { if (!data) return; const others = data.faqs.filter((f) => !v.includes(f)); setData({ ...data, faqs: cat ? [...data.faqs.filter((f) => f.category !== cat), ...v].sort((a, b) => (a.category === cat && b.category === cat ? v.indexOf(a) - v.indexOf(b) : 0)) : [...v, ...others] }); setDirty(true) }
  const saveSort = async () => { if (!data) return; setBusy(true); try { const r = await api.put<{ message: string }>('/admin/faqs/sort', { ids: data.faqs.map((f) => f.id) }); toast(r.message); setDirty(false) } catch (e) { toast(e instanceof ApiError ? e.message : '儲存失敗', true) } finally { setBusy(false) } }
  const save = async () => {
    if (!edit) return
    const r = faqSchema.safeParse(edit)
    if (!r.success) { setErrs(issues(r.error)); return }
    setBusy(true)
    try { const res = edit.id ? await api.put<{ message: string }>(`/admin/faqs/${edit.id}`, r.data) : await api.post<{ message: string }>('/admin/faqs', r.data); toast(res.message); setEdit(null); void reload() }
    catch (e) { if (e instanceof ApiError) { setErrs(e.fields); toast(e.message, true) } } finally { setBusy(false) }
  }
  const remove = async () => { if (!del) return; setBusy(true); try { const r = await api.del<{ message: string }>(`/admin/faqs/${del.id}`); toast(r.message); setDel(null); void reload() } catch (e) { toast(e instanceof ApiError ? e.message : '刪除失敗', true) } finally { setBusy(false) } }
  return (
    <>
      <AHead title="常見問題" desc="拖曳調整前台顯示順序，調整後記得按「儲存排序」。"><button className="btn btn-primary" onClick={() => { setErrs({}); setEdit({ category: cat || '', q: '', a: '' }) }}><I n="plus" />新增問題</button></AHead>
      <div className="mb-3"><SegTabs layout="afaq" value={cat} onChange={setCat} items={[{ v: '', t: '全部', n: data?.faqs.length }, ...FAQ_CATEGORIES.map((c) => ({ v: c, t: c, n: data?.counts[c] ?? 0 }))]} /></div>
      <div className="filter-bar mb-3"><SearchBox value={kw} onSearch={setKw} placeholder="問題或回答內容" /></div>
      <AnimatePresence>{dirty && <motion.div className="sel-bar mt-0 mb-3" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><I n="arrows-up-down" /><span className="me-auto">排序已變更，尚未儲存</span><button className="btn btn-sm btn-outline-light" onClick={() => { setDirty(false); void reload() }}>還原</button><button className="btn btn-sm btn-glow" onClick={saveSort} disabled={busy}>儲存排序</button></motion.div>}</AnimatePresence>
      {error ? <ErrorBox msg={error} onRetry={reload} /> : !data ? <Skel h={300} /> : list.length === 0 ? <div className="panel"><Empty icon="circle-question" title="沒有符合條件的問題" /></div> : (
        <Reorder.Group axis="y" values={list} onReorder={reorder} className="list-unstyled m-0 d-grid gap-2">
          {list.map((f) => (
            <Reorder.Item key={f.id} value={f} dragListener={canSort} className="panel p-3 d-flex align-items-start gap-3" style={{ marginTop: 0 }} whileDrag={{ scale: 1.01, boxShadow: '0 18px 40px -16px rgba(11,34,51,.35)' }}>
              <span className="text-secondary pt-1" style={{ cursor: canSort ? 'grab' : 'default', opacity: canSort ? 1 : 0.3 }} title={canSort ? '拖曳排序' : '搜尋時無法排序'}><I n="grip-vertical" /></span>
              <div className="flex-grow-1 min-w-0"><div className="d-flex flex-wrap align-items-center gap-2 mb-1"><span className="badge badge-soft-teal">{f.category}</span><b>{f.q}</b></div><p className="small text-secondary mb-0" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{f.a}</p></div>
              <div className="d-flex gap-1 flex-none"><button className="btn btn-sm btn-soft" onClick={() => { setErrs({}); setEdit(f) }} aria-label="編輯"><I n="pen" /></button><button className="btn btn-sm btn-outline-danger" onClick={() => setDel(f)} aria-label="刪除"><I n="trash-can" /></button></div>
            </Reorder.Item>
          ))}
        </Reorder.Group>
      )}
      <Modal open={!!edit} onClose={() => !busy && setEdit(null)} size="lg">
        {edit && <>
          <h3 className="mb-3">{edit.id ? '編輯問題' : '新增問題'}</h3>
          <Field label="分類" req error={errs.category}><select className={`form-select${errs.category ? ' is-invalid' : ''}`} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}><option value="">請選擇</option>{FAQ_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="問題" req error={errs.q}><input className={`form-control${errs.q ? ' is-invalid' : ''}`} maxLength={120} value={edit.q} onChange={(e) => setEdit({ ...edit, q: e.target.value })} /></Field>
          <Field label="回答" req error={errs.a} hint={`${edit.a?.length ?? 0}/2000`}><textarea className={`form-control${errs.a ? ' is-invalid' : ''}`} rows={6} maxLength={2000} value={edit.a} onChange={(e) => setEdit({ ...edit, a: e.target.value })} /></Field>
          <div className="mdl-foot"><button className="btn btn-light" onClick={() => setEdit(null)} disabled={busy}>取消</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}儲存</button></div>
        </>}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} onOk={remove} busy={busy} title="刪除這個問題？" ok="刪除" icon="trash-can" text={del?.q} />
    </>
  )
}

/* ================================================================ 聯絡訊息 */
interface Msg { id: number; name: string; email: string; phone: string; topic: string; content: string; status: 'new' | 'replied'; reply: string | null; replier: string | null; createdAt: string; repliedAt: string | null }
export function Messages() {
  useTitle('聯絡訊息')
  const toast = useToast()
  const [sp] = useSearchParams()
  const { q, page, set, clear, active, key } = useQueryState(['status', 'q', 'topic'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<Paged<Msg> & { counts: Record<string, number> }>('/admin/messages', { ...q, page }), [key])
  const [open, setOpen] = useState<Msg | null>(null)
  const [reply, setReply] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { const id = Number(sp.get('open')); if (id && data) { const m = data.data.find((x) => x.id === id); if (m) { setOpen(m); setReply('') } } }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    if (!open) return
    const r = replySchema.safeParse({ reply })
    if (!r.success) { setErr(r.error.issues[0].message); return }
    setBusy(true)
    try { const res = await api.post<{ message: string }>(`/admin/messages/${open.id}/reply`, r.data); toast(res.message); setOpen(null); setReply(''); void reload() } catch (e) { setErr(e instanceof ApiError ? e.message : '送出失敗') } finally { setBusy(false) }
  }
  const TPL = ['您好，感謝您的來信！', '關於您詢問的課程，報名截止前都可以在學員專區取消，名額會自動遞補給備取學員。', '如有其他問題，歡迎隨時與我們聯絡。']
  return (
    <>
      <AHead title="聯絡訊息" desc="前台「聯絡我們」送出的留言；回覆後會寄信通知對方。" />
      <div className="mb-3"><SegTabs layout="amsg" value={q.status} onChange={(v) => set({ status: v })} items={[{ v: '', t: '全部', n: data?.counts[''] }, { v: 'new', t: '待回覆', n: data?.counts.new ?? 0 }, { v: 'replied', t: '已回覆', n: data?.counts.replied ?? 0 }]} /></div>
      <div className="filter-bar mb-3"><SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="姓名、信箱或內容" /><FSelect label="類型" value={q.topic} onChange={(v) => set({ topic: v })} options={[...MESSAGE_TOPICS]} /></div>
      <div className="mb-3"><Found total={data?.total ?? 0} active={active} onClear={clear} unit="則" /></div>
      {error ? <ErrorBox msg={error} onRetry={reload} /> : loading && !data ? <Skel h={300} /> : !data?.data.length ? <div className="panel"><Empty icon="envelope-open" title="沒有符合條件的訊息"><button className="btn btn-soft" onClick={clear}>清除條件</button></Empty></div> : (
        <div className="d-grid gap-2" style={{ opacity: loading ? 0.5 : 1 }}>
          {data.data.map((m, i) => (
            <motion.button key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="panel p-3 text-start d-flex gap-3 card-lift w-100" style={{ marginTop: 0, borderLeft: m.status === 'new' ? '4px solid var(--coral)' : undefined }} onClick={() => { setOpen(m); setReply(''); setErr('') }}>
              <span className="avatar flex-none">{initial(m.name)}</span>
              <div className="min-w-0 flex-grow-1">
                <div className="d-flex flex-wrap align-items-center gap-2"><b>{m.name}</b><span className="small text-secondary text-break">{m.email}</span><span className="badge badge-soft-teal">{m.topic}</span><span className="ms-auto small text-secondary">{ago(m.createdAt)}</span></div>
                <p className="small mb-0 mt-1 text-secondary" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{m.content}</p>
              </div>
              <span className="flex-none align-self-center"><Badge s={m.status} /></span>
            </motion.button>
          ))}
        </div>
      )}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} unit="則" />}
      <Drawer open={!!open} onClose={() => !busy && setOpen(null)} title={open ? `${open.name} 的留言` : ''} foot={open?.status === 'new' ? <><button className="btn btn-light" onClick={() => setOpen(null)} disabled={busy}>稍後再回</button><button className="btn btn-primary" onClick={send} disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : <I n="paper-plane" />}送出回覆</button></> : undefined}>
        {open && <>
          <div className="info-row"><span><I n="envelope" />信箱</span><span>{open.email}</span></div>
          {open.phone && <div className="info-row"><span><I n="phone" />電話</span><span>{open.phone}</span></div>}
          <div className="info-row"><span><I n="tag" />類型</span><span>{open.topic}</span></div>
          <div className="info-row"><span><I n="clock" />時間</span><span>{dt(open.createdAt)}</span></div>
          <div className="p-3 rounded-4 bg-light my-3" style={{ whiteSpace: 'pre-line' }}>{open.content}</div>
          {open.status === 'replied' ? (
            <div className="p-3 rounded-4 bg-teal-soft"><div className="small text-secondary mb-1"><I n="reply" className="me-1" />{open.replier} 於 {dt(open.repliedAt)} 回覆</div><div style={{ whiteSpace: 'pre-line' }}>{open.reply}</div></div>
          ) : <>
            <label className="form-label">回覆內容</label>
            <div className="d-flex flex-wrap gap-1 mb-2">{TPL.map((t) => <button key={t} type="button" className="btn btn-sm btn-light" onClick={() => { setReply((r) => (r ? `${r}\n${t}` : t)); setErr('') }}>＋{t.slice(0, 8)}…</button>)}</div>
            <textarea className={`form-control${err ? ' is-invalid' : ''}`} rows={7} maxLength={800} value={reply} onChange={(e) => { setReply(e.target.value); setErr('') }} placeholder="輸入回覆內容，會以 Email 寄給對方" />
            {err ? <div className="invalid-feedback d-block">{err}</div> : <div className="form-text text-end">{reply.length}/800</div>}
          </>}
        </>}
      </Drawer>
    </>
  )
}
export type { Mode, Category }
