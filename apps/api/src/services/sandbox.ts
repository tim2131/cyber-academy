// 訪客沙盒：每位訪客第一次進站時建立一份完整的示範資料（講師、課程、學員、報名、消息…），超過期限自動清除
import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { DEMO_PASSWORD, SURVEY } from '@cta/shared'
import type { PoolConnection } from 'mysql2/promise'
import { config } from '../config'
import { exec, pool, q, tx } from '../db/pool'
import { HttpError } from '../lib/errors'
import { logger } from '../lib/logger'
import { COURSES, FAQS, NEWS, QUIZ_BANK, TEACHERS } from './content'

export const BCRYPT_COST = config.isTest ? 4 : 12
let demoHash: Promise<string> | null = null
const getDemoHash = () => (demoHash ??= bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST))

const DAY = 86400e3
/** 固定亂數：每個沙盒的示範資料都一樣 */
const rand = (n: number, salt: number) => { const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x) }
const ymd = (d: Date) => d.toISOString().slice(0, 10)
const dayAt = (offset: number, h = 10) => { const d = new Date(Date.now() + offset * DAY); d.setUTCHours(h - 8, Math.floor(rand(offset, h) * 59), 0, 0); return d }
// 已經發生的事（紀錄、消息、留言）：今天的時間點若還沒到，改成幾分鐘前，避免出現未來時間
const pastAt = (offset: number, h = 10, k = 0) => new Date(Math.min(+dayAt(offset, h), Date.now() - (k + 1) * 3 * 60e3))

const SURNAMES = '陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余趙盧梁顏柯翁魏孫戴'.split('')
const GIVEN = ['怡君', '雅婷', '冠宇', '家豪', '宗翰', '佩珊', '承恩', '詩涵', '俊宏', '欣怡', '彥廷', '思妤', '柏翰', '雅筑', '建宏', '郁婷', '子軒', '品妍', '志明', '婉婷', '家瑋', '宜庭', '育誠', '佳蓉', '博文', '靜宜', '信宏', '曉雯', '偉倫', '惠如']
const ORGS: [string, string][] = [['示範大學', '大專校院'], ['示範科技大學', '大專校院'], ['示範教育大學', '大專校院'], ['示範高級中學', '高中職'], ['示範高級工業職業學校', '高中職'], ['示範國民中學', '國中小'], ['示範國民小學', '國中小'], ['示範市政府教育局', '教育行政機關'], ['示範區域網路中心', '教育行政機關']]
const TITLES = ['資訊組長', '網路管理師', '系統工程師', '資訊教師', '專任助理', '資安專員', '行政組員', '主任', '程式設計師']
export const studentName = (i: number) => SURNAMES[(i * 7 + 3) % SURNAMES.length] + GIVEN[(i * 11 + 5) % GIVEN.length]

/** 依課程題庫挑 5 題（固定順序，選項打亂讓正解不總是 A） */
function quizFor(topic: string, salt: number) {
  const bank = QUIZ_BANK[topic] ?? QUIZ_BANK.意識
  return bank.slice(0, 5).map((x, i) => {
    const order = [0, 1, 2, 3].sort((a, b) => rand(salt * 10 + i, a) - rand(salt * 10 + i, b))
    return { q: x.q, options: order.map((k) => x.options[k]), answer: order.indexOf(x.answer) }
  })
}
export const courseQuiz = quizFor

const DEMO_STUDENT = { email: 'student@example.com', name: '林宜蓁', phone: '0912-345-678', org: '示範大學 資訊處', orgType: '大專校院', jobTitle: '網路管理師' }
const DEMO_ADMIN = { email: 'admin@example.com', name: '陳志豪', phone: '02-2000-0000', org: '資安技能學院', orgType: '教育行政機關', jobTitle: '平台管理者' }

