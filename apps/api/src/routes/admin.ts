// 管理後台：營運總覽、課程（含測驗題目）、報名審核、學員、最新消息、常見問題、聯絡訊息、操作紀錄
// 所有清單都支援搜尋、篩選、分頁；所有寫入都只影響目前的示範沙盒，並寫一筆操作紀錄
import { randomBytes } from 'node:crypto'
import { Router, type Request } from 'express'
import {
  courseSchema, decideSchema, ENROLL_STATUS, faqSchema, faqSortSchema, newsSchema, quizSchema, replySchema, SURVEY, userStatusSchema,
} from '@cta/shared'
import { exec, json, pool, q, tx, type Row } from '../db/pool'
import { badRequest, conflict, notFound } from '../lib/errors'
import { requireRole } from '../middleware/auth'
import { body } from '../middleware/validate'
import { courseQuiz } from '../services/sandbox'
import { iso, like, today, ymd } from '../services/util'
import { log } from './auth'
import { COURSE_COLS, paged, teacherMap, toCard } from './site'
import { requirement } from './student'

/** 數量上限：示範資料限制較嚴（防濫用），站長的正式資料放寬 */
const cap = (req: Request, demo: number) => (req.sandbox?.permanent ? demo * 20 : demo)
const capMsg = (req: Request, what: string) => (req.sandbox?.permanent ? `${what}已達上限，請先刪除不需要的資料` : `示範環境的${what}已達上限，請先重設示範資料`)

export const adminRouter = Router()
adminRouter.use(requireRole('admin'))
const sbx = (req: Request) => req.sandbox!.id
const str = (v: unknown, max = 40) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const pg = (req: Request, per: number) => { const page = Math.max(1, Math.min(999, Number(req.query.page) || 1)); return { page, per, offset: (page - 1) * per } }
const RANGE: Record<string, () => Date> = { '7d': () => new Date(Date.now() - 7 * 86400e3), '30d': () => new Date(Date.now() - 30 * 86400e3), '90d': () => new Date(Date.now() - 90 * 86400e3) }
const countBy = (rows: Row[], key: string) => { const c: Record<string, number> = { '': 0 }; for (const r of rows) { c[r[key] as string] = Number(r.n); c[''] += Number(r.n) } return c }

/* ================================================================ 營運總覽 */
adminRouter.get('/overview', async (req, res) => {
  const S = sbx(req), t = today()
  const [k] = await q(pool, `SELECT
    (SELECT COUNT(*) FROM courses WHERE sandbox_id = ? AND status = 'published' AND deadline >= ?) AS openCourses,
    (SELECT COUNT(*) FROM enrollments WHERE sandbox_id = ? AND status = 'pending') AS pending,
    (SELECT COUNT(*) FROM enrollments WHERE sandbox_id = ? AND status = 'waitlist') AS waitlist,
    (SELECT COUNT(*) FROM enrollments WHERE sandbox_id = ? AND created_at >= ?) AS enroll30,
    (SELECT COUNT(*) FROM users WHERE sandbox_id = ? AND role = 'student') AS students,
    (SELECT COUNT(*) FROM users WHERE sandbox_id = ? AND role = 'student' AND created_at >= ?) AS newStudents,
    (SELECT COUNT(*) FROM messages WHERE sandbox_id = ? AND status = 'new') AS newMessages,
    (SELECT COUNT(*) FROM enrollments WHERE sandbox_id = ? AND completed_at IS NOT NULL) AS completed,
    (SELECT COUNT(*) FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.sandbox_id = ? AND e.status = 'accepted' AND c.end_date < ?) AS finishedAccepted`,
  [S, t, S, S, S, RANGE['30d'](), S, S, RANGE['30d'](), S, S, S, t])
  const since = new Date(Date.now() - 13 * 86400e3); since.setUTCHours(0, 0, 0, 0)
  const days = await q(pool, 'SELECT DATE(created_at) AS d, COUNT(*) AS n FROM enrollments WHERE sandbox_id = ? AND created_at >= ? GROUP BY DATE(created_at)', [S, since])
  const trend = Array.from({ length: 14 }, (_, i) => { const d = new Date(since.getTime() + i * 86400e3).toISOString().slice(0, 10); return { date: d, n: Number(days.find((x) => String(x.d).slice(0, 10) === d)?.n ?? 0) } })
  const cats = await q(pool, "SELECT c.category, COUNT(*) AS n FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.sandbox_id = ? AND e.status IN ('accepted', 'pending', 'waitlist') GROUP BY c.category", [S])
  const upcoming = await q(pool, `SELECT c.id, c.code, c.title, c.mode, c.start_date, c.deadline, c.capacity,
      (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'accepted') AS accepted,
      (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'pending') AS pending
    FROM courses c WHERE c.sandbox_id = ? AND c.status <> 'draft' AND c.start_date >= ? ORDER BY c.start_date LIMIT 5`, [S, t])
  const msgs = await q(pool, "SELECT id, name, topic, content, created_at FROM messages WHERE sandbox_id = ? AND status = 'new' ORDER BY created_at DESC LIMIT 4", [S])
  const sv = await q(pool, 'SELECT survey FROM enrollments WHERE sandbox_id = ? AND survey IS NOT NULL', [S])
  let sum = 0, cnt = 0
  for (const r of sv) { const s = json<{ ratings: Record<string, number> }>(r.survey, { ratings: {} }); for (const x of SURVEY) if (s.ratings[x.k]) { sum += s.ratings[x.k]; cnt++ } }
  res.json({
    kpi: { openCourses: Number(k.openCourses), pending: Number(k.pending), waitlist: Number(k.waitlist), enroll30: Number(k.enroll30), students: Number(k.students), newStudents: Number(k.newStudents), newMessages: Number(k.newMessages), completed: Number(k.completed), completionRate: Number(k.finishedAccepted) ? Math.round((Number(k.completed) / Number(k.finishedAccepted)) * 100) : 0, satisfaction: cnt ? Math.round((sum / cnt) * 10) / 10 : null },
    trend, categories: Object.fromEntries(cats.map((c) => [c.category, Number(c.n)])),
    upcoming: upcoming.map((c) => ({ id: c.id, code: c.code, title: c.title, mode: c.mode, startDate: ymd(c.start_date), deadline: ymd(c.deadline), capacity: c.capacity, accepted: Number(c.accepted), pending: Number(c.pending) })),
    messages: msgs.map((m) => ({ id: m.id, name: m.name, topic: m.topic, content: m.content, createdAt: iso(m.created_at) })),
  })
})

