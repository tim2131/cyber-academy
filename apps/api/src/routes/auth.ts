// 帳號：進站、登入登出、註冊與信箱驗證、忘記密碼、改密碼、個人資料
import { randomBytes } from 'node:crypto'
import { Router, type Request } from 'express'
import bcrypt from 'bcryptjs'
import {
  changePasswordSchema, DEMO_ACCOUNTS, DEMO_PASSWORD, forgotSchema, loginSchema, profileSchema, registerSchema, resetSchema, verifySchema, type Me,
} from '@cta/shared'
import { exec, pool, q, type Row } from '../db/pool'
import { conflict, HttpError, unauthorized } from '../lib/errors'
import { clearSession, issueSession, requireAuth } from '../middleware/auth'
import { issueCsrf } from '../middleware/csrf'
import { loginLimiter, sandboxLimiter } from '../middleware/rateLimit'
import { ensureSandbox, requireSandbox } from '../middleware/sandbox'
import { body } from '../middleware/validate'
import { BCRYPT_COST, resetSandbox } from '../services/sandbox'

export const MAX_FAILED = 5
export const LOCK_MINUTES = 15
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-not-a-password', 4)
const token = () => randomBytes(32).toString('base64url')
const dt = (v: unknown) => new Date(String(v).replace(' ', 'T') + 'Z')

export const toMe = (u: Row): Me => ({
  email: u.email as string, name: u.name as string, phone: u.phone as string, org: u.org as string, orgType: u.org_type as string,
  jobTitle: u.job_title as string, verified: !!u.verified, role: (u.role as Me['role']) || 'student', createdAt: dt(u.created_at).toISOString(),
})
const userById = async (req: Request) => (await q(pool, 'SELECT * FROM users WHERE id = ?', [req.user!.id]))[0]

export async function log(req: Request, action: string, target: string, detail: string) {
  await exec(pool, 'INSERT INTO admin_logs (sandbox_id, user_id, action, target, detail) VALUES (?, ?, ?, ?, ?)', [req.sandbox!.id, req.user?.id ?? null, action.slice(0, 16), target.slice(0, 60), detail.slice(0, 200)])
}

export const authRouter = Router()

/** 進站：建立（或沿用）訪客沙盒、發 CSRF token、回傳目前登入者與示範帳號 */
authRouter.get('/session', sandboxLimiter, ensureSandbox, async (req, res) => {
  const csrf = issueCsrf(req, res)
  const me = req.user ? toMe(await userById(req)) : null
  // 瀏覽人次：每次開啟網站（載入一次）累加一次，全站共用的真實計數
  await exec(pool, "INSERT INTO counters (k, n) VALUES ('views', 1) ON DUPLICATE KEY UPDATE n = n + 1")
  const [v] = await q(pool, "SELECT n FROM counters WHERE k = 'views'")
  res.json({ csrf, me, password: DEMO_PASSWORD, accounts: DEMO_ACCOUNTS, visits: Number(v?.n ?? 0) })
})

authRouter.post('/auth/login', loginLimiter, requireSandbox, async (req, res) => {
  const { email, password, remember } = body(req, loginSchema)
  const [u] = await q(pool, 'SELECT * FROM users WHERE sandbox_id = ? AND email = ?', [req.sandbox!.id, email])
  const locked = u?.locked_until ? dt(u.locked_until) : null
  if (u && locked && locked.getTime() > Date.now()) throw new HttpError(423, `密碼錯誤次數過多，請 ${Math.ceil((locked.getTime() - Date.now()) / 60e3)} 分鐘後再試`, 'LOCKED')
  const ok = await bcrypt.compare(password, (u?.password_hash as string) ?? DUMMY_HASH)
  if (!u || !ok) {
    if (u) {
      const n = (u.failed_attempts as number) + 1
      if (n >= MAX_FAILED) {
        await exec(pool, 'UPDATE users SET failed_attempts = 0, locked_until = ? WHERE id = ?', [new Date(Date.now() + LOCK_MINUTES * 60e3), u.id])
        throw new HttpError(423, `密碼連續錯誤 ${MAX_FAILED} 次，帳號已鎖定 ${LOCK_MINUTES} 分鐘`, 'LOCKED')
      }
      await exec(pool, 'UPDATE users SET failed_attempts = ? WHERE id = ?', [n, u.id])
      throw unauthorized(`帳號或密碼錯誤（再錯 ${MAX_FAILED - n} 次將暫時鎖定）`)
    }
    throw unauthorized('帳號或密碼錯誤')
  }
  if (u.status !== 'active') throw new HttpError(403, '這個帳號已被停權，如有疑問請透過「聯絡我們」詢問', 'SUSPENDED')
  if (!u.verified) throw new HttpError(403, '這個帳號還沒有完成信箱驗證', 'UNVERIFIED')
  await exec(pool, 'UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?', [new Date(), u.id])
  req.user = { id: u.id as number, email: u.email as string, name: u.name as string, verified: true, role: u.role as 'student' | 'admin' }
  if (u.role === 'admin') await log(req, '登入', u.name as string, '後台登入')
  issueSession(res, { id: u.id as number, token_version: u.token_version as number }, req.sandbox!.id, !!remember)
  res.json({ me: toMe(u) })
})

