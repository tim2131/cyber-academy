import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { ORG_TYPES, registerSchema, forgotSchema, resetSchema, type Role } from '@cta/shared'
import { api, ApiError } from '../../lib/api'
import { useTitle } from '../../lib/hooks'
import { useSession, homeOf, type Me, type Mode } from '../../lib/session'
import { I, Field, PwInput, PwMeter, useToast } from '../../components/ui'
import { SecTitle } from '../../components/layout'

function Shell({ children, zh, en }: { children: ReactNode; zh: string; en: string }) {
  return (
    <section className="sheet-wrap">
      <div className="container-xl" style={{ maxWidth: 680 }}>
        <motion.div className="sheet" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <SecTitle zh={zh} en={en} />
          <div className="mx-auto" style={{ maxWidth: 460 }}>{children}</div>
        </motion.div>
      </div>
    </section>
  )
}
const issues = (e: { issues: { path: PropertyKey[]; message: string }[] }) => { const m: Record<string, string> = {}; for (const i of e.issues) m[String(i.path[0])] ??= i.message; return m }

type Pick = Role | 'owner'
export function Login() {
  useTitle('會員登入')
  const { accounts, password, setMe, me, ready, mode, ownerLogin, ownerEmail, refresh } = useSession()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const next = sp.get('next')
  const [role, setRole] = useState<Pick>(() => { const r = sp.get('role'); return r === 'admin' || r === 'student' || (r === 'owner' && ownerLogin) ? r : mode === 'owner' && ownerLogin ? 'owner' : 'student' })
  const owner = role === 'owner'
  const acc = owner ? undefined : accounts.find((a) => a.role === role)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [remember, setRemember] = useState(true)
  useEffect(() => {
    // 示範帳號預先填好帳密；站長登入只帶入信箱，密碼由站長自己輸入
    if (owner) { setEmail(ownerEmail); setPw(''); setErr('') } else if (acc) { setEmail(acc.email); setPw(password); setErr('') }
  }, [acc, password, owner, ownerEmail])
  useEffect(() => { if (ready && me) nav(next && next.startsWith(homeOf(me.role)) ? next : homeOf(me.role), { replace: true }) }, [ready, me]) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !pw) { setErr('請輸入帳號與密碼'); return }
    setBusy(true); setErr('')
    try {
      const r = await api.post<{ me: Me; mode: Mode }>('/auth/login', { email, password: pw, remember, ...(owner ? { owner: true } : {}) })
      if (r.mode !== mode) await refresh() // 在示範資料與正式資料之間切換
      setMe(r.me)
      nav(next && (next.startsWith(homeOf(r.me.role)) || next.startsWith('/courses')) ? next : homeOf(r.me.role), { replace: true })
    } catch (er) {
      if (er instanceof ApiError && er.code === 'UNVERIFIED') { nav(`/register/done?email=${encodeURIComponent(email)}`); return }
      setErr(er instanceof ApiError ? er.message : '登入失敗')
    } finally { setBusy(false) }
  }
  const picks: { role: Pick; label: string; name: string; icon: string }[] = [
    ...(accounts.length ? accounts : [{ role: 'student' as Role, label: '學員', name: '' }, { role: 'admin' as Role, label: '管理者', name: '' }]).map((a) => ({ role: a.role, label: a.label, name: a.name || '…', icon: a.role === 'admin' ? 'user-gear' : 'user-graduate' })),
    ...(ownerLogin ? [{ role: 'owner' as Pick, label: '站長', name: '正式資料', icon: 'user-shield' }] : []),
  ]
  return (
    <Shell zh="會員登入" en="Member Login">
      <p className="text-secondary text-center mb-4">{owner ? '站長登入後進入正式資料，所有修改都會永久保存。' : '示範網站已預先填好帳密，選擇身分後直接按「登入」。'}</p>
      <div className={`role-pick mb-4${picks.length > 2 ? ' is-3' : ''}`} role="radiogroup" aria-label="選擇身分">
        {picks.map((a) => (
          <button key={a.role} type="button" role="radio" aria-checked={role === a.role} className={role === a.role ? 'on' : ''} onClick={() => setRole(a.role)}>
            <span className="ic"><I n={a.icon} /></span>
            <span className="min-w-0"><b>{a.label}</b><small className="text-truncate d-block">{a.name}</small></span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        {(acc || owner) && <motion.div key={role} className="small text-secondary mb-3 p-3 rounded-3 bg-teal-soft" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <I n={owner ? 'shield-halved' : 'circle-info'} className="text-teal me-1" />{owner ? '正式資料與訪客的示範資料完全分開，不會被自動清除。' : acc!.hint}
        </motion.div>}
      </AnimatePresence>
      <form onSubmit={submit} noValidate>
        <Field label="電子信箱"><input className="form-control" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
        <Field label="密碼"><PwInput value={pw} onChange={setPw} /></Field>
        <div className="d-flex justify-content-between align-items-center mb-3 small">
          <div className="form-check mb-0"><input className="form-check-input" type="checkbox" id="rm" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><label className="form-check-label" htmlFor="rm">保持登入</label></div>
          {!owner && <Link to="/forgot">忘記密碼？</Link>}
        </div>
        {err && <div className="alert alert-danger py-2 small">{err}</div>}
        <button className="btn btn-primary btn-lg w-100" disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : <I n="right-to-bracket" />}以{owner ? '站長' : acc?.label ?? ''}身分登入</button>
      </form>
      {!owner && <p className="text-center text-secondary small mt-4 mb-0">還沒有帳號？<Link to="/register" className="fw-semibold">免費註冊</Link></p>}
    </Shell>
  )
}

export function Register() {
  useTitle('註冊帳號')
  const nav = useNavigate()
  const toast = useToast()
  const [f, setF] = useState({ email: '', password: '', confirm: '', name: '', phone: '', org: '', orgType: '', jobTitle: '', agree: false })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f, v: string | boolean) => { setF({ ...f, [k]: v }); setErrs({ ...errs, [k]: '' }) }
  const inp = (k: keyof typeof f, props: Record<string, unknown> = {}) => <input className={`form-control${errs[k] ? ' is-invalid' : ''}`} value={f[k] as string} onChange={(e) => set(k, e.target.value)} {...props} />
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = registerSchema.safeParse(f)
    if (!r.success) { setErrs(issues(r.error)); return }
    setBusy(true)
    try {
      const res = await api.post<{ email: string; verifyToken: string }>('/auth/register', r.data)
      nav(`/register/done?email=${encodeURIComponent(res.email)}&token=${res.verifyToken}`)
    } catch (er) { if (er instanceof ApiError) { setErrs(er.fields); toast(er.message, true) } }
    finally { setBusy(false) }
  }
  return (
    <Shell zh="註冊帳號" en="Create Account">
      <p className="text-secondary text-center mb-4">註冊後完成信箱驗證即可報名課程。示範環境不會真的寄信，驗證連結會直接顯示在畫面上。</p>
      <form onSubmit={submit} noValidate>
        <h2 className="h6 text-secondary mb-3"><I n="key" className="me-2 text-teal" />帳號資料</h2>
        <Field label="電子信箱" req error={errs.email} hint="將作為登入帳號">{inp('email', { type: 'email', autoComplete: 'email', placeholder: 'name@school.edu.tw' })}</Field>
        <div className="row gx-3">
          <div className="col-sm-6"><Field label="密碼" req error={errs.password}><PwInput value={f.password} onChange={(v) => set('password', v)} invalid={!!errs.password} autoComplete="new-password" />{!errs.password && <PwMeter v={f.password} />}</Field></div>
          <div className="col-sm-6"><Field label="確認密碼" req error={errs.confirm}><PwInput value={f.confirm} onChange={(v) => set('confirm', v)} invalid={!!errs.confirm} autoComplete="new-password" /></Field></div>
        </div>
        <h2 className="h6 text-secondary mb-3 mt-2"><I n="id-card" className="me-2 text-teal" />個人與服務單位</h2>
        <div className="row gx-3">
          <div className="col-sm-6"><Field label="姓名" req error={errs.name}>{inp('name', { autoComplete: 'name' })}</Field></div>
          <div className="col-sm-6"><Field label="聯絡電話" req error={errs.phone}>{inp('phone', { autoComplete: 'tel', placeholder: '0912-345-678' })}</Field></div>
          <div className="col-sm-6"><Field label="單位類型" req error={errs.orgType}><select className={`form-select${errs.orgType ? ' is-invalid' : ''}`} value={f.orgType} onChange={(e) => set('orgType', e.target.value)}><option value="">請選擇</option>{ORG_TYPES.map((o) => <option key={o}>{o}</option>)}</select></Field></div>
          <div className="col-sm-6"><Field label="職稱" req error={errs.jobTitle}>{inp('jobTitle', { placeholder: '例如：資訊組長' })}</Field></div>
        </div>
        <Field label="服務單位" req error={errs.org}>{inp('org', { placeholder: '例如：示範大學 資訊處' })}</Field>
        <div className="form-check mb-3"><input className={`form-check-input${errs.agree ? ' is-invalid' : ''}`} type="checkbox" id="ag" checked={f.agree} onChange={(e) => set('agree', e.target.checked)} /><label className="form-check-label small" htmlFor="ag">我已閱讀並同意服務條款與隱私權政策</label>{errs.agree && <div className="invalid-feedback d-block">{errs.agree}</div>}</div>
        <button className="btn btn-primary btn-lg w-100" disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : <I n="user-plus" />}建立帳號</button>
      </form>
      <p className="text-center text-secondary small mt-4 mb-0">已經有帳號？<Link to="/login" className="fw-semibold">登入</Link></p>
    </Shell>
  )
}