/* ================================================================ 講師（下拉選單用） */
adminRouter.get('/teachers', async (req, res) => {
  const rows = await q(pool, 'SELECT id, name, title, org FROM teachers WHERE sandbox_id = ? ORDER BY id', [sbx(req)])
  res.json({ teachers: rows })
})

/* ================================================================ 課程 */
adminRouter.get('/courses', async (req, res) => {
  const S = sbx(req), tm = await teacherMap(S)
  const { page, per, offset } = pg(req, 10)
  const kw = str(req.query.q), cat = str(req.query.category, 10), mode = str(req.query.mode, 8), status = str(req.query.status, 10), sort = str(req.query.sort, 8)
  const where = ['c.sandbox_id = ?']; const p: unknown[] = [S]
  if (kw) { where.push('(c.title LIKE ? OR c.code LIKE ?)'); p.push(like(kw), like(kw)) }
  if (cat) { where.push('c.category = ?'); p.push(cat) }
  if (mode) { where.push('c.mode = ?'); p.push(mode) }
  const base = `FROM courses c WHERE ${where.join(' AND ')}`
  const counts = countBy(await q(pool, `SELECT c.status, COUNT(*) AS n ${base} GROUP BY c.status`, p), 'status')
  const sw = status ? ' AND c.status = ?' : ''; const ps = status ? [...p, status] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${sw}`, ps)
  const order = sort === 'pending' ? 'pending DESC' : sort === 'fill' ? 'accepted / c.capacity DESC' : 'c.start_date DESC'
  const rows = await q(pool, `SELECT ${COURSE_COLS},
      (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'accepted') AS accepted,
      (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'pending') AS pending,
      (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'waitlist') AS waitlist
    ${base}${sw} ORDER BY ${order}, c.id DESC LIMIT ? OFFSET ?`, [...ps, per, offset])
  res.json({ ...paged(rows.map((c) => ({ ...toCard(c, tm), accepted: Number(c.accepted), pending: Number(c.pending), waitlist: Number(c.waitlist) })), Number(n), page, per), counts })
})

adminRouter.get('/courses/:id', async (req, res) => {
  const S = sbx(req), tm = await teacherMap(S)
  const [c] = await q(pool, `SELECT ${COURSE_COLS}, c.intro, c.chapters, c.notes, c.quiz, c.updated_at FROM courses c WHERE c.sandbox_id = ? AND c.id = ?`, [S, Number(req.params.id)])
  if (!c) throw notFound('找不到這門課程')
  const es = await q(pool, 'SELECT e.*, c.mode, c.chapters, c.start_date, c.end_date FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.course_id = ?', [c.id])
  const st: Record<string, number> = { pending: 0, accepted: 0, waitlist: 0, rejected: 0, cancelled: 0 }
  for (const e of es) st[e.status as string]++
  const acc = es.filter((e) => e.status === 'accepted')
  const scores = acc.filter((e) => e.quiz_score != null).map((e) => Number(e.quiz_score))
  const surveyAvg = Object.fromEntries(SURVEY.map((x) => { const v = acc.map((e) => json<{ ratings: Record<string, number> } | null>(e.survey, null)?.ratings?.[x.k]).filter((n): n is number => !!n); return [x.k, v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null] }))
  const comments = acc.map((e) => json<{ comment?: string } | null>(e.survey, null)?.comment).filter((s): s is string => !!s).slice(0, 5)
  res.json({
    course: { ...toCard(c, tm), teacherIds: json<number[]>(c.teacher_ids, []), intro: c.intro, chapters: json(c.chapters, []), notes: c.notes, quiz: json(c.quiz, []), updatedAt: iso(c.updated_at) },
    stats: {
      enroll: st, completed: acc.filter((e) => e.completed_at).length,
      progressAvg: acc.length && c.mode !== 'onsite' ? Math.round(acc.reduce((a, e) => a + requirement(e, e).done / Math.max(1, requirement(e, e).chapters), 0) / acc.length * 100) : null,
      quizAvg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null, quizPass: scores.filter((s) => s >= 80).length, quizTaken: scores.length,
      surveyAvg, surveyCount: acc.filter((e) => e.survey).length, comments,
    },
  })
})

const courseRow = (d: ReturnType<typeof courseSchema.parse>) => [d.title, d.category, d.mode, d.level, d.hours, d.startDate, d.endDate, d.deadline, d.location, d.capacity, JSON.stringify(d.teacherIds), d.summary, d.intro, JSON.stringify(d.chapters), d.notes, d.status]
async function checkTeachers(req: Request, ids: number[]) {
  const rows = await q(pool, `SELECT id FROM teachers WHERE sandbox_id = ? AND id IN (${ids.map(() => '?').join(',')})`, [sbx(req), ...ids])
  if (rows.length !== new Set(ids).size) throw badRequest('講師資料不正確', { teacherIds: '請重新選擇講師' })
}
adminRouter.post('/courses', async (req, res) => {
  const d = body(req, courseSchema)
  await checkTeachers(req, d.teacherIds)
  const S = sbx(req)
  const [{ n }] = await q(pool, 'SELECT COUNT(*) AS n FROM courses WHERE sandbox_id = ?', [S])
  if (Number(n) >= cap(req, 60)) throw conflict(capMsg(req, '課程數'))
  const prefix = { 職能訓練: 'G', 專業訓練: 'A', 證照訓練: 'C', 通識訓練: 'W' }[d.category]
  const code = `CS-${prefix}${String(500 + Number(n)).slice(-3)}`
  const r = await exec(pool, `INSERT INTO courses (sandbox_id, code, title, category, mode, level, hours, start_date, end_date, deadline, location, capacity, teacher_ids, summary, intro, chapters, notes, status, quiz, tags, cover)
    VALUES (?, ?, ${courseRow(d).map(() => '?').join(', ')}, ?, '[]', ?)`, [S, code, ...courseRow(d), JSON.stringify(courseQuiz({ 職能訓練: '治理', 專業訓練: '攻防', 證照訓練: '治理', 通識訓練: '意識' }[d.category], Number(n) + 3)), Number(n) % 8])
  await log(req, '新增課程', `${code} ${d.title}`, `${d.status === 'published' ? '開放報名' : d.status === 'draft' ? '草稿' : '已截止'}・名額 ${d.capacity}`)
  res.status(201).json({ id: r.insertId, code, message: `已新增課程 ${code}` })
})
adminRouter.put('/courses/:id', async (req, res) => {
  const d = body(req, courseSchema)
  await checkTeachers(req, d.teacherIds)
  const [c] = await q(pool, `SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'accepted') AS accepted FROM courses c WHERE c.sandbox_id = ? AND c.id = ?`, [sbx(req), Number(req.params.id)])
  if (!c) throw notFound('找不到這門課程')
  if (d.capacity < Number(c.accepted)) throw badRequest(`已有 ${c.accepted} 位正取學員，名額不能少於 ${c.accepted}`, { capacity: `至少 ${c.accepted} 人` })
  await exec(pool, 'UPDATE courses SET title = ?, category = ?, mode = ?, level = ?, hours = ?, start_date = ?, end_date = ?, deadline = ?, location = ?, capacity = ?, teacher_ids = ?, summary = ?, intro = ?, chapters = ?, notes = ?, status = ?, updated_at = ? WHERE id = ?', [...courseRow(d), new Date(), c.id])
  const ch: string[] = []
  if (d.title !== c.title) ch.push('名稱')
  if (d.capacity !== c.capacity) ch.push(`名額 ${c.capacity} → ${d.capacity}`)
  if (d.status !== c.status) ch.push(`狀態 → ${{ published: '開放報名', closed: '已截止', draft: '草稿' }[d.status]}`)
  if (d.deadline !== ymd(c.deadline)) ch.push(`截止日 → ${d.deadline}`)
  await log(req, '修改課程', `${c.code} ${d.title}`, ch.join('、') || '課程內容')
  res.json({ ok: true, message: '已儲存課程' })
})
adminRouter.put('/courses/:id/quiz', async (req, res) => {
  const { quiz } = body(req, quizSchema)
  const [c] = await q(pool, 'SELECT id, code, title FROM courses WHERE sandbox_id = ? AND id = ?', [sbx(req), Number(req.params.id)])
  if (!c) throw notFound('找不到這門課程')
  await exec(pool, 'UPDATE courses SET quiz = ?, updated_at = ? WHERE id = ?', [JSON.stringify(quiz), new Date(), c.id])
  await log(req, '修改測驗', `${c.code} ${c.title}`, `${quiz.length} 題`)
  res.json({ ok: true, message: `已儲存 ${quiz.length} 題測驗題目` })
})
adminRouter.post('/courses/:id/duplicate', async (req, res) => {
  const S = sbx(req)
  const [c] = await q(pool, 'SELECT * FROM courses WHERE sandbox_id = ? AND id = ?', [S, Number(req.params.id)])
  if (!c) throw notFound('找不到這門課程')
  const [{ n }] = await q(pool, 'SELECT COUNT(*) AS n FROM courses WHERE sandbox_id = ?', [S])
  if (Number(n) >= cap(req, 60)) throw conflict(capMsg(req, '課程數'))
  const code = `${String(c.code).slice(0, 4)}${String(500 + Number(n)).slice(-3)}`
  const r = await exec(pool, `INSERT INTO courses (sandbox_id, code, title, category, mode, level, hours, start_date, end_date, deadline, location, capacity, teacher_ids, summary, intro, chapters, notes, quiz, tags, cover, status)
    SELECT sandbox_id, ?, CONCAT(LEFT(title, 54), '（複製）'), category, mode, level, hours, start_date, end_date, deadline, location, capacity, teacher_ids, summary, intro, chapters, notes, quiz, tags, cover, 'draft' FROM courses WHERE id = ?`, [code, c.id])
  await log(req, '複製課程', `${c.code} → ${code}`, '建立草稿')
  res.status(201).json({ id: r.insertId, message: `已複製為草稿 ${code}` })
})
adminRouter.delete('/courses/:id', async (req, res) => {
  const [c] = await q(pool, "SELECT c.id, c.code, c.title, c.status, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS n FROM courses c WHERE c.sandbox_id = ? AND c.id = ?", [sbx(req), Number(req.params.id)])
  if (!c) throw notFound('找不到這門課程')
  if (c.status !== 'draft' || Number(c.n)) throw conflict('只有沒有報名資料的草稿可以刪除；其他課程請改為「已截止」')
  await exec(pool, 'DELETE FROM courses WHERE id = ?', [c.id])
  await log(req, '刪除課程', `${c.code} ${c.title}`, '草稿')
  res.json({ ok: true, message: '已刪除草稿' })
})

/* ================================================================ 報名審核 */
adminRouter.get('/enrollments', async (req, res) => {
  const S = sbx(req)
  const { page, per, offset } = pg(req, 12)
  const course = Number(req.query.course) || 0, status = str(req.query.status, 10), kw = str(req.query.q), orgType = str(req.query.orgType, 10), sort = str(req.query.sort, 8)
  const where = ['e.sandbox_id = ?']; const p: unknown[] = [S]
  if (course) { where.push('e.course_id = ?'); p.push(course) }
  if (kw) { where.push('(u.name LIKE ? OR u.email LIKE ? OR u.org LIKE ?)'); p.push(like(kw), like(kw), like(kw)) }
  if (orgType) { where.push('u.org_type = ?'); p.push(orgType) }
  const base = `FROM enrollments e JOIN users u ON u.id = e.user_id JOIN courses c ON c.id = e.course_id WHERE ${where.join(' AND ')}`
  const counts = countBy(await q(pool, `SELECT e.status, COUNT(*) AS n ${base} GROUP BY e.status`, p), 'status')
  const sw = status ? ' AND e.status = ?' : ''; const ps = status ? [...p, status] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${sw}`, ps)
  const order = sort === 'name' ? 'u.name' : sort === 'old' ? 'e.created_at' : "e.status = 'pending' DESC, e.created_at DESC"
  const rows = await q(pool, `SELECT e.id, e.status, e.motive, e.note, e.created_at, e.decided_at, e.completed_at, u.id AS uid, u.name, u.email, u.org, u.org_type, u.job_title, c.id AS cid, c.code, c.title, c.capacity,
      (SELECT COUNT(*) FROM enrollments x WHERE x.user_id = u.id AND x.completed_at IS NOT NULL) AS done
    ${base}${sw} ORDER BY ${order}, e.id DESC LIMIT ? OFFSET ?`, [...ps, per, offset])
  let capacity = null
  if (course) {
    const [c] = await q(pool, "SELECT c.capacity, c.title, c.code, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'accepted') AS accepted FROM courses c WHERE c.id = ? AND c.sandbox_id = ?", [course, S])
    if (c) capacity = { capacity: c.capacity, accepted: Number(c.accepted), title: c.title, code: c.code }
  }
  const cl = await q(pool, "SELECT c.id, c.code, c.title, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'pending') AS pending FROM courses c WHERE c.sandbox_id = ? AND c.status <> 'draft' ORDER BY c.start_date DESC", [S])
  res.json({
    ...paged(rows.map((r) => ({ id: r.id, status: r.status, motive: r.motive, note: r.note, createdAt: iso(r.created_at), decidedAt: iso(r.decided_at), completed: !!r.completed_at, student: { id: r.uid, name: r.name, email: r.email, org: r.org, orgType: r.org_type, jobTitle: r.job_title, done: Number(r.done) }, course: { id: r.cid, code: r.code, title: r.title } })), Number(n), page, per),
    counts, capacity, facets: { courses: cl.map((c) => ({ id: c.id, code: c.code, title: c.title, pending: Number(c.pending) })) },
  })
})
adminRouter.post('/enrollments/decide', async (req, res) => {
  const d = body(req, decideSchema)
  const S = sbx(req)
  const r = await tx(async (conn) => {
    const rows = await q(conn, `SELECT e.id, e.course_id, e.status, c.capacity, c.code, c.title FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.sandbox_id = ? AND e.id IN (${d.ids.map(() => '?').join(',')}) FOR UPDATE`, [S, ...d.ids])
    if (rows.length !== d.ids.length) throw badRequest('部分報名資料不存在，請重新整理')
    if (rows.some((x) => x.status === 'cancelled')) throw conflict('已取消的報名無法審核')
    // 正取不能超過名額
    if (d.status === 'accepted') {
      const byCourse = new Map<number, Row[]>()
      for (const x of rows) byCourse.set(x.course_id as number, [...(byCourse.get(x.course_id as number) ?? []), x])
      for (const [cid, list] of byCourse) {
        const [{ n }] = await q(conn, "SELECT COUNT(*) AS n FROM enrollments WHERE course_id = ? AND status = 'accepted'", [cid])
        const add = list.filter((x) => x.status !== 'accepted').length
        if (Number(n) + add > Number(list[0].capacity)) throw conflict(`「${list[0].title}」名額 ${list[0].capacity} 人，目前正取 ${n} 人，只能再錄取 ${Number(list[0].capacity) - Number(n)} 人`)
      }
    }
    await exec(conn, `UPDATE enrollments SET status = ?, note = ?, decided_at = ? WHERE id IN (${d.ids.map(() => '?').join(',')})`, [d.status, d.note || (d.status === 'waitlist' ? '名額已滿，列為備取' : null), d.status === 'pending' ? null : new Date(), ...d.ids])
    return rows
  })
  const label = ENROLL_STATUS[d.status].label
  const titles = [...new Set(r.map((x) => `${x.code} ${x.title}`))]
  await log(req, '審核報名', titles.length === 1 ? titles[0] : `${titles.length} 門課程`, `${d.ids.length} 人 → ${label}`)
  res.json({ ok: true, message: `已將 ${d.ids.length} 筆報名設為「${label}」，並寄出通知信（示範環境不會真的寄信）` })
})

