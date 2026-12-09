// 前台（不用登入）：首頁、課程專區、最新消息、常見問題、中心團隊、聯絡我們
import { Router, type Request } from 'express'
import { messageSchema, SURVEY, CATEGORIES } from '@cta/shared'
import { exec, json, pool, q, type Row } from '../db/pool'
import { notFound } from '../lib/errors'
import { body } from '../middleware/validate'
import { courseState, iso, like, ymd } from '../services/util'

export const siteRouter = Router()
const sbx = (req: Request) => req.sandbox!.id
const str = (v: unknown, max = 40) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const pg = (req: Request, per: number) => { const page = Math.max(1, Math.min(999, Number(req.query.page) || 1)); return { page, per, offset: (page - 1) * per } }
export const paged = <T>(rows: T[], total: number, page: number, per: number) => ({ data: rows, total, page: Math.min(page, Math.max(1, Math.ceil(total / per))), pages: Math.max(1, Math.ceil(total / per)), per })

/** 課程卡片需要的欄位（含報名人數與講師） */
export const COURSE_COLS = `c.id, c.code, c.title, c.category, c.mode, c.level, c.hours, c.start_date, c.end_date, c.deadline, c.location, c.capacity, c.summary, c.tags, c.cover, c.status, c.teacher_ids,
  (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('accepted', 'pending')) AS taken`
export async function teacherMap(S: string) {
  const ts = await q(pool, 'SELECT id, name, title, org, tone FROM teachers WHERE sandbox_id = ?', [S])
  return new Map(ts.map((t) => [t.id as number, { id: t.id as number, name: t.name as string, title: t.title as string, org: t.org as string, tone: t.tone as number }]))
}
export const toCard = (c: Row, tm: Map<number, { id: number; name: string; title: string; org: string; tone: number }>) => ({
  id: c.id, code: c.code, title: c.title, category: c.category, mode: c.mode, level: c.level, hours: Number(c.hours), startDate: ymd(c.start_date), endDate: ymd(c.end_date),
  deadline: ymd(c.deadline), location: c.location, capacity: c.capacity, taken: Number(c.taken ?? 0), summary: c.summary, tags: json<string[]>(c.tags, []), cover: c.cover,
  status: c.status, state: courseState(c), teachers: json<number[]>(c.teacher_ids, []).map((id) => tm.get(id)).filter(Boolean),
})

/** 平台統計：全部由資料庫即時計算（這個示範環境裡的真實資料），沒有寫死的數字 */
async function siteStats(S: ReturnType<typeof sbx>) {
  const [k] = await q(pool, `SELECT
    (SELECT COUNT(*) FROM courses WHERE sandbox_id = ? AND status <> 'draft') AS courses,
    (SELECT COUNT(*) FROM teachers WHERE sandbox_id = ?) AS teachers,
    (SELECT COUNT(DISTINCT e.user_id) FROM enrollments e WHERE e.sandbox_id = ? AND e.status <> 'cancelled') AS learners,
    (SELECT COUNT(*) FROM enrollments e WHERE e.sandbox_id = ? AND e.status <> 'cancelled') AS enrollments,
    (SELECT COUNT(*) FROM enrollments e WHERE e.sandbox_id = ? AND e.completed_at IS NOT NULL) AS completed,
    (SELECT COALESCE(SUM(c.hours), 0) FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.sandbox_id = ? AND e.completed_at IS NOT NULL) AS hours,
    (SELECT COUNT(DISTINCT u.org) FROM users u WHERE u.sandbox_id = ? AND u.role = 'student') AS orgs`, [S, S, S, S, S, S, S])
  const sv = await q(pool, 'SELECT survey FROM enrollments WHERE sandbox_id = ? AND survey IS NOT NULL', [S])
  let sum = 0, cnt = 0
  for (const r of sv) { const x = json<{ ratings: Record<string, number> }>(r.survey, { ratings: {} }); for (const it of SURVEY) if (x.ratings?.[it.k]) { sum += x.ratings[it.k]; cnt++ } }
  return {
    courses: Number(k.courses), teachers: Number(k.teachers), learners: Number(k.learners), enrollments: Number(k.enrollments),
    completed: Number(k.completed), hours: Number(k.hours), orgs: Number(k.orgs),
    satisfaction: cnt ? Math.round((sum / cnt) * 10) / 10 : 0, surveys: sv.length,
  }
}

siteRouter.get('/stats', async (req, res) => {
  const S = sbx(req)
  const rows = await q(pool, "SELECT category, COUNT(*) AS n, ROUND(AVG(hours)) AS avg_hours, SUM(hours) AS total_hours FROM courses WHERE sandbox_id = ? AND status <> 'draft' GROUP BY category", [S])
  res.json({
    stats: await siteStats(S),
    byCategory: CATEGORIES.map((c) => { const r = rows.find((x) => x.category === c); return { category: c, courses: Number(r?.n ?? 0), avgHours: Number(r?.avg_hours ?? 0), totalHours: Number(r?.total_hours ?? 0) } }),
  })
})

