// 學員專區：報名、報名紀錄與取消、線上課程（章節進度、測驗、問卷）、實體課程簽到、學習歷程與證書
import { Router, type Request } from 'express'
import { enrollSchema, lessonSchema, PASS_SCORE, quizSubmitSchema, surveySchema } from '@cta/shared'
import { exec, json, pool, q, tx, type Row } from '../db/pool'
import { badRequest, conflict, HttpError, notFound } from '../lib/errors'
import { requireRole } from '../middleware/auth'
import { body } from '../middleware/validate'
import { courseState, iso, like, today, ymd } from '../services/util'
import { paged } from './site'

export const studentRouter = Router()
studentRouter.use(requireRole('student'))
const uid = (req: Request) => req.user!.id
const str = (v: unknown, max = 40) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const MAX_ACTIVE = 5

/** 上課日：開課到結訓之間的每一天（最多 8 天） */
export const sessionDays = (c: Row) => {
  const out: string[] = []
  const s = new Date(ymd(c.start_date) + 'T00:00:00Z'), e = new Date(ymd(c.end_date) + 'T00:00:00Z')
  for (let d = s; d <= e && out.length < 8; d = new Date(d.getTime() + 86400e3)) out.push(d.toISOString().slice(0, 10))
  return out
}
/** 完成條件：線上＝章節全看完＋測驗及格；實體＝全勤；混成＝兩者都要；最後都要填問卷 */
export function requirement(c: Row, e: Row) {
  const chapters = json<unknown[]>(c.chapters, []).length
  const done = json<number[]>(e.lessons_done, []).length
  const days = sessionDays(c), att = json<string[]>(e.attendance, [])
  const needLessons = c.mode !== 'onsite', needAttend = c.mode !== 'online'
  const lessonsOk = !needLessons || done >= chapters
  const attendOk = !needAttend || days.every((d) => att.includes(d))
  const quizOk = Number(e.quiz_score ?? 0) >= PASS_SCORE
  const surveyOk = !!e.survey
  return { chapters, done, days, att, needLessons, needAttend, lessonsOk, attendOk, quizOk, surveyOk, all: lessonsOk && attendOk && quizOk && surveyOk }
}
async function finishIfDone(c: Row, e: Row) {
  const r = requirement(c, e)
  if (r.all && !e.completed_at) await exec(pool, 'UPDATE enrollments SET completed_at = ? WHERE id = ?', [new Date(), e.id])
  return r.all
}
async function myEnrollment(req: Request, id: number) {
  const [e] = await q(pool, `SELECT e.*, c.title, c.code, c.mode, c.category, c.hours, c.chapters, c.quiz, c.start_date, c.end_date, c.location, c.cover, c.teacher_ids
    FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.id = ? AND e.user_id = ?`, [id, uid(req)])
  if (!e) throw notFound('找不到這筆報名資料')
  return e
}

/* ------------------------------------------------------------ 報名 */
studentRouter.post('/courses/:id/enroll', async (req, res) => {
  const d = body(req, enrollSchema)
  const S = req.sandbox!.id, cid = Number(req.params.id)
  const r = await tx(async (conn) => {
    const [c] = await q(conn, `SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('accepted', 'pending')) AS taken FROM courses c WHERE c.sandbox_id = ? AND c.id = ? FOR UPDATE`, [S, cid])
    if (!c || c.status === 'draft') throw notFound('找不到這門課程')
    const st = courseState(c)
    if (st === 'closed' || st === 'ended') throw conflict('這門課程已經截止報名')
    const [{ n }] = await q(conn, "SELECT COUNT(*) AS n FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? AND e.status IN ('pending', 'accepted') AND e.completed_at IS NULL AND c.end_date >= ?", [uid(req), today()])
    if (Number(n) >= MAX_ACTIVE) throw conflict(`同一時間最多可報名 ${MAX_ACTIVE} 門進行中的課程`)
    const [e] = await q(conn, 'SELECT id, status FROM enrollments WHERE course_id = ? AND user_id = ? FOR UPDATE', [cid, uid(req)])
    const status = st === 'full' ? 'waitlist' : 'pending'
    const note = st === 'full' ? '名額已滿，列為備取，有人取消時依序遞補' : null
    if (e) {
      if (!['cancelled', 'rejected'].includes(e.status as string)) throw conflict('您已經報名過這門課程')
      await exec(conn, "UPDATE enrollments SET status = ?, motive = ?, note = ?, created_at = ?, decided_at = NULL, lessons_done = '[]', attendance = '[]', progress = 0, quiz_score = NULL, quiz_tries = 0, survey = NULL, completed_at = NULL WHERE id = ?", [status, d.motive, note, new Date(), e.id])
      return { id: e.id as number, status, title: c.title as string }
    }
    const ins = await exec(conn, "INSERT INTO enrollments (sandbox_id, course_id, user_id, status, motive, note, lessons_done, attendance) VALUES (?, ?, ?, ?, ?, ?, '[]', '[]')", [S, cid, uid(req), status, d.motive, note])
    return { id: ins.insertId, status, title: c.title as string }
  })
  res.status(201).json({ ...r, message: r.status === 'waitlist' ? '名額已滿，您已列入備取名單' : '報名完成，審核結果會以 Email 通知' })
})