export async function seedSandbox(conn: PoolConnection, sbx: string) {
  const hash = await getDemoHash()
  // ---- 講師
  await exec(conn, 'INSERT INTO teachers (sandbox_id, name, title, org, expertise, bio, certs, tone) VALUES ?', [TEACHERS.map((t, i) => [sbx, t.name, t.title, t.org, t.expertise, t.bio, JSON.stringify(t.certs), i % 4])])
  const tIds = (await q<{ id: number }>(conn, 'SELECT id FROM teachers WHERE sandbox_id = ? ORDER BY id', [sbx])).map((r) => r.id)

  // ---- 課程（日期依今天往前、往後排）
  await exec(conn, 'INSERT INTO courses (sandbox_id, code, title, category, mode, level, hours, start_date, end_date, deadline, location, capacity, teacher_ids, summary, intro, chapters, notes, quiz, tags, cover, status, created_at) VALUES ?', [
    COURSES.map((c, i) => [sbx, c.code, c.title, c.category, c.mode, c.level, c.hours, ymd(dayAt(c.start)), ymd(dayAt(c.start + c.len - 1)), ymd(dayAt(c.deadline)), c.location, c.capacity,
      JSON.stringify(c.teachers.map((k) => tIds[k])), c.summary, c.intro, JSON.stringify(c.chapters.map(([title, mins]) => ({ title, mins }))), c.notes, JSON.stringify(quizFor(c.quiz, i + 1)), JSON.stringify(c.tags), c.cover,
      c.status ?? 'published', dayAt(Math.min(c.start, c.deadline) - 20)]),
  ])
  const courses = await q<{ id: number; code: string; mode: string; chapters: string; start_date: string; end_date: string; capacity: number }>(conn, 'SELECT id, code, mode, chapters, start_date, end_date, capacity FROM courses WHERE sandbox_id = ? ORDER BY id', [sbx])
  const byCode = Object.fromEntries(courses.map((c) => [c.code, c]))

  // ---- 帳號：示範學員、管理者、40 位其他學員
  const users: unknown[][] = [
    [sbx, DEMO_STUDENT.email, DEMO_STUDENT.name, DEMO_STUDENT.phone, DEMO_STUDENT.org, DEMO_STUDENT.orgType, DEMO_STUDENT.jobTitle, hash, 'student', 'active', 1, dayAt(-180), dayAt(-1, 21)],
    [sbx, DEMO_ADMIN.email, DEMO_ADMIN.name, DEMO_ADMIN.phone, DEMO_ADMIN.org, DEMO_ADMIN.orgType, DEMO_ADMIN.jobTitle, hash, 'admin', 'active', 1, dayAt(-400), pastAt(0, 9, 20)],
  ]
  for (let i = 0; i < 40; i++) {
    const [org, type] = ORGS[i % ORGS.length]
    users.push([sbx, `user${String(i + 1).padStart(2, '0')}@example.edu.tw`, studentName(i), `09${String(20 + i).slice(-2)}-${String(100 + i * 7).slice(-3)}-${String(300 + i * 13).slice(-3)}`, org, type, TITLES[i % TITLES.length], hash, 'student',
      i === 27 ? 'suspended' : 'active', i % 11 === 6 ? 0 : 1, dayAt(-Math.floor(10 + rand(i, 1) * 300)), i % 9 === 4 ? null : dayAt(-Math.floor(rand(i, 2) * 30), 20)])
  }
  await exec(conn, 'INSERT INTO users (sandbox_id, email, name, phone, org, org_type, job_title, password_hash, role, status, verified, created_at, last_login_at) VALUES ?', [users])
  const uRows = await q<{ id: number; email: string; role: string }>(conn, 'SELECT id, email, role FROM users WHERE sandbox_id = ? ORDER BY id', [sbx])
  const me = uRows.find((u) => u.email === DEMO_STUDENT.email)!.id
  const admin = uRows.find((u) => u.role === 'admin')!.id
  const others = uRows.filter((u) => u.email.startsWith('user')).map((u) => u.id)

  // ---- 報名
  const chaptersOf = (c: { chapters: string }) => (JSON.parse(c.chapters) as unknown[]).length
  const sessionDays = (c: { start_date: string; end_date: string }) => {
    const out: string[] = []; const s = new Date(c.start_date + 'T00:00:00Z'), e = new Date(c.end_date + 'T00:00:00Z')
    for (let d = s; d <= e && out.length < 8; d = new Date(d.getTime() + DAY)) out.push(ymd(d))
    return out
  }
  const fullSurvey = (s: number) => JSON.stringify({ ratings: Object.fromEntries(SURVEY.map((x, i) => [x.k, 4 + (rand(s, i) > 0.4 ? 1 : 0)])), comment: s % 3 === 0 ? '實作範例很貼近學校情境，希望能再開進階班。' : '', at: dayAt(-3).toISOString() })
  const rows: unknown[][] = []
  const add = (code: string, uid: number, status: string, o: { progress?: number; done?: number[]; att?: string[]; score?: number | null; tries?: number; survey?: string | null; completed?: Date | null; created?: Date; decided?: Date | null; motive?: string; note?: string | null } = {}) => {
    const c = byCode[code]
    rows.push([sbx, c.id, uid, status, o.motive ?? '', o.note ?? null, o.progress ?? 0, JSON.stringify(o.done ?? []), JSON.stringify(o.att ?? []), o.score ?? null, o.tries ?? 0, o.survey ?? null, o.completed ?? null, o.created ?? dayAt(-12), o.decided ?? (status === 'pending' ? null : dayAt(-6))])
  }
  // 示範學員：各種狀態都有一筆，方便體驗
  const w401 = byCode['CS-W401'], z203 = byCode['CS-Z203'], c302 = byCode['CS-C302'], w402 = byCode['CS-W402']
  add('CS-W401', me, 'accepted', { progress: 100, done: [...Array(chaptersOf(w401)).keys()], score: 90, tries: 1, survey: fullSurvey(1), completed: dayAt(-18, 16), created: dayAt(-38), decided: dayAt(-37), motive: '學校要求全體教職員完成資安通識時數。' })
  add('CS-Z203', me, 'accepted', { progress: 50, done: [0, 1, 2], created: dayAt(-14), decided: dayAt(-13), motive: '學校正在導入雲端服務的多因子驗證，想了解完整的零信任規劃。' })
  add('CS-W402', me, 'accepted', { progress: 100, done: [...Array(chaptersOf(w402)).keys()], score: 60, tries: 1, created: dayAt(-22), decided: dayAt(-21) })
  add('CS-R204', me, 'accepted', { done: [...Array(chaptersOf(byCode['CS-R204'])).keys()], att: sessionDays(byCode['CS-R204']), score: 88, tries: 1, survey: fullSurvey(4), completed: dayAt(-22, 17), created: dayAt(-50), decided: dayAt(-44), motive: '負責學校的日誌平台建置。' })
  add('CS-N102', me, 'accepted', { created: dayAt(-4), decided: dayAt(-2), motive: '想加強學校端點更新與備份的做法。' })
  add('CS-G101', me, 'pending', { created: dayAt(-1, 14), motive: '準備明年的 ISO 27001 驗證。' })
  add('CS-A201', me, 'waitlist', { created: dayAt(-3, 11), decided: dayAt(-1), note: '名額已滿，目前為備取第 3 位。' })
  add('CS-W403', me, 'rejected', { created: dayAt(-35), decided: dayAt(-29), note: '本梯次優先錄取負責演練規劃的資安窗口。' })
  add('CS-C301', me, 'cancelled', { created: dayAt(-9), decided: dayAt(-8) })
  // 其他學員：依名額產生正取、備取、待審核
  const plan: [string, number, number, number][] = [['CS-G101', 22, 0.5, 0], ['CS-A201', 30, 0.75, 4], ['CS-R202', 14, 0.6, 0], ['CS-C301', 18, 0.4, 0], ['CS-W401', 34, 1, 0], ['CS-W402', 20, 1, 0], ['CS-Z203', 16, 1, 0], ['CS-N102', 26, 0.7, 0], ['CS-G103', 12, 0.3, 0], ['CS-C302', 24, 1, 0], ['CS-R204', 20, 1, 0], ['CS-W403', 30, 1, 0], ['CS-A205', 6, 0, 0], ['CS-G104', 12, 1, 0]]
  plan.forEach(([code, n, decidedRate, waitlist], pi) => {
    const c = byCode[code]
    const past = new Date(c.end_date) < new Date()
    const online = c.mode === 'online'
    for (let k = 0; k < Math.min(n, others.length); k++) {
      const uid = others[(k * 3 + pi * 5) % others.length]
      if (rows.some((r) => r[1] === c.id && r[2] === uid)) continue
      const decided = rand(k, pi) < decidedRate
      let status = decided ? 'accepted' : 'pending'
      if (decided && k >= n - waitlist) status = 'waitlist'
      if (decided && k % 13 === 7) status = 'rejected'
      if (k % 17 === 9) status = 'cancelled'
      const nch = chaptersOf(c)
      const prog = online && status === 'accepted' ? Math.round(rand(k, pi + 3) * 100) : 0
      const finished = status === 'accepted' && ((online && prog === 100) || (past && !online))
      const doneCnt = c.mode === 'hybrid' && finished ? nch : Math.round((prog / 100) * nch)
      const score = finished ? 60 + Math.round(rand(k, pi + 7) * 8) * 5 : null
      add(code, uid, status, {
        progress: online ? prog : 0, done: [...Array(doneCnt).keys()], att: past && status === 'accepted' && !online ? sessionDays(c) : [],
        score, tries: score ? 1 : 0, survey: score && score >= 80 && k % 4 !== 0 ? fullSurvey(k + pi) : null,
        completed: score && score >= 80 && k % 4 !== 0 ? dayAt(-Math.floor(rand(k, pi) * 20) - 1, 15) : null,
        created: dayAt(-Math.floor(5 + rand(k, pi + 1) * 25), 9 + (k % 9)), motive: k % 3 === 0 ? '業務需要，希望系統化學習。' : '',
      })
    }
  })
  void c302; void z203
  await exec(conn, 'INSERT INTO enrollments (sandbox_id, course_id, user_id, status, motive, note, progress, lessons_done, attendance, quiz_score, quiz_tries, survey, completed_at, created_at, decided_at) VALUES ?', [rows])

  // ---- 最新消息、常見問題
  await exec(conn, 'INSERT INTO news (sandbox_id, category, title, summary, body, pinned, status, views, published_at) VALUES ?', [
    NEWS.map(([cat, title, summary, ago, pinned], i) => [sbx, cat, title, summary, newsBody(title, summary, cat), pinned, 'published', 120 + Math.round(rand(i, 9) * 1800), pastAt(-ago, 9 + (i % 6), 30 + i)]),
  ])
  await exec(conn, 'INSERT INTO news (sandbox_id, category, title, summary, body, pinned, status, views, published_at) VALUES ?', [[[sbx, '活動', '資安營隊（草稿）', '規劃中的資安營隊，內容與日期尚未確定。', '活動規劃中，確定後再公告。內容預計包含 CTF 解題與資安職涯分享。', 0, 'draft', 0, dayAt(10)]]])
  await exec(conn, 'INSERT INTO faqs (sandbox_id, category, q, a, sort) VALUES ?', [FAQS.map(([cat, qq, a], i) => [sbx, cat, qq, a, i + 1])])

  // ---- 聯絡訊息
  const MSG: [string, string, string, string, number][] = [
    ['王志偉', '課程諮詢', '請問「網頁應用程式滲透測試入門」需要具備程式基礎嗎？我是學校網管，平常比較少寫程式。', '', 0],
    ['李佩芬', '報名問題', '報名資安意識課程時一直顯示名額已滿，但課程頁面寫還有名額，請協助確認。', '', 1],
    ['張文彬', '帳號問題', '我們學校換了新的信箱網域，舊帳號的信箱可以改成新的嗎？研習時數會不會不見？', '可以的，請提供新舊信箱與服務單位，我們會協助轉移，研習時數會一併保留。', 3],
    ['吳淑惠', '合作提案', '本校想為全校教職員辦理客製化的資安意識課程，請問是否可以到校授課？', '', 2],
    ['陳俊男', '課程諮詢', 'CISSP 衝刺班的模擬考題是否為最新版考綱？', '是的，模擬考題已依最新考綱更新，並附有詳細解析。', 6],
    ['黃美玲', '其他', '證書上的服務單位寫錯了，可以重新產生嗎？', '', 4],
    ['許志成', '報名問題', '備取之後多久會知道有沒有遞補上？', '開課前 3 日會完成最後一次遞補，屆時會以 Email 通知，也可以在報名紀錄查看狀態。', 8],
    ['林雅琪', '課程諮詢', '線上課程有沒有字幕？我們學校有聽障同仁想參加。', '', 5],
  ]
  await exec(conn, 'INSERT INTO messages (sandbox_id, name, email, phone, topic, content, status, reply, replied_by, created_at, replied_at) VALUES ?', [
    MSG.map(([nm, topic, content, reply, ago], i) => [sbx, nm, `contact${i + 1}@example.edu.tw`, i % 2 ? '' : `09${30 + i}-000-${100 + i}`, topic, content, reply ? 'replied' : 'new', reply || null, reply ? admin : null, pastAt(-ago, 10 + i, 10 + i), reply ? pastAt(-ago + 1, 15, i) : null]),
  ])

  // ---- 操作紀錄
  const LOGS: [number, string, string, string][] = [
    [30, '新增課程', 'CS-C303 ISO 27001 主導稽核員培訓', '草稿 → 開放報名'], [21, '審核報名', 'CS-W403 社交工程演練規劃', '正取 30 人、未錄取 2 人'], [14, '發布消息', '結訓證書改為電子證書', '置頂'],
    [9, '修改課程', 'CS-C301 CISSP 認證衝刺班', '名額 30 → 35'], [6, '審核報名', 'CS-A201 網頁應用程式滲透測試入門', '正取 26 人、備取 4 人'], [5, '回覆訊息', '陳俊男', '課程諮詢'],
    [3, '回覆訊息', '張文彬', '帳號問題'], [2, '修改常見問題', '一個人可以同時報名幾門課？', '更新回答內容'], [1, '停權', studentName(27), '帳號共用'], [0, '登入', DEMO_ADMIN.name, '後台登入'],
  ]
  await exec(conn, 'INSERT INTO admin_logs (sandbox_id, user_id, action, target, detail, created_at) VALUES ?', [LOGS.map(([ago, a, t, d], i) => [sbx, admin, a, t, d, pastAt(-ago, 9 + i % 8, LOGS.length - i)])])
}