/* ================================================================ 學員 */
adminRouter.get('/students', async (req, res) => {
  const S = sbx(req)
  const { page, per, offset } = pg(req, 12)
  const kw = str(req.query.q), status = str(req.query.status, 10), orgType = str(req.query.orgType, 10), verified = str(req.query.verified, 2), sort = str(req.query.sort, 8)
  const where = ["u.sandbox_id = ?", "u.role = 'student'"]; const p: unknown[] = [S]
  if (kw) { where.push('(u.name LIKE ? OR u.email LIKE ? OR u.org LIKE ? OR u.phone LIKE ?)'); p.push(like(kw), like(kw), like(kw), like(kw)) }
  if (orgType) { where.push('u.org_type = ?'); p.push(orgType) }
  if (verified === '1' || verified === '0') { where.push('u.verified = ?'); p.push(Number(verified)) }
  const base = `FROM users u WHERE ${where.join(' AND ')}`
  const counts = countBy(await q(pool, `SELECT u.status, COUNT(*) AS n ${base} GROUP BY u.status`, p), 'status')
  const sw = status ? ' AND u.status = ?' : ''; const ps = status ? [...p, status] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${sw}`, ps)
  const order = sort === 'hours' ? 'hours DESC' : sort === 'active' ? 'u.last_login_at IS NULL, u.last_login_at DESC' : sort === 'name' ? 'u.name' : 'u.created_at DESC'
  const rows = await q(pool, `SELECT u.*, (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id AND e.status IN ('pending', 'accepted', 'waitlist')) AS active,
      (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id AND e.completed_at IS NOT NULL) AS done,
      (SELECT COALESCE(SUM(c.hours), 0) FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = u.id AND e.completed_at IS NOT NULL) AS hours
    ${base}${sw} ORDER BY ${order}, u.id DESC LIMIT ? OFFSET ?`, [...ps, per, offset])
  res.json({ ...paged(rows.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, org: u.org, orgType: u.org_type, jobTitle: u.job_title, status: u.status, verified: !!u.verified, createdAt: iso(u.created_at), lastLoginAt: iso(u.last_login_at), active: Number(u.active), done: Number(u.done), hours: Number(u.hours) })), Number(n), page, per), counts })
})
adminRouter.get('/students/:id', async (req, res) => {
  const [u] = await q(pool, "SELECT * FROM users WHERE sandbox_id = ? AND id = ? AND role = 'student'", [sbx(req), Number(req.params.id)])
  if (!u) throw notFound('找不到這位學員')
  const es = await q(pool, 'SELECT e.*, c.title, c.code, c.mode, c.category, c.hours, c.chapters, c.start_date, c.end_date FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? ORDER BY e.created_at DESC', [u.id])
  res.json({
    student: { id: u.id, name: u.name, email: u.email, phone: u.phone, org: u.org, orgType: u.org_type, jobTitle: u.job_title, status: u.status, verified: !!u.verified, createdAt: iso(u.created_at), lastLoginAt: iso(u.last_login_at), locked: !!u.locked_until && new Date(iso(u.locked_until)!).getTime() > Date.now() },
    enrollments: es.map((e) => { const r = requirement(e, e); return { id: e.id, status: e.status, createdAt: iso(e.created_at), completedAt: iso(e.completed_at), quizScore: e.quiz_score == null ? null : Number(e.quiz_score), progress: r.chapters ? Math.round((r.done / r.chapters) * 100) : null, attend: r.needAttend ? `${r.att.length}/${r.days.length}` : null, course: { id: e.course_id, code: e.code, title: e.title, mode: e.mode, category: e.category, hours: Number(e.hours), startDate: ymd(e.start_date) } } }),
    hours: es.filter((e) => e.completed_at).reduce((a, e) => a + Number(e.hours), 0),
  })
})
adminRouter.patch('/students/:id/status', async (req, res) => {
  const d = body(req, userStatusSchema)
  const [u] = await q(pool, "SELECT id, name, status FROM users WHERE sandbox_id = ? AND id = ? AND role = 'student'", [sbx(req), Number(req.params.id)])
  if (!u) throw notFound('找不到這位學員')
  if (u.status === d.status) return res.json({ ok: true, message: '狀態沒有變更' })
  await exec(pool, 'UPDATE users SET status = ?, token_version = token_version + 1 WHERE id = ?', [d.status, u.id])
  await log(req, d.status === 'suspended' ? '停權' : '恢復帳號', u.name as string, d.reason || (d.status === 'suspended' ? '停權' : '恢復正常'))
  res.json({ ok: true, message: d.status === 'suspended' ? `已停權 ${u.name}，所有裝置會被登出` : `已恢復 ${u.name} 的帳號` })
})
adminRouter.post('/students/:id/reset', async (req, res) => {
  const [u] = await q(pool, "SELECT id, name, email FROM users WHERE sandbox_id = ? AND id = ? AND role = 'student'", [sbx(req), Number(req.params.id)])
  if (!u) throw notFound('找不到這位學員')
  await exec(pool, 'UPDATE users SET reset_token = ?, reset_expires = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?', [randomBytes(32).toString('base64url'), new Date(Date.now() + 30 * 60e3), u.id])
  await log(req, '寄送重設信', u.name as string, u.email as string)
  res.json({ ok: true, message: `已寄出重設密碼信給 ${u.email}（示範環境不會真的寄信）` })
})

/* ================================================================ 最新消息 */
adminRouter.get('/news', async (req, res) => {
  const S = sbx(req)
  const { page, per, offset } = pg(req, 10)
  const kw = str(req.query.q), cat = str(req.query.category, 8), status = str(req.query.status, 10)
  const where = ['sandbox_id = ?']; const p: unknown[] = [S]
  if (kw) { where.push('(title LIKE ? OR summary LIKE ?)'); p.push(like(kw), like(kw)) }
  if (cat) { where.push('category = ?'); p.push(cat) }
  const base = `FROM news WHERE ${where.join(' AND ')}`
  const counts = countBy(await q(pool, `SELECT status, COUNT(*) AS n ${base} GROUP BY status`, p), 'status')
  const sw = status ? ' AND status = ?' : ''; const ps = status ? [...p, status] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${sw}`, ps)
  const rows = await q(pool, `SELECT id, category, title, summary, pinned, status, views, published_at ${base}${sw} ORDER BY pinned DESC, published_at DESC LIMIT ? OFFSET ?`, [...ps, per, offset])
  res.json({ ...paged(rows.map((r) => ({ id: r.id, category: r.category, title: r.title, summary: r.summary, pinned: !!r.pinned, status: r.status, views: r.views, publishedAt: iso(r.published_at) })), Number(n), page, per), counts })
})
adminRouter.get('/news/:id', async (req, res) => {
  const [r] = await q(pool, 'SELECT * FROM news WHERE sandbox_id = ? AND id = ?', [sbx(req), Number(req.params.id)])
  if (!r) throw notFound('找不到這則消息')
  res.json({ news: { id: r.id, category: r.category, title: r.title, summary: r.summary, body: r.body, pinned: !!r.pinned, status: r.status, views: r.views, publishedAt: ymd(r.published_at) } })
})
const newsAt = (d: string) => new Date(d + 'T01:00:00Z')
adminRouter.post('/news', async (req, res) => {
  const d = body(req, newsSchema)
  const [{ n }] = await q(pool, 'SELECT COUNT(*) AS n FROM news WHERE sandbox_id = ?', [sbx(req)])
  if (Number(n) >= cap(req, 80)) throw conflict(capMsg(req, '消息數'))
  const r = await exec(pool, 'INSERT INTO news (sandbox_id, category, title, summary, body, pinned, status, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [sbx(req), d.category, d.title, d.summary, d.body, d.pinned ? 1 : 0, d.status, newsAt(d.publishedAt)])
  await log(req, d.status === 'published' ? '發布消息' : '新增草稿', d.title, `${d.category}${d.pinned ? '・置頂' : ''}`)
  res.status(201).json({ id: r.insertId, message: d.status === 'published' ? '已發布消息' : '已儲存草稿' })
})
adminRouter.put('/news/:id', async (req, res) => {
  const d = body(req, newsSchema)
  const [r] = await q(pool, 'SELECT id, status FROM news WHERE sandbox_id = ? AND id = ?', [sbx(req), Number(req.params.id)])
  if (!r) throw notFound('找不到這則消息')
  await exec(pool, 'UPDATE news SET category = ?, title = ?, summary = ?, body = ?, pinned = ?, status = ?, published_at = ? WHERE id = ?', [d.category, d.title, d.summary, d.body, d.pinned ? 1 : 0, d.status, newsAt(d.publishedAt), r.id])
  await log(req, r.status !== d.status && d.status === 'published' ? '發布消息' : '修改消息', d.title, d.status === 'published' ? '已發布' : '草稿')
  res.json({ ok: true, message: '已儲存消息' })
})
adminRouter.patch('/news/:id/pin', async (req, res) => {
  const [r] = await q(pool, 'SELECT id, title, pinned FROM news WHERE sandbox_id = ? AND id = ?', [sbx(req), Number(req.params.id)])
  if (!r) throw notFound('找不到這則消息')
  await exec(pool, 'UPDATE news SET pinned = ? WHERE id = ?', [r.pinned ? 0 : 1, r.id])
  await log(req, r.pinned ? '取消置頂' : '置頂消息', r.title as string, '')
  res.json({ ok: true, pinned: !r.pinned, message: r.pinned ? '已取消置頂' : '已置頂' })
})
adminRouter.delete('/news/:id', async (req, res) => {
  const [r] = await q(pool, 'SELECT id, title FROM news WHERE sandbox_id = ? AND id = ?', [sbx(req), Number(req.params.id)])
  if (!r) throw notFound('找不到這則消息')
  await exec(pool, 'DELETE FROM news WHERE id = ?', [r.id])
  await log(req, '刪除消息', r.title as string, '')
  res.json({ ok: true, message: '已刪除消息' })
})

/* ================================================================ 常見問題 */
adminRouter.get('/faqs', async (req, res) => {
  const kw = str(req.query.q), cat = str(req.query.category, 8)
  const where = ['sandbox_id = ?']; const p: unknown[] = [sbx(req)]
  if (kw) { where.push('(q LIKE ? OR a LIKE ?)'); p.push(like(kw), like(kw)) }
  if (cat) { where.push('category = ?'); p.push(cat) }
  const rows = await q(pool, `SELECT id, category, q, a, sort FROM faqs WHERE ${where.join(' AND ')} ORDER BY sort, id`, p)
  const counts = countBy(await q(pool, 'SELECT category, COUNT(*) AS n FROM faqs WHERE sandbox_id = ? GROUP BY category', [sbx(req)]), 'category')
  res.json({ faqs: rows, counts })
})
adminRouter.post('/faqs', async (req, res) => {
  const d = body(req, faqSchema)
  const [{ n, m }] = await q(pool, 'SELECT COUNT(*) AS n, COALESCE(MAX(sort), 0) AS m FROM faqs WHERE sandbox_id = ?', [sbx(req)])
  if (Number(n) >= cap(req, 60)) throw conflict(capMsg(req, '常見問題數'))
  const r = await exec(pool, 'INSERT INTO faqs (sandbox_id, category, q, a, sort) VALUES (?, ?, ?, ?, ?)', [sbx(req), d.category, d.q, d.a, Number(m) + 1])
  await log(req, '新增常見問題', d.q, d.category)
  res.status(201).json({ id: r.insertId, message: '已新增常見問題' })
})
adminRouter.put('/faqs/sort', async (req, res) => {
  const { ids } = body(req, faqSortSchema)
  await tx(async (conn) => { for (const [i, id] of ids.entries()) await exec(conn, 'UPDATE faqs SET sort = ? WHERE id = ? AND sandbox_id = ?', [i + 1, id, sbx(req)]) })
  await log(req, '調整排序', '常見問題', `${ids.length} 則`)
  res.json({ ok: true, message: '已更新排序' })
})
adminRouter.put('/faqs/:id', async (req, res) => {
  const d = body(req, faqSchema)
  const r = await exec(pool, 'UPDATE faqs SET category = ?, q = ?, a = ? WHERE sandbox_id = ? AND id = ?', [d.category, d.q, d.a, sbx(req), Number(req.params.id)])
  if (!r.affectedRows) throw notFound('找不到這則常見問題')
  await log(req, '修改常見問題', d.q, d.category)
  res.json({ ok: true, message: '已儲存' })
})
adminRouter.delete('/faqs/:id', async (req, res) => {
  const [f] = await q(pool, 'SELECT id, q FROM faqs WHERE sandbox_id = ? AND id = ?', [sbx(req), Number(req.params.id)])
  if (!f) throw notFound('找不到這則常見問題')
  await exec(pool, 'DELETE FROM faqs WHERE id = ?', [f.id])
  await log(req, '刪除常見問題', f.q as string, '')
  res.json({ ok: true, message: '已刪除' })
})

/* ================================================================ 聯絡訊息 */
adminRouter.get('/messages', async (req, res) => {
  const S = sbx(req)
  const { page, per, offset } = pg(req, 10)
  const kw = str(req.query.q), topic = str(req.query.topic, 10), status = str(req.query.status, 10)
  const where = ['m.sandbox_id = ?']; const p: unknown[] = [S]
  if (kw) { where.push('(m.name LIKE ? OR m.email LIKE ? OR m.content LIKE ?)'); p.push(like(kw), like(kw), like(kw)) }
  if (topic) { where.push('m.topic = ?'); p.push(topic) }
  const base = `FROM messages m WHERE ${where.join(' AND ')}`
  const counts = countBy(await q(pool, `SELECT m.status, COUNT(*) AS n ${base} GROUP BY m.status`, p), 'status')
  const sw = status ? ' AND m.status = ?' : ''; const ps = status ? [...p, status] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${sw}`, ps)
  const rows = await q(pool, `SELECT m.*, u.name AS replier ${base.replace('WHERE', 'LEFT JOIN users u ON u.id = m.replied_by WHERE')}${sw} ORDER BY m.status = 'new' DESC, m.created_at DESC LIMIT ? OFFSET ?`, [...ps, per, offset])
  res.json({ ...paged(rows.map((m) => ({ id: m.id, name: m.name, email: m.email, phone: m.phone, topic: m.topic, content: m.content, status: m.status, reply: m.reply, replier: m.replier, createdAt: iso(m.created_at), repliedAt: iso(m.replied_at) })), Number(n), page, per), counts })
})
adminRouter.post('/messages/:id/reply', async (req, res) => {
  const { reply } = body(req, replySchema)
  const [m] = await q(pool, 'SELECT id, name, topic FROM messages WHERE sandbox_id = ? AND id = ?', [sbx(req), Number(req.params.id)])
  if (!m) throw notFound('找不到這則訊息')
  await exec(pool, "UPDATE messages SET reply = ?, status = 'replied', replied_by = ?, replied_at = ? WHERE id = ?", [reply, req.user!.id, new Date(), m.id])
  await log(req, '回覆訊息', m.name as string, m.topic as string)
  res.json({ ok: true, message: `已回覆 ${m.name}（示範環境不會真的寄信）` })
})

/* ================================================================ 操作紀錄 */
adminRouter.get('/logs', async (req, res) => {
  const S = sbx(req)
  const { page, per, offset } = pg(req, 15)
  const action = str(req.query.action, 16), kw = str(req.query.q), range = str(req.query.range, 6)
  const where = ['l.sandbox_id = ?']; const p: unknown[] = [S]
  if (action) { where.push('l.action = ?'); p.push(action) }
  if (kw) { where.push('(l.target LIKE ? OR l.detail LIKE ?)'); p.push(like(kw), like(kw)) }
  if (RANGE[range]) { where.push('l.created_at >= ?'); p.push(RANGE[range]()) }
  const W = `FROM admin_logs l LEFT JOIN users u ON u.id = l.user_id WHERE ${where.join(' AND ')}`
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${W}`, p)
  const rows = await q(pool, `SELECT l.*, u.name ${W} ORDER BY l.created_at DESC, l.id DESC LIMIT ? OFFSET ?`, [...p, per, offset])
  const acts = await q(pool, 'SELECT DISTINCT action FROM admin_logs WHERE sandbox_id = ? ORDER BY action', [S])
  res.json({ ...paged(rows.map((l) => ({ id: l.id, action: l.action, target: l.target, detail: l.detail, actor: l.name, createdAt: iso(l.created_at) })), Number(n), page, per), facets: { actions: acts.map((a) => a.action) } })
})

