// 站長模式：正式資料永久保存、與訪客示範資料分開；示範帳號進不去正式資料
import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, FAQ_CATEGORIES } from '@cta/shared'
import { createApp } from '../src/app'
import { config } from '../src/config'
import { migrate } from '../src/db/migrate'
import { exec, pool, q } from '../src/db/pool'
import { purgeExpired } from '../src/services/sandbox'

let app: ReturnType<typeof createApp>
const PW = 'Owner-Test-Pass-2026x'
beforeAll(async () => { await migrate(); app = createApp() })

async function guest() {
  const agent = request.agent(app)
  const r = await agent.get('/api/session').expect(200)
  return { agent, csrf: r.body.csrf as string, body: r.body }
}
const ownerLogin = (g: Awaited<ReturnType<typeof guest>>, password = PW) =>
  g.agent.post('/api/auth/login').set('x-csrf-token', g.csrf).send({ email: config.OWNER_EMAIL, password, owner: true })

describe('站長模式', () => {
  it('進站資訊：示範模式提供示範帳號，並告知可用站長登入', async () => {
    const g = await guest()
    expect(g.body.mode).toBe('demo')
    expect(g.body.ownerLogin).toBe(true)
    expect(g.body.accounts.length).toBe(2)
  })

  it('站長登入後進入正式資料，修改會保留，訪客看不到', async () => {
    const g = await guest()
    await ownerLogin(g, 'wrong-password-123').expect(401)
    const r = await ownerLogin(g).expect(200)
    expect(r.body.me.role).toBe('admin')
    expect(r.body.mode).toBe('owner')
    const s = await g.agent.get('/api/session').expect(200)
    expect(s.body.mode).toBe('owner')
    expect(s.body.accounts).toEqual([])
    expect(s.body.password).toBe('')
    const csrf = s.body.csrf as string

    // 在正式資料新增一則常見問題
    const mark = `站長測試 ${Date.now()}`
    await g.agent.post('/api/admin/faqs').set('x-csrf-token', csrf).send({ category: FAQ_CATEGORIES[0], q: mark, a: '這是站長在正式資料新增的內容。' }).expect(201)
    const [{ sandbox_id: sbx }] = await q<{ sandbox_id: string }>(pool, 'SELECT sandbox_id FROM faqs WHERE q = ?', [mark])
    const [row] = await q(pool, 'SELECT permanent FROM sandboxes WHERE id = ?', [sbx])
    expect(Number(row.permanent)).toBe(1)

    // 很久沒用也不會被清除
    await exec(pool, 'UPDATE sandboxes SET created_at = ?, last_seen_at = ? WHERE id = ?', [new Date(Date.now() - 400 * 86400e3), new Date(Date.now() - 400 * 86400e3), sbx])
    await purgeExpired()
    expect((await q(pool, 'SELECT 1 FROM sandboxes WHERE id = ?', [sbx])).length).toBe(1)
    await g.agent.get('/api/session').expect(200).then((x) => expect(x.body.mode).toBe('owner'))

    // 另一位訪客看到的是自己的示範資料
    const other = await guest()
    expect(other.body.mode).toBe('demo')
    const faqs = await other.agent.get('/api/faqs').expect(200)
    expect(JSON.stringify(faqs.body)).not.toContain(mark)

    // 正式資料不能重設、不能改站長密碼、不開放示範用的註冊與忘記密碼
    await g.agent.post('/api/demo/reset').set('x-csrf-token', csrf).expect(403)
    await g.agent.post('/api/auth/password').set('x-csrf-token', csrf).send({ current: PW, next: 'Another-Pass-2026!', confirm: 'Another-Pass-2026!' }).expect(400)
    await g.agent.post('/api/auth/forgot').set('x-csrf-token', csrf).send({ email: config.OWNER_EMAIL }).expect(403)

    // 登出後離開正式資料
    await g.agent.post('/api/auth/logout').set('x-csrf-token', csrf).expect(200)
    const after = await g.agent.get('/api/session').expect(200)
    expect(after.body.mode).toBe('demo')
    expect(after.body.me).toBeNull()
  })

  it('示範帳號無法登入正式資料', async () => {
    const g = await guest()
    for (const a of DEMO_ACCOUNTS) {
      const r = await g.agent.post('/api/auth/login').set('x-csrf-token', g.csrf).send({ email: a.email, password: DEMO_PASSWORD, owner: true })
      expect(r.status).toBe(401)
    }
  })

  it('同一份正式資料：再次登入仍是同一個沙盒', async () => {
    const a = await guest(); await ownerLogin(a).expect(200)
    const b = await guest(); await ownerLogin(b).expect(200)
    const rows = await q(pool, 'SELECT id FROM sandboxes WHERE permanent = 1')
    expect(rows.length).toBe(1)
  })

  it('訪客示範資料預設保留 30 天', () => {
    expect(config.SANDBOX_TTL_HOURS).toBe(720)
  })
})