export function newsBody(title: string, summary: string, cat: string) {
  const extra: Record<string, string> = {
    招生: '報名方式：請登入平台後，至「課程專區」選擇課程並點選「立即報名」。報名截止後 5 個工作天內公布審核結果。\n\n報名資格：各級學校教職員與教育行政機關人員，部分進階課程會優先錄取業務相關人員。',
    公告: '如有任何問題，歡迎透過「聯絡我們」與平台客服聯繫，我們會在 2 個工作天內回覆。',
    活動: '活動採線上報名，名額有限，額滿為止。活動當天請攜帶身分證明文件以利報到。',
    成果: '感謝所有參與的學校與講師。完整報告請至平台下載專區取得，歡迎引用並註明出處。',
  }
  return `${summary}\n\n${title}的相關說明如下：本平台持續依據校園資安人才培育需求，規劃各類訓練與活動，協助學校建立可持續運作的資安能力。\n\n${extra[cat] ?? ''}`
}

export interface Sandbox { id: string; lastSeenAt: Date; permanent: boolean }

const parseDt = (v: unknown) => new Date(String(v).replace(' ', 'T') + 'Z')

export async function createSandbox(ip: string): Promise<Sandbox> {
  const count = async () => Number((await q<{ n: number }>(pool, 'SELECT COUNT(*) AS n FROM sandboxes WHERE permanent = 0'))[0].n)
  if ((await count()) >= config.MAX_SANDBOXES) {
    await purgeExpired()
    // 還是滿的：把最久沒用的訪客沙盒讓出來（站長的正式資料不會被動到），不讓新訪客看到「人數過多」
    const over = (await count()) - config.MAX_SANDBOXES + 1
    if (over > 0) {
      const old = await q<{ id: string }>(pool, 'SELECT id FROM sandboxes WHERE permanent = 0 ORDER BY last_seen_at LIMIT ?', [Math.min(over, 50)])
      if (old.length) await exec(pool, 'DELETE FROM sandboxes WHERE permanent = 0 AND id IN (?)', [old.map((r) => r.id)])
      logger.info({ count: old.length }, '沙盒已滿，清出最久未使用的訪客沙盒')
    }
  }
  const id = randomBytes(16).toString('base64url')
  const ipHash = createHash('sha256').update(ip + config.JWT_SECRET).digest('hex').slice(0, 16)
  await tx(async (conn) => {
    await exec(conn, 'INSERT INTO sandboxes (id, ip_hash) VALUES (?, ?)', [id, ipHash])
    await seedSandbox(conn, id)
  })
  await exec(pool, "INSERT INTO counters (k, n) VALUES ('visits', 1) ON DUPLICATE KEY UPDATE n = n + 1")
  logger.info({ sbx: id.slice(0, 6) }, '建立訪客沙盒')
  return { id, lastSeenAt: new Date(), permanent: false }
}