authRouter.post('/auth/logout', (_req, res) => {
  clearSession(res)
  res.json({ ok: true })
})

/** 註冊：示範環境不寄信，直接回傳驗證連結讓訪客點 */
authRouter.post('/auth/register', loginLimiter, requireSandbox, async (req, res) => {
  const d = body(req, registerSchema)
  const [dup] = await q(pool, 'SELECT 1 FROM users WHERE sandbox_id = ? AND email = ?', [req.sandbox!.id, d.email])
  if (dup) throw conflict('這個信箱已經註冊過了，請直接登入', { email: '這個信箱已經註冊過了' })
  const t = token()
  await exec(pool, 'INSERT INTO users (sandbox_id, email, name, phone, org, org_type, job_title, password_hash, verified, verify_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)', [
    req.sandbox!.id, d.email, d.name, d.phone, d.org, d.orgType, d.jobTitle, await bcrypt.hash(d.password, BCRYPT_COST), t,
  ])
  res.status(201).json({ email: d.email, verifyToken: t })
})

authRouter.post('/auth/verify', requireSandbox, async (req, res) => {
  const { token: t } = body(req, verifySchema)
  const r = await exec(pool, 'UPDATE users SET verified = 1, verify_token = NULL WHERE sandbox_id = ? AND verify_token = ?', [req.sandbox!.id, t])
  if (!r.affectedRows) throw new HttpError(400, '驗證連結無效或已使用過', 'BAD_TOKEN')
  res.json({ ok: true })
})

/** 忘記密碼：不論信箱是否存在都回一樣的訊息；示範環境另外附上重設連結 */
authRouter.post('/auth/forgot', loginLimiter, requireSandbox, async (req, res) => {
  const { email } = body(req, forgotSchema)
  const [u] = await q(pool, 'SELECT id FROM users WHERE sandbox_id = ? AND email = ?', [req.sandbox!.id, email])
  let resetToken: string | null = null
  if (u) {
    resetToken = token()
    await exec(pool, 'UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?', [resetToken, new Date(Date.now() + 30 * 60e3), u.id])
  }
  res.json({ ok: true, resetToken })
})

authRouter.post('/auth/reset', loginLimiter, requireSandbox, async (req, res) => {
  const d = body(req, resetSchema)
  const [u] = await q(pool, 'SELECT id, reset_expires FROM users WHERE sandbox_id = ? AND reset_token = ?', [req.sandbox!.id, d.token])
  if (!u || dt(u.reset_expires).getTime() < Date.now()) throw new HttpError(400, '重設連結無效或已過期，請重新申請', 'BAD_TOKEN')
  await exec(pool, 'UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires = NULL, token_version = token_version + 1, failed_attempts = 0, locked_until = NULL WHERE id = ?', [
    await bcrypt.hash(d.password, BCRYPT_COST), u.id,
  ])
  res.json({ ok: true })
})

authRouter.post('/auth/password', requireSandbox, requireAuth, async (req, res) => {
  const d = body(req, changePasswordSchema)
  const u = await userById(req)
  if (!(await bcrypt.compare(d.current, u.password_hash as string))) throw new HttpError(400, '目前密碼不正確', 'BAD_PASSWORD', { current: '目前密碼不正確' })
  await exec(pool, 'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [await bcrypt.hash(d.next, BCRYPT_COST), u.id])
  clearSession(res)
  res.json({ ok: true })
})

authRouter.put('/me', requireSandbox, requireAuth, async (req, res) => {
  const d = body(req, profileSchema)
  await exec(pool, 'UPDATE users SET name = ?, phone = ?, org = ?, org_type = ?, job_title = ? WHERE id = ?', [d.name, d.phone, d.org, d.orgType, d.jobTitle, req.user!.id])
  res.json({ me: toMe(await userById(req)) })
})

/** 把自己的示範環境恢復成初始資料 */
authRouter.post('/demo/reset', requireSandbox, async (req, res) => {
  await resetSandbox(req.sandbox!.id)
  clearSession(res)
  res.json({ ok: true })
})
