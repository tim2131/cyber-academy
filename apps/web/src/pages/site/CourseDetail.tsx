import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { CATEGORY_INFO, MODES, ENROLL_STATUS, type EnrollStatus } from '@cta/shared'
import { api, ApiError } from '../../lib/api'
import { useFetch, useTitle } from '../../lib/hooks'
import { useSession } from '../../lib/session'
import { range, ymd, daysLeft } from '../../lib/format'
import { I, Words, Reveal, SegTabs, Skel, ErrorBox, Modal, Fill, StatusBadge, useToast } from '../../components/ui'
import { PageHead, Sheet } from '../../components/layout'
import { Cover, CourseCard, STATE, MODE_ICON, type CourseCardT } from '../../components/course'

interface Teacher { id: number; name: string; title: string; org: string; expertise: string; bio: string; certs: string[]; tone: number }
interface DetailRes {
  course: CourseCardT & { intro: string; chapters: { title: string; mins: number }[]; notes: string }
  teachers: Teacher[]; related: CourseCardT[]
  mine: { id: number; status: EnrollStatus; note: string | null; createdAt: string } | null
}
const TABS = [{ v: 'intro', t: '課程簡介', icon: 'circle-info' }, { v: 'chapters', t: '課程章節', icon: 'list-ol' }, { v: 'teachers', t: '師資介紹', icon: 'chalkboard-user' }, { v: 'notes', t: '注意事項', icon: 'triangle-exclamation' }]