export async function findSandbox(id: string): Promise<Sandbox | null> {
  const [r] = await q(pool, 'SELECT id, created_at, last_seen_at, permanent FROM sandboxes WHERE id = ?', [id])
  if (!r) return null
  const last = parseDt(r.last_seen_at)
  const permanent = !!Number(r.permanent)
  // 從建立那天算起：常來的訪客也會換到新的一份，示範的訂單、公告才不會越放越舊
  if (!permanent && Date.now() - parseDt(r.created_at).getTime() > config.SANDBOX_TTL_HOURS * 3600e3) return null
  return { id: r.id as string, lastSeenAt: last, permanent }
}

export const touchSandbox = (id: string) => exec(pool, 'UPDATE sandboxes SET last_seen_at = ? WHERE id = ?', [new Date(), id])

/**
 * 站長的正式資料：第一次使用時以示範資料為底建立一份永久沙盒，
 * 其他示範帳號一律改成隨機密碼（無法登入），管理者帳號改成站長；
 * 之後每次都以環境變數的信箱與密碼為準同步。
 */
export async function ownerSandbox(): Promise<Sandbox> {
  if (!config.ownerPassword) throw new HttpError(400, '這個網站沒有啟用站長登入', 'NO_OWNER')
  let [r] = await q(pool, 'SELECT id, last_seen_at FROM sandboxes WHERE permanent = 1 ORDER BY created_at, id LIMIT 1')
  if (!r) {
    const id = randomBytes(16).toString('base64url')
    await tx(async (conn) => {
      await exec(conn, "INSERT INTO sandboxes (id, ip_hash, permanent) VALUES (?, 'owner', 1)", [id])
      await seedSandbox(conn, id)
      const users = await q<{ id: number; role: string }>(conn, 'SELECT id, role FROM users WHERE sandbox_id = ? ORDER BY id', [id])
      const owner = users.find((u) => u.role === 'admin')!
      const locked = await bcrypt.hash(randomBytes(24).toString('base64url'), 4)
      await exec(conn, 'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE sandbox_id = ? AND id <> ?', [locked, id, owner.id])
      await exec(conn, "UPDATE users SET email = ?, name = '站長', password_hash = ?, status = 'active', verified = 1 WHERE id = ?", [config.OWNER_EMAIL, await bcrypt.hash(config.ownerPassword, BCRYPT_COST), owner.id])
    })
    logger.info('已建立站長的正式資料')
    ;[r] = await q(pool, 'SELECT id, last_seen_at FROM sandboxes WHERE permanent = 1 ORDER BY created_at, id LIMIT 1')
  }
  const sbx = r.id as string
  const owner = await ownerUser(sbx)
  if (owner) {
    if (owner.email !== config.OWNER_EMAIL) {
      const [taken] = await q(pool, 'SELECT 1 FROM users WHERE sandbox_id = ? AND email = ? AND id <> ?', [sbx, config.OWNER_EMAIL, owner.id])
      if (!taken) await exec(pool, 'UPDATE users SET email = ? WHERE id = ?', [config.OWNER_EMAIL, owner.id])
    }
    if (!(await bcrypt.compare(config.ownerPassword, owner.password_hash))) {
      await exec(pool, 'UPDATE users SET password_hash = ?, token_version = token_version + 1, failed_attempts = 0, locked_until = NULL WHERE id = ?', [await bcrypt.hash(config.ownerPassword, BCRYPT_COST), owner.id])
    }
  }
  return { id: sbx, lastSeenAt: parseDt(r.last_seen_at), permanent: true }
}

