// 三種身分的主要流程：訪客瀏覽、學員報名到結業、管理者審核與內容管理；每位訪客的資料各自獨立
import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SURVEY } from '@cta/shared'
import { createApp } from '../src/app'
import { migrate } from '../src/db/migrate'
import { pool, q } from '../src/db/pool'

let app: ReturnType<typeof createApp>
beforeAll(async () => { await migrate(); app = createApp() })

async function guest() {
  const agent = request.agent(app)
  const r = await agent.get('/api/session').expect(200)
  return { agent, csrf: r.body.csrf as string }
}
async function as(role: 'student' | 'admin', g?: Awaited<ReturnType<typeof guest>>) {
  const s = g ?? await guest()
  const email = DEMO_ACCOUNTS.find((a) => a.role === role)!.email
  const r = await s.agent.post('/api/auth/login').set('x-csrf-token', s.csrf).send({ email, password: DEMO_PASSWORD }).expect(200)
  return { ...s, me: r.body.me }
}

describe('訪客', () => {
  it('取得示範帳號與首頁資料', async () => {
    const { agent } = await guest()
    const s = await agent.get('/api/session').expect(200)
    expect(s.body.accounts.map((a: { role: string }) => a.role)).toEqual(['student', 'admin'])
    const h = await agent.get('/api/home').expect(200)
    expect(h.body.courses.length).toBeGreaterThan(0)
    expect(h.body.courses.every((c: { state: string }) => c.state === 'open' || c.state === 'full')).toBe(true)
  })
  it('課程清單可篩選、搜尋、分頁，草稿不會出現', async () => {
    const { agent } = await guest()
    const all = await agent.get('/api/courses').expect(200)
    expect(all.body.per).toBe(9)
    expect(all.body.total).toBe(15)
    expect(all.body.pages).toBe(2)
    const cert = await agent.get('/api/courses').query({ category: '證照訓練' }).expect(200)
    expect(cert.body.data.every((c: { category: string }) => c.category === '證照訓練')).toBe(true)
    const kw = await agent.get('/api/courses').query({ q: 'CISSP' }).expect(200)
    expect(kw.body.data[0].title).toContain('CISSP')
    const p2 = await agent.get('/api/courses').query({ page: 2 }).expect(200)
    expect(p2.body.data.length).toBe(6)
  })
  it('統計數字與瀏覽人次都來自資料庫', async () => {
    const { agent } = await guest()
    const a = (await agent.get('/api/session').expect(200)).body.visits as number
    const b = (await agent.get('/api/session').expect(200)).body.visits as number
    expect(b).toBe(a + 1)
    const st = (await agent.get('/api/stats').expect(200)).body
    const all = (await agent.get('/api/courses').expect(200)).body.total
    expect(st.stats.courses).toBe(all)
    expect(st.byCategory.reduce((x: number, c: { courses: number }) => x + c.courses, 0)).toBe(all)
    expect(st.stats.learners).toBeGreaterThan(0)
    expect(st.stats.satisfaction).toBeGreaterThan(0)
  })
  it('消息分頁與瀏覽次數', async () => {
    const { agent } = await guest()
    const l = await agent.get('/api/news').expect(200)
    expect(l.body.per).toBe(10)
    const id = l.body.data[0].id
    const a = await agent.get(`/api/news/${id}`).expect(200)
    const b = await agent.get(`/api/news/${id}`).expect(200)
    expect(b.body.news.views).toBe(a.body.news.views + 1)
  })
  it('未登入不能報名，也進不了學員專區與後台', async () => {
    const { agent, csrf } = await guest()
    const c = (await agent.get('/api/courses').expect(200)).body.data[0]
    await agent.post(`/api/courses/${c.id}/enroll`).set('x-csrf-token', csrf).send({ agree: true }).expect(401)
    await agent.get('/api/me/enrollments').expect(401)
    await agent.get('/api/admin/overview').expect(401)
  })
  it('沒有 CSRF 標頭的寫入會被擋下', async () => {
    const { agent } = await guest()
    await agent.post('/api/auth/login').send({ email: 'student@example.com', password: DEMO_PASSWORD }).expect(403)
  })
  it('聯絡表單驗證與送出', async () => {
    const { agent, csrf } = await guest()
    const bad = await agent.post('/api/messages').set('x-csrf-token', csrf).send({ name: '王', email: 'x', topic: '其他', content: '短' }).expect(400)
    expect(Object.keys(bad.body.error.details)).toEqual(expect.arrayContaining(['name', 'email', 'content']))
    await agent.post('/api/messages').set('x-csrf-token', csrf).send({ name: '王小明', email: 'a@example.com', topic: '課程諮詢', content: '請問線上課程可以分次看完嗎？' }).expect(201)
  })
  it('註冊 → 驗證信箱 → 登入', async () => {
    const { agent, csrf } = await guest()
    const body = { email: 'new.user@example.edu.tw', password: 'Abc12345', confirm: 'Abc12345', name: '新學員', phone: '0911-222-333', org: '示範高中', orgType: '高中職', jobTitle: '資訊組長', agree: true }
    const r = await agent.post('/api/auth/register').set('x-csrf-token', csrf).send(body).expect(201)
    const un = await agent.post('/api/auth/login').set('x-csrf-token', csrf).send({ email: body.email, password: body.password }).expect(403)
    expect(un.body.error.code).toBe('UNVERIFIED')
    await agent.post('/api/auth/verify').set('x-csrf-token', csrf).send({ token: r.body.verifyToken }).expect(200)
    const ok = await agent.post('/api/auth/login').set('x-csrf-token', csrf).send({ email: body.email, password: body.password }).expect(200)
    expect(ok.body.me.role).toBe('student')
  })
})