siteRouter.get('/home', async (req, res) => {
  const S = sbx(req), tm = await teacherMap(S)
  const open = await q(pool, `SELECT ${COURSE_COLS} FROM courses c WHERE c.sandbox_id = ? AND c.status = 'published' AND c.deadline >= CURDATE() ORDER BY c.deadline LIMIT 6`, [S])
  const news = await q(pool, "SELECT id, category, title, summary, pinned, published_at FROM news WHERE sandbox_id = ? AND status = 'published' AND published_at <= NOW() ORDER BY pinned DESC, published_at DESC LIMIT 6", [S])
  const stats = await siteStats(S)
  const cats = await q(pool, "SELECT category, COUNT(*) AS n FROM courses WHERE sandbox_id = ? AND status <> 'draft' GROUP BY category", [S])
  res.json({
    courses: open.map((c) => toCard(c, tm)),
    news: news.map((n) => ({ id: n.id, category: n.category, title: n.title, summary: n.summary, pinned: !!n.pinned, publishedAt: iso(n.published_at) })),
    stats,
    categories: Object.fromEntries(cats.map((c) => [c.category, Number(c.n)])),
  })
})

siteRouter.get('/courses', async (req, res) => {
  const S = sbx(req), tm = await teacherMap(S)
  const { page, per, offset } = pg(req, 9)
  const cat = str(req.query.category, 10), mode = str(req.query.mode, 8), level = str(req.query.level, 6), kw = str(req.query.q), state = str(req.query.state, 8), sort = str(req.query.sort, 8)
  const where = ["c.sandbox_id = ?", "c.status <> 'draft'"]; const p: unknown[] = [S]
  if (mode) { where.push('c.mode = ?'); p.push(mode) }
  if (level) { where.push('c.level = ?'); p.push(level) }
  if (kw) { where.push('(c.title LIKE ? OR c.summary LIKE ? OR c.code LIKE ? OR CAST(c.tags AS CHAR) LIKE ?)'); p.push(like(kw), like(kw), like(kw), like(kw)) }
  if (state === 'open') where.push("c.status = 'published' AND c.deadline >= CURDATE()")
  if (state === 'ended') where.push("(c.status = 'closed' OR c.deadline < CURDATE())")
  const base = `FROM courses c WHERE ${where.join(' AND ')}`
  const cnt = await q(pool, `SELECT c.category, COUNT(*) AS n ${base} GROUP BY c.category`, p)
  const counts: Record<string, number> = { '': 0 }
  for (const r of cnt) { counts[r.category as string] = Number(r.n); counts[''] += Number(r.n) }
  const cw = cat ? ' AND c.category = ?' : ''; const ps = cat ? [...p, cat] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${cw}`, ps)
  const order = sort === 'new' ? 'c.created_at DESC' : sort === 'hours' ? 'c.hours DESC' : "(c.status = 'published' AND c.deadline >= CURDATE()) DESC, c.start_date"
  const rows = await q(pool, `SELECT ${COURSE_COLS} ${base}${cw} ORDER BY ${order}, c.id LIMIT ? OFFSET ?`, [...ps, per, offset])
  res.json({ ...paged(rows.map((c) => toCard(c, tm)), Number(n), page, per), counts })
})

siteRouter.get('/courses/:id', async (req, res) => {
  const S = sbx(req)
  const [c] = await q(pool, `SELECT ${COURSE_COLS}, c.intro, c.chapters, c.notes FROM courses c WHERE c.sandbox_id = ? AND c.id = ? AND c.status <> 'draft'`, [S, Number(req.params.id)])
  if (!c) throw notFound('找不到這門課程')
  const ids = json<number[]>(c.teacher_ids, [])
  const ts = ids.length ? await q(pool, `SELECT * FROM teachers WHERE sandbox_id = ? AND id IN (${ids.map(() => '?').join(',')})`, [S, ...ids]) : []
  const tm = await teacherMap(S)
  const related = await q(pool, `SELECT ${COURSE_COLS} FROM courses c WHERE c.sandbox_id = ? AND c.category = ? AND c.id <> ? AND c.status <> 'draft' ORDER BY c.deadline >= CURDATE() DESC, c.start_date LIMIT 3`, [S, c.category, c.id])
  let mine = null
  if (req.user) {
    const [e] = await q(pool, 'SELECT id, status, note, created_at FROM enrollments WHERE course_id = ? AND user_id = ?', [c.id, req.user.id])
    if (e) mine = { id: e.id, status: e.status, note: e.note, createdAt: iso(e.created_at) }
  }
  res.json({
    course: { ...toCard(c, tm), intro: c.intro, chapters: json(c.chapters, []), notes: c.notes },
    teachers: ts.map((t) => ({ id: t.id, name: t.name, title: t.title, org: t.org, expertise: t.expertise, bio: t.bio, certs: json(t.certs, []), tone: t.tone })),
    related: related.map((r) => toCard(r, tm)),
    mine,
  })
})

siteRouter.get('/news', async (req, res) => {
  const S = sbx(req)
  const { page, per, offset } = pg(req, 10)
  const cat = str(req.query.category, 8), kw = str(req.query.q), year = Number(req.query.year) || 0
  const where = ["sandbox_id = ?", "status = 'published'", 'published_at <= NOW()']; const p: unknown[] = [S]
  if (kw) { where.push('(title LIKE ? OR summary LIKE ?)'); p.push(like(kw), like(kw)) }
  if (year) { where.push('YEAR(published_at) = ?'); p.push(year) }
  const base = `FROM news WHERE ${where.join(' AND ')}`
  const cnt = await q(pool, `SELECT category, COUNT(*) AS n ${base} GROUP BY category`, p)
  const counts: Record<string, number> = { '': 0 }
  for (const r of cnt) { counts[r.category as string] = Number(r.n); counts[''] += Number(r.n) }
  const cw = cat ? ' AND category = ?' : ''; const ps = cat ? [...p, cat] : p
  const [{ n }] = await q(pool, `SELECT COUNT(*) AS n ${base}${cw}`, ps)
  const rows = await q(pool, `SELECT id, category, title, summary, pinned, views, published_at ${base}${cw} ORDER BY pinned DESC, published_at DESC LIMIT ? OFFSET ?`, [...ps, per, offset])
  const years = await q(pool, "SELECT DISTINCT YEAR(published_at) AS y FROM news WHERE sandbox_id = ? AND status = 'published' ORDER BY y DESC", [S])
  res.json({ ...paged(rows.map((r) => ({ id: r.id, category: r.category, title: r.title, summary: r.summary, pinned: !!r.pinned, views: r.views, publishedAt: iso(r.published_at) })), Number(n), page, per), counts, facets: { years: years.map((y) => Number(y.y)) } })
})

siteRouter.get('/news/:id', async (req, res) => {
  const S = sbx(req), id = Number(req.params.id)
  const [r] = await q(pool, "SELECT * FROM news WHERE sandbox_id = ? AND id = ? AND status = 'published'", [S, id])
  if (!r) throw notFound('找不到這則消息')
  await exec(pool, 'UPDATE news SET views = views + 1 WHERE id = ?', [id])
  const [prev] = await q(pool, "SELECT id, title FROM news WHERE sandbox_id = ? AND status = 'published' AND published_at < ? ORDER BY published_at DESC LIMIT 1", [S, r.published_at])
  const [next] = await q(pool, "SELECT id, title FROM news WHERE sandbox_id = ? AND status = 'published' AND published_at > ? AND published_at <= NOW() ORDER BY published_at LIMIT 1", [S, r.published_at])
  const more = await q(pool, "SELECT id, title, published_at FROM news WHERE sandbox_id = ? AND status = 'published' AND category = ? AND id <> ? AND published_at <= NOW() ORDER BY published_at DESC LIMIT 4", [S, r.category, id])
  res.json({
    news: { id: r.id, category: r.category, title: r.title, summary: r.summary, body: r.body, pinned: !!r.pinned, views: Number(r.views) + 1, publishedAt: iso(r.published_at) },
    prev: prev ? { id: prev.id, title: prev.title } : null, next: next ? { id: next.id, title: next.title } : null,
    more: more.map((m) => ({ id: m.id, title: m.title, publishedAt: iso(m.published_at) })),
  })
})

siteRouter.get('/faqs', async (req, res) => {
  const rows = await q(pool, 'SELECT id, category, q, a FROM faqs WHERE sandbox_id = ? ORDER BY sort, id', [sbx(req)])
  res.json({ faqs: rows })
})

siteRouter.get('/teachers', async (req, res) => {
  // 授課門數在程式裡計算（TiDB 不支援在子查詢裡用 JSON_CONTAINS 下推）
  const S = sbx(req)
  const rows = await q(pool, 'SELECT * FROM teachers WHERE sandbox_id = ? ORDER BY id', [S])
  const cs = await q(pool, "SELECT teacher_ids FROM courses WHERE sandbox_id = ? AND status <> 'draft'", [S])
  const count = new Map<number, number>()
  for (const c of cs) for (const id of json<number[]>(c.teacher_ids, [])) count.set(Number(id), (count.get(Number(id)) ?? 0) + 1)
  res.json({ teachers: rows.map((t) => ({ id: t.id, name: t.name, title: t.title, org: t.org, expertise: t.expertise, bio: t.bio, certs: json(t.certs, []), tone: t.tone, courses: count.get(Number(t.id)) ?? 0 })) })
})

siteRouter.post('/messages', async (req, res) => {
  const d = body(req, messageSchema)
  await exec(pool, 'INSERT INTO messages (sandbox_id, name, email, phone, topic, content) VALUES (?, ?, ?, ?, ?, ?)', [sbx(req), d.name, d.email, d.phone, d.topic, d.content])
  res.status(201).json({ ok: true, message: '已收到您的訊息，我們會在 2 個工作天內回覆' })
})