/** 還不能取消的原因；可以取消就回傳 null。
 *  待審核、備取還沒有佔名額，隨時可以取消（線上課程開課後仍可報名）；正取只能在開課前取消。 */
function cancelBlock(status: string, startDate: string) {
  if (status === 'pending' || status === 'waitlist') return null
  if (status !== 'accepted') return '這筆報名無法取消'
  return startDate > today() ? null : '課程已開始，無法線上取消，請聯絡平台'
}

studentRouter.get('/me/enrollments', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1), per = 10
  const status = str(req.query.status, 10), kw = str(req.query.q), mode = str(req.query.mode, 8)
  const where = ['e.user_id = ?']; const p: unknown[] = [uid(req)]
  if (kw) { where.push('(c.title LIKE ? OR c.code LIKE ?)'); p.push(like(kw), like(kw)) }
  if (mode) { where.push('c.mode = ?'); p.push(mode) }
  const base = `FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE ${where.join(' AND ')}`
  const cnt = await q(pool, `SELECT e.status, COUNT(*) AS n ${base} GROUP BY e.status`, p)
  const counts: Record<string, number> = { '': 0 }
  for (const r of cnt) { counts[r.status as string] = Number(r.n); counts[''] += Number(r.n) }
  const sw = status ? ' AND e.status = ?' : ''; const ps = status ? [...p, status] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${sw}`, ps)
  const rows = await q(pool, `SELECT e.id, e.status, e.note, e.created_at, e.decided_at, e.completed_at, c.id AS course_id, c.title, c.code, c.mode, c.category, c.hours, c.start_date, c.end_date, c.deadline, c.status AS cstatus, c.teacher_ids
    ${base}${sw} ORDER BY e.created_at DESC LIMIT ? OFFSET ?`, [...ps, per, (page - 1) * per])
  const t = today()
  // 講師姓名在程式裡對照（TiDB 不支援在子查詢裡用 JSON_CONTAINS 下推）
  const tn = new Map((await q(pool, 'SELECT id, name FROM teachers WHERE sandbox_id = ?', [req.sandbox!.id])).map((x) => [Number(x.id), x.name as string]))
  res.json({
    ...paged(rows.map((r) => ({
      id: r.id, status: r.status, note: r.note, createdAt: iso(r.created_at), decidedAt: iso(r.decided_at), completed: !!r.completed_at,
      course: { id: r.course_id, title: r.title, code: r.code, mode: r.mode, category: r.category, hours: Number(r.hours), startDate: ymd(r.start_date), endDate: ymd(r.end_date), teachers: json<number[]>(r.teacher_ids, []).map((id) => tn.get(Number(id))).filter(Boolean).join('、') },
      // 已取消或未錄取的課程，報名期間內可以再次報名
      canCancel: cancelBlock(r.status as string, ymd(r.start_date)) === null,
      canReapply: ['cancelled', 'rejected'].includes(r.status as string) && r.cstatus === 'published' && ymd(r.deadline) >= t,
    })), Number(n), page, per),
    counts,
  })
})

studentRouter.post('/me/enrollments/:id/cancel', async (req, res) => {
  const e = await myEnrollment(req, Number(req.params.id))
  const block = cancelBlock(e.status as string, ymd(e.start_date))
  if (block) throw conflict(block)
  await exec(pool, "UPDATE enrollments SET status = 'cancelled', decided_at = ? WHERE id = ?", [new Date(), e.id])
  // 正取取消：第一位備取自動遞補
  let promoted = null
  if (e.status === 'accepted') {
    const [w] = await q(pool, "SELECT e.id, u.name FROM enrollments e JOIN users u ON u.id = e.user_id WHERE e.course_id = ? AND e.status = 'waitlist' ORDER BY e.created_at LIMIT 1", [e.course_id])
    if (w) { await exec(pool, "UPDATE enrollments SET status = 'accepted', note = '備取遞補為正取', decided_at = ? WHERE id = ?", [new Date(), w.id]); promoted = w.name }
  }
  res.json({ ok: true, message: `已取消「${e.title}」的報名${promoted ? '，名額由備取學員遞補' : ''}` })
})

/* ------------------------------------------------------------ 線上課程 */
const learnCard = (r: Row) => {
  const q2 = requirement(r, r)
  return {
    id: r.id, courseId: r.course_id, title: r.title, code: r.code, mode: r.mode, category: r.category, hours: Number(r.hours), cover: r.cover, startDate: ymd(r.start_date), endDate: ymd(r.end_date), location: r.location,
    chapters: q2.chapters, done: q2.done, progress: q2.chapters ? Math.round((q2.done / q2.chapters) * 100) : 0, days: q2.days, attendance: q2.att,
    quizScore: r.quiz_score == null ? null : Number(r.quiz_score), quizTries: Number(r.quiz_tries), survey: !!r.survey, completedAt: iso(r.completed_at),
    req: { lessons: q2.lessonsOk, attend: q2.attendOk, quiz: q2.quizOk, survey: q2.surveyOk, needLessons: q2.needLessons, needAttend: q2.needAttend },
  }
}
const LEARN_SQL = `SELECT e.*, c.title, c.code, c.mode, c.category, c.hours, c.chapters, c.start_date, c.end_date, c.location, c.cover FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? AND e.status = 'accepted'`

studentRouter.get('/me/learning', async (req, res) => {
  const kind = str(req.query.kind, 8) === 'onsite' ? 'onsite' : 'online'
  const rows = await q(pool, `${LEARN_SQL} AND c.mode ${kind === 'online' ? "<> 'onsite'" : "<> 'online'"} ORDER BY e.completed_at IS NOT NULL, c.start_date`, [uid(req)])
  res.json({ items: rows.map(learnCard) })
})

studentRouter.get('/me/learning/:id', async (req, res) => {
  const e = await myEnrollment(req, Number(req.params.id))
  if (e.status !== 'accepted') throw new HttpError(403, '錄取後才能進入上課', 'NOT_ACCEPTED')
  const ids = json<number[]>(e.teacher_ids, []).map(Number)
  const all = await q(pool, 'SELECT id, name, title FROM teachers WHERE sandbox_id = ?', [req.sandbox!.id])
  const teachers = ids.map((id) => all.find((t) => Number(t.id) === id)).filter(Boolean).map((t) => ({ name: t!.name, title: t!.title }))
  res.json({ item: learnCard(e), chapters: json(e.chapters, []), lessonsDone: json<number[]>(e.lessons_done, []), teachers, survey: e.survey ? json(e.survey, null) : null })
})

studentRouter.post('/me/learning/:id/lesson', async (req, res) => {
  const { index } = body(req, lessonSchema)
  const e = await myEnrollment(req, Number(req.params.id))
  if (e.status !== 'accepted' || e.mode === 'onsite') throw badRequest('這門課沒有線上章節')
  const chapters = json<unknown[]>(e.chapters, [])
  if (index >= chapters.length) throw badRequest('沒有這個章節')
  const done = new Set(json<number[]>(e.lessons_done, [])); done.add(index)
  const list = [...done].sort((a, b) => a - b)
  await exec(pool, 'UPDATE enrollments SET lessons_done = ?, progress = ? WHERE id = ?', [JSON.stringify(list), Math.round((list.length / chapters.length) * 100), e.id])
  const fin = await finishIfDone(e, { ...e, lessons_done: JSON.stringify(list) })
  res.json({ ok: true, done: list, completed: fin })
})

studentRouter.post('/me/learning/:id/checkin', async (req, res) => {
  const date = str(req.body?.date, 10)
  const e = await myEnrollment(req, Number(req.params.id))
  if (e.status !== 'accepted' || e.mode === 'online') throw badRequest('這門課沒有實體上課日')
  const days = sessionDays(e)
  if (!days.includes(date)) throw badRequest('這一天不是上課日')
  const att = new Set(json<string[]>(e.attendance, [])); att.add(date)
  const list = days.filter((d) => att.has(d))
  await exec(pool, 'UPDATE enrollments SET attendance = ? WHERE id = ?', [JSON.stringify(list), e.id])
  const fin = await finishIfDone(e, { ...e, attendance: JSON.stringify(list) })
  res.json({ ok: true, attendance: list, completed: fin, message: `已完成 ${date.slice(5).replace('-', '/')} 簽到` })
})

/** 測驗：沒看完章節（線上）不能考；最多 3 次，取最高分 */
studentRouter.get('/me/learning/:id/quiz', async (req, res) => {
  const e = await myEnrollment(req, Number(req.params.id))
  const r = requirement(e, e)
  const quiz = json<{ q: string; options: string[]; answer: number }[]>(e.quiz, [])
  res.json({ title: e.title, questions: quiz.map((x) => ({ q: x.q, options: x.options })), tries: Number(e.quiz_tries), best: e.quiz_score == null ? null : Number(e.quiz_score), locked: !r.lessonsOk, pass: PASS_SCORE })
})
studentRouter.post('/me/learning/:id/quiz', async (req, res) => {
  const { answers } = body(req, quizSubmitSchema)
  const e = await myEnrollment(req, Number(req.params.id))
  if (e.status !== 'accepted') throw new HttpError(403, '錄取後才能測驗', 'NOT_ACCEPTED')
  const r = requirement(e, e)
  if (!r.lessonsOk) throw conflict('請先看完所有章節再進行測驗')
  if (Number(e.quiz_tries) >= 3 && !r.quizOk) throw conflict('測驗次數已用完（3 次），請聯絡平台')
  const quiz = json<{ q: string; options: string[]; answer: number }[]>(e.quiz, [])
  if (answers.length !== quiz.length) throw badRequest('還有題目沒有作答')
  const correct = quiz.filter((x, i) => answers[i] === x.answer).length
  const score = Math.round((correct / quiz.length) * 100)
  const best = Math.max(score, Number(e.quiz_score ?? 0))
  await exec(pool, 'UPDATE enrollments SET quiz_score = ?, quiz_tries = quiz_tries + 1 WHERE id = ?', [best, e.id])
  const fin = await finishIfDone(e, { ...e, quiz_score: best })
  res.json({ score, best, correct, total: quiz.length, pass: score >= PASS_SCORE, tries: Number(e.quiz_tries) + 1, completed: fin, review: quiz.map((x, i) => ({ answer: x.answer, chosen: answers[i] })) })
})

studentRouter.post('/me/learning/:id/survey', async (req, res) => {
  const d = body(req, surveySchema)
  const e = await myEnrollment(req, Number(req.params.id))
  if (e.status !== 'accepted') throw new HttpError(403, '錄取後才能填寫問卷', 'NOT_ACCEPTED')
  if (e.survey) throw conflict('已經填寫過問卷了')
  const sv = JSON.stringify({ ...d, at: new Date().toISOString() })
  await exec(pool, 'UPDATE enrollments SET survey = ? WHERE id = ?', [sv, e.id])
  const fin = await finishIfDone(e, { ...e, survey: sv })
  res.json({ ok: true, completed: fin, message: fin ? '感謝填寫！課程已完成，可以到學習歷程下載證書' : '感謝您的回饋！' })
})

/* ------------------------------------------------------------ 學習歷程 */
studentRouter.get('/me/history', async (req, res) => {
  const rows = await q(pool, `${LEARN_SQL} ORDER BY COALESCE(e.completed_at, c.end_date) DESC`, [uid(req)])
  const items = rows.map(learnCard)
  const done = items.filter((x) => x.completedAt)
  const byCat: Record<string, number> = {}
  for (const x of done) byCat[x.category as string] = (byCat[x.category as string] ?? 0) + x.hours
  // 最近 12 個月（含這個月），一月看也有資料，不會整張歸零
  const now = new Date()
  const months = Array.from({ length: 12 }, (_, i) => {
    const at = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
    const hours = done.filter((x) => { const d = new Date(x.completedAt!); return d.getFullYear() === at.getFullYear() && d.getMonth() === at.getMonth() }).reduce((a, x) => a + x.hours, 0)
    return { month: at.getMonth() + 1, hours }
  })
  res.json({
    summary: { courses: done.length, hours: done.reduce((a, x) => a + x.hours, 0), inProgress: items.filter((x) => !x.completedAt).length, goal: 20, yearHours: months.reduce((a, m) => a + m.hours, 0) },
    byCategory: byCat, months, items,
  })
})

studentRouter.get('/me/certificates/:id', async (req, res) => {
  const e = await myEnrollment(req, Number(req.params.id))
  if (!e.completed_at) throw conflict('完成課程後才能下載證書')
  const [u] = await q(pool, 'SELECT name, org FROM users WHERE id = ?', [uid(req)])
  res.json({ certificate: { no: `CSA-${ymd(e.completed_at).replace(/-/g, '')}-${String(e.id).padStart(5, '0')}`, name: u.name, org: u.org, title: e.title, code: e.code, hours: Number(e.hours), category: e.category, startDate: ymd(e.start_date), endDate: ymd(e.end_date), completedAt: iso(e.completed_at), score: e.quiz_score } })
})