describe('學員', () => {
  it('不能進後台', async () => {
    const s = await as('student')
    await s.agent.get('/api/admin/overview').expect(403)
  })
  it('報名清單包含各種狀態', async () => {
    const s = await as('student')
    const r = await s.agent.get('/api/me/enrollments').expect(200)
    for (const k of ['pending', 'accepted', 'waitlist', 'rejected', 'cancelled']) expect(r.body.counts[k]).toBeGreaterThan(0)
  })
  it('報名、重複報名被擋、取消', async () => {
    const s = await as('student')
    const list = (await s.agent.get('/api/courses').query({ state: 'open' }).expect(200)).body.data as { id: number; startDate: string }[]
    const mine = (await s.agent.get('/api/me/enrollments').query({ status: '' }).expect(200)).body.data as { course: { id: number }; status: string }[]
    const taken = new Set(mine.map((e) => e.course.id))
    const target = list.find((c) => !taken.has(c.id) && c.startDate > new Date().toISOString().slice(0, 10))!
    await s.agent.post(`/api/courses/${target.id}/enroll`).set('x-csrf-token', s.csrf).send({ motive: '測試', agree: true }).expect(201)
    await s.agent.post(`/api/courses/${target.id}/enroll`).set('x-csrf-token', s.csrf).send({ agree: true }).expect(409)
    const e = (await s.agent.get('/api/me/enrollments').query({ status: 'pending' }).expect(200)).body.data.find((x: { course: { id: number } }) => x.course.id === target.id)
    await s.agent.post(`/api/me/enrollments/${e.id}/cancel`).set('x-csrf-token', s.csrf).expect(200)
  })
  it('開課後：待審核可以取消，正取不行', async () => {
    const s = await as('student')
    const day = new Date().toISOString().slice(0, 10)
    const list = (await s.agent.get('/api/courses').query({ state: 'open' }).expect(200)).body.data as { id: number; startDate: string }[]
    const mine = async () => (await s.agent.get('/api/me/enrollments').expect(200)).body.data as { id: number; status: string; canCancel: boolean; course: { id: number; startDate: string } }[]
    const taken = new Set((await mine()).map((e) => e.course.id))
    const started = list.find((c) => !taken.has(c.id) && c.startDate < day)!
    await s.agent.post(`/api/courses/${started.id}/enroll`).set('x-csrf-token', s.csrf).send({ agree: true }).expect(201)
    const e = (await mine()).find((x) => x.course.id === started.id)!
    expect(e.canCancel).toBe(true)
    await s.agent.post(`/api/me/enrollments/${e.id}/cancel`).set('x-csrf-token', s.csrf).expect(200)
    const on = (await mine()).find((x) => x.status === 'accepted' && x.course.startDate < day)!
    expect(on.canCancel).toBe(false)
    await s.agent.post(`/api/me/enrollments/${on.id}/cancel`).set('x-csrf-token', s.csrf).expect(409)
  })
  it('線上課程：看完章節 → 測驗及格 → 問卷 → 結業並取得證書', async () => {
    const s = await as('student')
    const items = (await s.agent.get('/api/me/learning').query({ kind: 'online' }).expect(200)).body.items as { id: number; completedAt: string | null; mode: string }[]
    const l = items.find((x) => !x.completedAt && x.mode === 'online')!
    const d = (await s.agent.get(`/api/me/learning/${l.id}`).expect(200)).body
    for (let i = 0; i < d.chapters.length; i++) await s.agent.post(`/api/me/learning/${l.id}/lesson`).set('x-csrf-token', s.csrf).send({ index: i }).expect(200)
    const quiz = (await s.agent.get(`/api/me/learning/${l.id}/quiz`).expect(200)).body
    expect(quiz.locked).toBe(false)
    // 從資料庫取正解（模擬學員答對）
    const [row] = await q(pool, 'SELECT c.quiz FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.id = ?', [l.id])
    const answers = (JSON.parse(String(row.quiz)) as { answer: number }[]).map((x) => x.answer)
    const qr = await s.agent.post(`/api/me/learning/${l.id}/quiz`).set('x-csrf-token', s.csrf).send({ answers }).expect(200)
    expect(qr.body.score).toBe(100)
    await s.agent.get(`/api/me/certificates/${l.id}`).expect(409)
    const ratings = Object.fromEntries(SURVEY.map((x) => [x.k, 5]))
    const sv = await s.agent.post(`/api/me/learning/${l.id}/survey`).set('x-csrf-token', s.csrf).send({ ratings, comment: '很實用' }).expect(200)
    expect(sv.body.completed).toBe(true)
    const cert = await s.agent.get(`/api/me/certificates/${l.id}`).expect(200)
    expect(cert.body.certificate.no).toMatch(/^CSA-\d{8}-\d{5,}$/)
  })
  it('修改個人資料與錯誤的目前密碼', async () => {
    const s = await as('student')
    const r = await s.agent.put('/api/me').set('x-csrf-token', s.csrf).send({ name: '林宜蓁', phone: '0912-345-678', org: '示範大學 資訊處', orgType: '大專校院', jobTitle: '資訊組長' }).expect(200)
    expect(r.body.me.jobTitle).toBe('資訊組長')
    await s.agent.post('/api/auth/password').set('x-csrf-token', s.csrf).send({ current: 'Wrong1234', next: 'Newpass123', confirm: 'Newpass123' }).expect(400)
  })
})