function Done({ icon, tone = 'green', title, children }: { icon: string; tone?: 'green' | 'teal' | 'coral'; title: string; children: ReactNode }) {
  const st = tone === 'teal' ? { background: 'var(--teal-soft)', color: 'var(--teal)' } : tone === 'coral' ? { background: 'rgba(217,71,47,.12)', color: 'var(--coral)' } : undefined
  return (
    <section className="sheet-wrap"><div className="container-xl" style={{ maxWidth: 620 }}>
      <motion.div className="panel ok-card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <motion.div className="ic" style={st} initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 280, damping: 14, delay: 0.1 }}><I n={icon} /></motion.div>
        <h1 className="h3">{title}</h1>{children}
      </motion.div>
    </div></section>
  )
}
export function RegisterDone() {
  useTitle('註冊成功')
  const [sp] = useSearchParams()
  const email = sp.get('email') ?? '', token = sp.get('token')
  return (
    <Done icon="envelope-circle-check" title="註冊成功，請驗證信箱">
      <p className="text-secondary">驗證信已寄到 <b className="text-ink">{email}</b>，點擊信中的連結即可啟用帳號。</p>
      {token ? <div className="p-3 rounded-4 bg-teal-soft text-start small mb-3"><b className="d-block mb-1"><I n="flask" className="me-1 text-teal" />示範環境</b>不會真的寄信，請直接點下方按鈕模擬「點擊驗證連結」。</div>
        : <p className="small text-secondary">沒收到信？請檢查垃圾郵件匣，或重新註冊。</p>}
      <div className="d-flex flex-wrap justify-content-center gap-2">{token && <Link to={`/verify?token=${token}`} className="btn btn-primary btn-lg"><I n="link" />開啟驗證連結</Link>}<Link to="/" className="btn btn-light btn-lg">回首頁</Link></div>
    </Done>
  )
}
export function Verify() {
  useTitle('信箱驗證')
  const [sp] = useSearchParams()
  const [st, setSt] = useState<'wait' | 'ok' | 'err'>('wait')
  const [msg, setMsg] = useState('')
  useEffect(() => { api.post('/auth/verify', { token: sp.get('token') ?? '' }).then(() => setSt('ok')).catch((e) => { setSt('err'); setMsg(e.message) }) }, [sp])
  if (st === 'wait') return <section className="section text-center"><span className="spinner-border text-primary" /></section>
  return st === 'ok'
    ? <Done icon="circle-check" title="信箱驗證完成"><p className="text-secondary">帳號已啟用，現在可以登入並報名課程了。</p><Link to="/login" className="btn btn-primary btn-lg"><I n="right-to-bracket" />前往登入</Link></Done>
    : <Done icon="link-slash" tone="coral" title="驗證連結無效"><p className="text-secondary">{msg || '連結可能已過期或已使用過。'}</p><Link to="/register" className="btn btn-primary btn-lg">重新註冊</Link></Done>
}
export function Forgot() {
  useTitle('忘記密碼')
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<{ token?: string } | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = forgotSchema.safeParse({ email })
    if (!r.success) { setErr(r.error.issues[0].message); return }
    setBusy(true)
    try { const res = await api.post<{ resetToken?: string }>('/auth/forgot', r.data); setSent({ token: res.resetToken }) }
    catch (er) { setErr(er instanceof ApiError ? er.message : '送出失敗') } finally { setBusy(false) }
  }
  if (sent) return (
    <Done icon="paper-plane" tone="teal" title="重設密碼信已寄出">
      <p className="text-secondary">如果 <b className="text-ink">{email}</b> 有註冊過，30 分鐘內會收到重設密碼的連結。</p>
      {sent.token && <div className="p-3 rounded-4 bg-teal-soft text-start small mb-3"><b className="d-block mb-1"><I n="flask" className="me-1 text-teal" />示範環境</b>不會真的寄信，請點下方按鈕模擬「點擊重設連結」。</div>}
      <div className="d-flex flex-wrap justify-content-center gap-2">{sent.token && <Link to={`/reset?token=${sent.token}`} className="btn btn-primary btn-lg"><I n="link" />開啟重設連結</Link>}<Link to="/login" className="btn btn-light btn-lg">回登入</Link></div>
    </Done>
  )
  return (
    <section className="sheet-wrap"><div className="container-xl" style={{ maxWidth: 620 }}>
      <motion.div className="panel p-4 p-md-5" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div className="ic-top d-grid mb-3" style={{ width: 56, height: 56, borderRadius: 16, placeItems: 'center', background: 'var(--teal-soft)', color: 'var(--teal)', fontSize: '1.4rem' }}><I n="key" /></div>
        <h1 className="h3">忘記密碼</h1>
        <p className="text-secondary mb-2">輸入註冊時的電子信箱，我們會寄送重設密碼的連結。</p>
        <div className="d-flex flex-wrap align-items-baseline gap-1 small text-secondary mb-3"><span>示範帳號（點一下自動填入）：</span><button type="button" className="btn btn-link btn-sm p-0" onClick={() => { setEmail('student@example.com'); setErr('') }}>student@example.com</button></div>
        <form onSubmit={submit} noValidate>
          <Field label="電子信箱" error={err}><input className={`form-control form-control-lg${err ? ' is-invalid' : ''}`} type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} autoComplete="email" /></Field>
          <button className="btn btn-primary btn-lg w-100" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}寄送重設連結</button>
        </form>
        <p className="text-center small mt-4 mb-0"><Link to="/login"><I n="arrow-left" className="me-1" />回到登入</Link></p>
      </motion.div>
    </div></section>
  )
}
export function Reset() {
  useTitle('重設密碼')
  const [sp] = useSearchParams()
  const loc = useLocation()
  const [f, setF] = useState({ password: '', confirm: '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = resetSchema.safeParse({ ...f, token: sp.get('token') ?? '' })
    if (!r.success) { const m = issues(r.error); if (m.token) m.password = '重設連結無效，請重新申請'; setErrs(m); return }
    setBusy(true)
    try { await api.post('/auth/reset', r.data); setOk(true) }
    catch (er) { setErrs({ password: er instanceof ApiError ? er.message : '重設失敗' }) } finally { setBusy(false) }
  }
  if (ok) return <Done icon="shield-halved" title="密碼已更新"><p className="text-secondary">請用新密碼重新登入。</p><Link to="/login" className="btn btn-primary btn-lg"><I n="right-to-bracket" />前往登入</Link></Done>
  return (
    <section className="sheet-wrap" key={loc.key}><div className="container-xl" style={{ maxWidth: 620 }}>
      <motion.div className="panel p-4 p-md-5" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="h3">設定新密碼</h1><p className="text-secondary">請設定至少 8 碼、包含英文與數字的新密碼。</p>
        <form onSubmit={submit} noValidate>
          <Field label="新密碼" error={errs.password}><PwInput value={f.password} onChange={(v) => { setF({ ...f, password: v }); setErrs({}) }} invalid={!!errs.password} autoComplete="new-password" />{!errs.password && <PwMeter v={f.password} />}</Field>
          <Field label="確認新密碼" error={errs.confirm}><PwInput value={f.confirm} onChange={(v) => { setF({ ...f, confirm: v }); setErrs({}) }} invalid={!!errs.confirm} autoComplete="new-password" /></Field>
          <button className="btn btn-primary btn-lg w-100" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}更新密碼</button>
        </form>
      </motion.div>
    </div></section>
  )
}