/** 永久沙盒裡的站長帳號（最早建立的管理者） */
export async function ownerUser(sbx: string) {
  const [u] = await q<{ id: number; email: string; password_hash: string }>(pool, "SELECT id, email, password_hash FROM users WHERE sandbox_id = ? AND role = 'admin' ORDER BY id LIMIT 1", [sbx])
  return u ?? null
}

/** 重設示範資料：刪掉整個沙盒的資料重新寫入（站長的正式資料不能重設） */
export async function resetSandbox(id: string) {
  const [r] = await q(pool, 'SELECT permanent FROM sandboxes WHERE id = ?', [id])
  if (r && Number(r.permanent)) throw new HttpError(403, '正式資料不能重設', 'FORBIDDEN')
  await tx(async (conn) => {
    for (const t of ['enrollments', 'courses', 'teachers', 'news', 'faqs', 'messages', 'admin_logs', 'users']) await exec(conn, `DELETE FROM ${t} WHERE sandbox_id = ?`, [id])
    await seedSandbox(conn, id)
    await exec(conn, 'UPDATE sandboxes SET created_at = ? WHERE id = ?', [new Date(), id])
  })
}

export async function purgeExpired() {
  const before = new Date(Date.now() - config.SANDBOX_TTL_HOURS * 3600e3)
  const res = await exec(pool, 'DELETE FROM sandboxes WHERE permanent = 0 AND created_at < ?', [before])
  if (res.affectedRows) logger.info({ count: res.affectedRows }, '已清除過期沙盒')
  return res.affectedRows
}