describe('管理者', () => {
  it('批次審核不會超過名額', async () => {
    const a = await as('admin')
    const facets = (await a.agent.get('/api/admin/enrollments').expect(200)).body.facets.courses as { id: number; pending: number }[]
    const course = facets.find((c) => c.pending > 0)!
    const list = (await a.agent.get('/api/admin/enrollments').query({ course: course.id, status: 'pending' }).expect(200)).body
    const left = list.capacity.capacity - list.capacity.accepted
    const ids = list.data.map((e: { id: number }) => e.id)
    if (ids.length > left) await a.agent.post('/api/admin/enrollments/decide').set('x-csrf-token', a.csrf).send({ ids, status: 'accepted' }).expect(409)
    await a.agent.post('/api/admin/enrollments/decide').set('x-csrf-token', a.csrf).send({ ids: ids.slice(0, Math.max(1, Math.min(left, 2))), status: 'accepted', note: '請攜帶筆電' }).expect(200)
    const logs = (await a.agent.get('/api/admin/logs').expect(200)).body.data
    expect(logs[0].action).toBe('審核報名')
  })
  it('新增課程（草稿）→ 前台看不到 → 發布後看得到 → 測驗題目', async () => {
    const a = await as('admin')
    const t = (await a.agent.get('/api/admin/teachers').expect(200)).body.teachers
    const day = (n: number) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10)
    const body = { title: '測試課程：校園無線網路安全', category: '專業訓練', mode: 'online', level: '進階', hours: 6, startDate: day(30), endDate: day(40), deadline: day(20), location: '線上', capacity: 30, teacherIds: [t[0].id], summary: '檢視校園無線網路常見的設定弱點與改善方式。', intro: '本課程從 WPA3、802.1X 到訪客網路隔離，一步步檢視校園無線網路。', chapters: [{ title: '無線網路基礎', mins: 60 }], notes: '', status: 'draft' }
    const bad = await a.agent.post('/api/admin/courses').set('x-csrf-token', a.csrf).send({ ...body, deadline: day(35) }).expect(400)
    expect(bad.body.error.details.deadline).toBeTruthy()
    const c = await a.agent.post('/api/admin/courses').set('x-csrf-token', a.csrf).send(body).expect(201)
    await a.agent.get(`/api/courses/${c.body.id}`).expect(404)
    await a.agent.put(`/api/admin/courses/${c.body.id}`).set('x-csrf-token', a.csrf).send({ ...body, status: 'published' }).expect(200)
    await a.agent.get(`/api/courses/${c.body.id}`).expect(200)
    await a.agent.put(`/api/admin/courses/${c.body.id}/quiz`).set('x-csrf-token', a.csrf).send({ quiz: [0, 1, 2].map((i) => ({ q: `第 ${i + 1} 題題目`, options: ['A', 'B', 'C', 'D'], answer: i })) }).expect(200)
  })
  it('消息置頂、常見問題排序、回覆訊息、停權學員', async () => {
    const a = await as('admin')
    const n = (await a.agent.get('/api/admin/news').expect(200)).body.data[2]
    const p = await a.agent.patch(`/api/admin/news/${n.id}/pin`).set('x-csrf-token', a.csrf).expect(200)
    expect(p.body.pinned).toBe(!n.pinned)
    const faqs = (await a.agent.get('/api/admin/faqs').expect(200)).body.faqs as { id: number }[]
    const ids = faqs.map((f) => f.id).reverse()
    await a.agent.put('/api/admin/faqs/sort').set('x-csrf-token', a.csrf).send({ ids }).expect(200)
    expect((await a.agent.get('/api/admin/faqs').expect(200)).body.faqs[0].id).toBe(ids[0])
    const m = (await a.agent.get('/api/admin/messages').query({ status: 'new' }).expect(200)).body.data[0]
    await a.agent.post(`/api/admin/messages/${m.id}/reply`).set('x-csrf-token', a.csrf).send({ reply: '您好，已經為您處理。' }).expect(200)
    const st = (await a.agent.get('/api/admin/students').query({ status: 'active' }).expect(200)).body.data.find((x: { email: string }) => x.email !== 'student@example.com')
    await a.agent.patch(`/api/admin/students/${st.id}/status`).set('x-csrf-token', a.csrf).send({ status: 'suspended', reason: '測試' }).expect(200)
    await a.agent.post('/api/auth/logout').set('x-csrf-token', a.csrf).expect(200)
    const r = await a.agent.post('/api/auth/login').set('x-csrf-token', a.csrf).send({ email: st.email, password: DEMO_PASSWORD })
    expect(r.status).toBe(403)
  })
})

describe('沙盒隔離', () => {
  it('一位訪客的修改不會影響另一位訪客', async () => {
    const a = await as('admin')
    const c = (await a.agent.get('/api/admin/courses').query({ status: 'draft' }).expect(200)).body.data[0]
    await a.agent.delete(`/api/admin/courses/${c.id}`).set('x-csrf-token', a.csrf).expect(200)
    const b = await as('admin')
    const other = (await b.agent.get('/api/admin/courses').query({ status: 'draft' }).expect(200)).body
    expect(other.total).toBe(1)
    await b.agent.get(`/api/admin/courses/${c.id}`).expect(404)
  })
})
