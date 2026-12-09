// 登入憑證：JWT 放在 httpOnly cookie；「記住我」30 天，否則閒置 2 小時失效；每次驗證都回資料庫確認帳號
import jwt from 'jsonwebtoken'
import type { NextFunction, Request, Response } from 'express'
import { config } from '../config'
import { pool, q } from '../db/pool'
import { COOKIE, httpOnly } from '../lib/cookies'
import { forbidden, unauthorized } from '../lib/errors'

interface Claims { sub: string; sbx: string; ver: number; rem: 0 | 1; iat: number }

const IDLE_MS = () => config.SESSION_IDLE_MINUTES * 60e3
const REMEMBER_MS = 30 * 86400e3

export function issueSession(res: Response, user: { id: number; token_version: number }, sbx: string, remember: boolean) {
  const ttl = remember ? REMEMBER_MS : IDLE_MS()
  const token = jwt.sign({ sbx, ver: user.token_version, rem: remember ? 1 : 0 }, config.JWT_SECRET, {
    subject: String(user.id),
    expiresIn: Math.round(ttl / 1000),
    algorithm: 'HS256',
  })
  res.cookie(COOKIE.session, token, httpOnly(ttl))
}

export const clearSession = (res: Response) => res.clearCookie(COOKIE.session, { path: '/' })

/** 有登入就帶出使用者，沒有也不擋 */
export async function loadUser(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE.session]
  if (!token || !req.sandbox) return next()
  let claims: Claims
  try {
    claims = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] }) as Claims
  } catch {
    clearSession(res)
    return next()
  }
  if (claims.sbx !== req.sandbox.id) return next()
  const [u] = await q(pool, 'SELECT id, email, name, verified, token_version, role, status FROM users WHERE id = ? AND sandbox_id = ?', [Number(claims.sub), req.sandbox.id])
  if (!u || u.token_version !== claims.ver || u.status !== 'active') {
    clearSession(res)
    return next()
  }
  req.user = { id: u.id as number, email: u.email as string, name: u.name as string, verified: !!u.verified, role: u.role as 'student' | 'admin' }
  // 滑動期限：超過 5 分鐘就換發
  if (Date.now() / 1000 - claims.iat > 300) issueSession(res, { id: req.user.id, token_version: claims.ver }, req.sandbox.id, !!claims.rem)
  next()
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw unauthorized()
  next()
}

/** 只允許指定角色（學員專區、管理後台） */
export const requireRole = (...roles: ('student' | 'admin')[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) throw unauthorized()
  if (!roles.includes(req.user.role)) throw forbidden('這個帳號沒有權限使用這項功能')
  next()
}