export default function CourseDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { me } = useSession()
  const { data, error, reload } = useFetch(() => api.get<DetailRes>(`/courses/${id}`), [id, me?.email])
  const [tab, setTab] = useState('intro')
  const [open, setOpen] = useState(false)
  const [motive, setMotive] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<{ status: EnrollStatus; message: string } | null>(null)
  useTitle(data?.course.title ?? '課程專區')
  const [sp, setSp] = useSearchParams()
  useEffect(() => { if (data && sp.get('enroll') === '1') { setSp({}, { replace: true }); startEnroll() } }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Sheet><PageHead title="課程專區" crumbs={[['課程專區', '/courses']]} /><div className="container-xl section-sm"><ErrorBox msg={error} onRetry={reload} /></div></Sheet>
  const c = data?.course
  const minutes = c?.chapters.reduce((s, x) => s + x.mins, 0) ?? 0
  const canEnroll = c && (c.state === 'open' || c.state === 'full') && (!data?.mine || ['cancelled', 'rejected'].includes(data.mine.status))

  function startEnroll() {
    if (!me) { nav(`/login?next=${encodeURIComponent(`/courses/${id}`)}&role=student`); return }
    if (me.role !== 'student') { toast('管理者帳號無法報名課程，請改用學員帳號', true); return }
    setErr(''); setAgree(false); setMotive(''); setDone(null); setOpen(true)
  }
  const submit = async () => {
    if (!agree) { setErr('請確認已閱讀注意事項'); return }
    setBusy(true); setErr('')
    try {
      const r = await api.post<{ status: EnrollStatus; message: string }>(`/courses/${id}/enroll`, { motive, agree })
      setDone(r); void reload()
    } catch (e) { setErr(e instanceof ApiError ? e.message : '報名失敗，請稍後再試') }
    finally { setBusy(false) }
  }

  return (
    <Sheet>
      <PageHead eyebrow="Course Section" title="課程專區" crumbs={[['課程專區', '/courses'], [c?.category ?? '…', c ? `/courses?category=${encodeURIComponent(c.category)}` : undefined], ['課程內容']]} />
      {c && <div className="mb-3">
        <div className="d-flex flex-wrap gap-2 mb-2">
          <span className="tag-cyan">{c.category}</span><span className="tag-cyan">{MODES[c.mode]}</span><span className={`badge ${STATE[c.state].c}`}>{STATE[c.state].t}</span>
          {c.tags.map((t) => <span key={t} className="badge badge-soft-secondary">#{t}</span>)}
        </div>
        <div className="small text-secondary d-flex flex-wrap gap-3 mb-2"><span>課程時數：{c.hours} 小時</span><span>上課地點：{c.location}</span><span>上課日期：{range(c.startDate, c.endDate)}</span><span className="mono">{c.code}</span></div>
        <h2 className="h3 fw-bold text-ink mb-1"><Words>{c.title}</Words></h2>
        <p className="text-secondary mb-0">{c.summary}</p>
      </div>}
      <section className="section-sm">
        <div className="container-xl">
          <div className="row g-4">
            <div className="col-lg-8 order-2 order-lg-1">
              <div className="course-tabs"><SegTabs layout="detail" value={tab} onChange={setTab} items={TABS} /></div>
              {!c ? <div className="panel"><Skel h={200} /></div> : (
                <AnimatePresence mode="wait">
                  <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                    {tab === 'intro' && <div className="panel">
                      <div className="rounded-4 overflow-hidden mb-4" style={{ height: 220 }}><Cover cat={c.category} seed={c.cover} code={c.code} big /></div>
                      <div className="prose">{c.intro}</div>
                      <div className="row g-3 mt-3">
                        {[['clock', `${c.hours} 小時`, '課程時數'], ['list-ol', `${c.chapters.length} 個章節`, '課程結構'], ['users', `${c.capacity} 人`, '招收名額'], [CATEGORY_INFO[c.category].icon, c.category, '課程分類']].map(([ic, v, k]) => (
                          <div key={k} className="col-6 col-md-3"><div className="p-3 rounded-4 bg-teal-soft h-100"><I n={ic} className="text-teal" /><div className="fw-bold text-ink mt-2">{v}</div><small className="text-secondary">{k}</small></div></div>
                        ))}
                      </div>
                    </div>}
                    {tab === 'chapters' && <div className="panel">
                      <div className="panel-hd"><h2><I n="list-ol" />共 {c.chapters.length} 章，約 {Math.round(minutes / 60 * 10) / 10} 小時</h2></div>
                      {c.chapters.map(({ title: t, mins: m }, i) => (
                        <Reveal key={i} delay={i * 0.04} y={10} className="chapter"><span className="no">{String(i + 1).padStart(2, '0')}</span><div className="flex-grow-1 min-w-0"><b className="d-block">{t}</b><small className="text-secondary">{c.mode === 'online' ? '線上影音' : c.mode === 'onsite' ? '實體授課' : i % 2 ? '實體授課' : '線上影音'}</small></div><span className="mono small text-secondary flex-none"><I n="clock" className="me-1" />{m} 分</span></Reveal>
                      ))}
                    </div>}
                    {tab === 'teachers' && <div className="row g-3">{data!.teachers.map((t) => (
                      <div key={t.id} className="col-12"><div className="teacher">
                        <div className={`pic tone${t.tone % 4}`}>{t.name.slice(0, 1)}</div>
                        <div className="min-w-0"><div className="d-flex flex-wrap align-items-center gap-2"><h3 className="h5 mb-0">{t.name}</h3><span className="badge badge-soft-teal">{t.title}</span></div>
                          <div className="small text-secondary mt-1"><I n="building" className="me-1" />{t.org}</div><p className="small mt-2 mb-2">{t.bio}</p>
                          <div className="small"><b className="text-teal me-1">專長</b>{t.expertise}</div><div>{t.certs.map((x) => <span key={x} className="cert-chip">{x}</span>)}</div></div>
                      </div></div>
                    ))}</div>}
                    {tab === 'notes' && <div className="panel"><div className="alert alert-warning d-flex gap-2"><I n="circle-exclamation" className="mt-1" /><span>報名前請詳閱以下注意事項，送出報名即表示同意。</span></div><div className="prose">{c.notes}</div></div>}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
            <aside className="col-lg-4 order-1 order-lg-2">
              <div className="panel sticky-aside">
                {!c ? <Skel h={320} /> : <>
                  {c.state === 'open' && daysLeft(c.deadline) <= 14 && daysLeft(c.deadline) >= 0 && <div className="alert alert-danger py-2 small d-flex align-items-center gap-2"><I n="hourglass-half" />距離報名截止剩 <b>{daysLeft(c.deadline)}</b> 天</div>}
                  <div className="info-row"><span><I n="calendar" />上課日期</span><span>{range(c.startDate, c.endDate)}</span></div>
                  <div className="info-row"><span><I n="calendar-xmark" />報名截止</span><span>{ymd(c.deadline)}</span></div>
                  <div className="info-row"><span><I n={MODE_ICON[c.mode]} />上課方式</span><span>{MODES[c.mode]}</span></div>
                  <div className="info-row"><span><I n="location-dot" />地點</span><span>{c.location}</span></div>
                  <div className="info-row"><span><I n="chalkboard-user" />講師</span><span>{c.teachers.map((t) => t.name).join('、')}</span></div>
                  <div className="my-3">
                    <div className="d-flex justify-content-between small mb-1"><span className="text-secondary">已報名 / 名額</span><b className="num">{c.taken} / {c.capacity}</b></div>
                    <Fill v={c.capacity ? c.taken / c.capacity : 0} hot={c.taken / c.capacity >= 0.85} />
                  </div>
                  {data?.mine && !['cancelled', 'rejected'].includes(data.mine.status) ? (
                    <div className="p-3 rounded-4 bg-teal-soft">
                      <div className="d-flex align-items-center justify-content-between mb-1"><b>你的報名狀態</b><StatusBadge s={data.mine.status} /></div>
                      <small className="text-secondary d-block mb-2">報名時間 {ymd(data.mine.createdAt)}{data.mine.note ? `・${data.mine.note}` : ''}</small>
                      <Link to="/my/enrollments" className="btn btn-primary w-100"><I n="clipboard-list" />前往我的報名</Link>
                    </div>
                  ) : canEnroll ? (
                    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="btn btn-glow btn-lg w-100" onClick={startEnroll}><I n={c.state === 'full' ? 'user-clock' : 'pen-to-square'} />{c.state === 'full' ? '登記備取' : data?.mine ? '重新報名' : '立即報名'}</motion.button>
                  ) : <button className="btn btn-light btn-lg w-100" disabled><I n="ban" />已截止報名</button>}
                  {!me && canEnroll && <p className="small text-secondary text-center mt-2 mb-0">報名前需先<Link to={`/login?next=${encodeURIComponent(`/courses/${id}`)}&role=student`}>登入學員帳號</Link></p>}
                </>}
              </div>
            </aside>
          </div>
          {data && data.related.length > 0 && (
            <div className="mt-5">
              <h2 className="h4 mb-3">同分類的其他課程</h2>
              <div className="row g-4">{data.related.map((r) => <div key={r.id} className="col-md-6 col-lg-4"><CourseCard c={r} /></div>)}</div>
            </div>
          )}
        </div>
      </section>

      <Modal open={open} onClose={() => !busy && setOpen(false)}>
        {done ? (
          <div className="ok-card p-0">
            <motion.div className="ic" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 16 }} style={done.status === 'waitlist' ? { background: 'rgba(28,143,181,.12)', color: '#1C8FB5' } : undefined}><I n={done.status === 'waitlist' ? 'user-clock' : 'circle-check'} /></motion.div>
            <h3>{done.status === 'waitlist' ? '已列入備取名單' : '報名完成'}</h3>
            <p className="text-secondary">{done.message}。目前狀態：<b>{ENROLL_STATUS[done.status].label}</b></p>
            <div className="mdl-foot justify-content-center"><button className="btn btn-light" onClick={() => setOpen(false)}>留在本頁</button><Link to="/my/enrollments" className="btn btn-primary">查看我的報名</Link></div>
          </div>
        ) : c && (
          <>
            <div className="ic-top" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}><I n="pen-to-square" /></div>
            <h3>{c.state === 'full' ? '登記備取' : '確認報名'}</h3>
            <p className="text-secondary small mb-3">{c.title}・{range(c.startDate, c.endDate)}</p>
            {c.state === 'full' && <div className="alert alert-info small py-2"><I n="circle-info" className="me-1" />名額已滿，送出後會列入備取，有人取消時依序遞補。</div>}
            <label className="form-label">報名動機<span className="text-secondary fw-normal ms-1">（選填）</span></label>
            <textarea className="form-control" rows={3} maxLength={200} value={motive} onChange={(e) => setMotive(e.target.value)} placeholder="例如：學校明年要導入 ISO 27001，想先了解稽核流程" />
            <div className="form-text text-end">{motive.length}/200</div>
            <div className="form-check mt-2"><input className="form-check-input" type="checkbox" id="agree" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErr('') }} /><label className="form-check-label small" htmlFor="agree">我已閱讀並同意<button type="button" className="btn btn-link p-0 align-baseline small" onClick={() => { setOpen(false); setTab('notes') }}>注意事項</button></label></div>
            {err && <div className="alert alert-danger small py-2 mt-3 mb-0">{err}</div>}
            <div className="mdl-foot"><button className="btn btn-light" onClick={() => setOpen(false)} disabled={busy}>取消</button><button className="btn btn-primary" onClick={submit} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}送出報名</button></div>
          </>
        )}
      </Modal>
    </Sheet>
  )
}
