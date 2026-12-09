import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { FAQ_CATEGORIES, MESSAGE_TOPICS, messageSchema } from '@cta/shared'
import { api, ApiError } from '../../lib/api'
import { useFetch, useTitle } from '../../lib/hooks'
import { useSession } from '../../lib/session'
import { I, Reveal, SegTabs, Skel, Empty, ErrorBox, Field, useToast } from '../../components/ui'
import { PageHead, Sheet } from '../../components/layout'
const PARTNERS: [string, string][] = [
  ['示範大學', 'building-columns'], ['示範科技大學', 'microchip'], ['示範教育大學', 'book'], ['示範高級中學', 'school'], ['示範市教育局', 'landmark'],
  ['示範資安顧問公司', 'shield-halved'], ['示範雲端服務公司', 'cloud'], ['示範資訊學會', 'people-group'], ['示範網路中心', 'network-wired'], ['示範國民中學', 'school-flag'],
]

export function Partners() {
  useTitle('合作單位')
  const GROUPS: { t: string; icon: string; d: string; list: string[] }[] = [
    { t: '大專校院', icon: 'building-columns', d: '共同開設課程、提供實體教室與實作環境', list: ['示範大學', '示範科技大學', '示範教育大學', '示範醫護大學', '示範藝術大學', '示範海洋大學'] },
    { t: '高中職與國中小', icon: 'school', d: '推派資訊人員參訓，回饋校園實務需求', list: ['示範高級中學', '示範高級工業職業學校', '示範國民中學', '示範國民小學', '示範實驗教育學校'] },
    { t: '教育行政機關', icon: 'landmark', d: '協助推廣課程、整合研習時數', list: ['示範市教育局', '示範縣教育處', '示範區網中心'] },
    { t: '產業夥伴', icon: 'handshake', d: '提供講師、實作平台與證照考試資源', list: ['示範資安顧問公司', '示範雲端服務公司', '示範資訊學會', '示範網路安全公司'] },
  ]
  return (
    <Sheet>
      <PageHead eyebrow="Partners" title="合作單位" desc="與各級學校、教育行政機關與產業夥伴一起推動校園資安。以下皆為示範名稱。" crumbs={[['合作單位']]} />
      <section className="section">
        <div className="container-xl">
          <div className="row g-4">
            {GROUPS.map((g, i) => (
              <div key={g.t} className="col-md-6">
                <Reveal delay={(i % 2) * 0.08} className="panel h-100">
                  <div className="d-flex align-items-center gap-3 mb-3"><span className="kpi p-0 border-0" style={{ width: 'auto', height: 'auto' }}><span className="ic" style={{ width: 48, height: 48 }}><I n={g.icon} /></span></span><div><h2 className="h5 mb-0">{g.t}</h2><small className="text-secondary">{g.d}</small></div><span className="ms-auto num fs-3 fw-bold text-teal">{g.list.length}</span></div>
                  <div className="d-flex flex-wrap gap-2">{g.list.map((x) => <span key={x} className="partner-chip py-2 px-3"><I n="circle-check" />{x}</span>)}</div>
                </Reveal>
              </div>
            ))}
          </div>
          <Reveal className="mt-5"><div className="marquee"><div className="track">{[...PARTNERS, ...PARTNERS].map(([t, ic], i) => <span key={i} className="partner-chip"><I n={ic} />{t}</span>)}</div></div></Reveal>
          <Reveal className="text-center mt-5"><p className="text-secondary">想讓貴單位加入合作嗎？</p><Link to="/contact?topic=合作提案" className="btn btn-primary btn-lg"><I n="paper-plane" />提出合作提案</Link></Reveal>
        </div>
      </section>
    </Sheet>
  )
}

interface FaqT { id: number; category: string; q: string; a: string }
export function Faq() {
  useTitle('常見問題')
  const { data, error, reload } = useFetch(() => api.get<{ faqs: FaqT[] }>('/faqs'), [])
  const [cat, setCat] = useState('')
  const [kw, setKw] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const list = useMemo(() => (data?.faqs ?? []).filter((f) => (!cat || f.category === cat) && (!kw || (f.q + f.a).toLowerCase().includes(kw.toLowerCase()))), [data, cat, kw])
  const counts = useMemo(() => Object.fromEntries(FAQ_CATEGORIES.map((c) => [c, (data?.faqs ?? []).filter((f) => f.category === c).length])), [data])
  const hi = (t: string) => { if (!kw) return t; const i = t.toLowerCase().indexOf(kw.toLowerCase()); return i < 0 ? t : <>{t.slice(0, i)}<mark className="px-0" style={{ background: '#FFF1A8' }}>{t.slice(i, i + kw.length)}</mark>{t.slice(i + kw.length)}</> }
  return (
    <Sheet>
      <PageHead eyebrow="Frequently Asked Questions" title="常見問題" desc="帳號、報名、上課與證書的常見問題；找不到答案歡迎與我們聯絡。" crumbs={[['常見問題']]} />
      <section className="section-sm">
        <div className="container-xl" style={{ maxWidth: 920 }}>
          <div className="position-relative mb-3">
            <I n="magnifying-glass" className="position-absolute top-50 translate-middle-y text-secondary ms-3" />
            <input className="form-control form-control-lg" style={{ paddingLeft: '2.75rem' }} value={kw} onChange={(e) => { setKw(e.target.value); setOpen(null) }} placeholder="輸入關鍵字，例如：證書、取消、密碼" aria-label="搜尋常見問題" />
          </div>
          <div className="mb-4"><SegTabs layout="faq" value={cat} onChange={(v) => { setCat(v); setOpen(null) }} items={[{ v: '', t: '全部', n: data?.faqs.length }, ...FAQ_CATEGORIES.map((c) => ({ v: c, t: c, n: counts[c] }))]} /></div>
          {error ? <ErrorBox msg={error} onRetry={reload} /> : !data ? [0, 1, 2, 3].map((i) => <Skel key={i} h={64} r={16} className="mb-2" />) : list.length === 0 ? (
            <div className="panel"><Empty icon="circle-question" title="找不到相關問題" text="換個關鍵字，或直接留言給我們。"><Link to="/contact" className="btn btn-primary">聯絡我們</Link></Empty></div>
          ) : list.map((f, i) => (
            <motion.div key={f.id} layout className={`faq-item${open === f.id ? ' open' : ''}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}>
              <button className="q" onClick={() => setOpen(open === f.id ? null : f.id)} aria-expanded={open === f.id}><span className="qic">Q</span><span>{hi(f.q)}</span><I n="chevron-down" className="chev" /></button>
              <AnimatePresence initial={false}>
                {open === f.id && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: 'hidden' }}><div className="a"><span className="badge badge-soft-teal mb-2">{f.category}</span><div>{hi(f.a)}</div></div></motion.div>}
              </AnimatePresence>
            </motion.div>
          ))}
          <div className="panel mt-4 d-flex flex-wrap align-items-center gap-3"><span className="kpi p-0 border-0" style={{ width: 'auto' }}><span className="ic"><I n="headset" /></span></span><div className="flex-grow-1"><b>還有其他問題？</b><div className="small text-secondary">上班時間一個工作天內回覆</div></div><Link to="/contact" className="btn btn-primary">聯絡我們</Link></div>
        </div>
      </section>
    </Sheet>
  )
}

export function Contact() {
  useTitle('聯絡我們')
  const { me } = useSession()
  const toast = useToast()
  const preset = new URLSearchParams(location.search).get('topic') ?? ''
  const [f, setF] = useState({ name: me?.name ?? '', email: me?.email ?? '', phone: me?.phone ?? '', topic: (MESSAGE_TOPICS as readonly string[]).includes(preset) ? preset : '', content: '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setErrs({ ...errs, [k]: '' }) }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = messageSchema.safeParse(f)
    if (!r.success) { const m: Record<string, string> = {}; for (const i of r.error.issues) m[String(i.path[0])] ??= i.message; setErrs(m); return }
    setBusy(true)
    try { await api.post('/messages', r.data); setSent(true) }
    catch (er) { if (er instanceof ApiError) { setErrs(er.fields); toast(er.message, true) } }
    finally { setBusy(false) }
  }
  return (
    <Sheet>
      <PageHead eyebrow="Contact Us" title="聯絡我們" desc="課程諮詢、報名問題或合作提案，都可以留言給我們。" crumbs={[['聯絡我們']]} />
      <section className="section-sm">
        <div className="container-xl">
          <div className="row g-4">
            <div className="col-lg-4">
              <div className="panel h-100" style={{ background: 'linear-gradient(160deg,#0B2233,#0F3A4E)', color: '#fff', border: 0 }}>
                <h2 className="h5 text-white mb-4">聯絡資訊</h2>
                {[['location-dot', '地址', '示範市示範區學府路 100 號 資訊大樓 4 樓'], ['phone', '電話', '(02) 2000-0000 分機 1234'], ['envelope', '信箱', 'service@example.edu.tw'], ['clock', '服務時間', '週一至週五 09:00–17:00']].map(([ic, k, v]) => (
                  <div key={k} className="d-flex gap-3 mb-4"><span className="d-grid flex-none" style={{ width: 42, height: 42, borderRadius: 12, placeItems: 'center', background: 'rgba(69,191,189,.16)', color: '#45BFBD' }}><I n={ic} /></span><div><small style={{ color: 'rgba(255,255,255,.6)' }}>{k}</small><div className="fw-semibold">{v}</div></div></div>
                ))}
                <div className="small p-3 rounded-3" style={{ background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.7)' }}><I n="circle-info" className="me-1" />示範網站：地址、電話與信箱皆為虛構。</div>
              </div>
            </div>
            <div className="col-lg-8">
              <div className="panel">
                <AnimatePresence mode="wait">
                  {sent ? (
                    <motion.div key="ok" className="ok-card" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
                      <motion.div className="ic" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 15 }}><I n="paper-plane" /></motion.div>
                      <h2 className="h4">已收到你的留言</h2><p className="text-secondary">我們會在一個工作天內回覆到 <b>{f.email}</b>。</p>
                      <div className="d-flex justify-content-center gap-2"><button className="btn btn-light" onClick={() => { setSent(false); setF({ ...f, topic: '', content: '' }) }}>再留一則</button><Link to="/faq" className="btn btn-primary">看看常見問題</Link></div>
                    </motion.div>
                  ) : (
                    <motion.form key="f" onSubmit={submit} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      <h2 className="h5 mb-3">線上留言</h2>
                      <div className="row gx-3">
                        <div className="col-md-6"><Field label="姓名" req error={errs.name}><input className={`form-control${errs.name ? ' is-invalid' : ''}`} value={f.name} onChange={up('name')} autoComplete="name" /></Field></div>
                        <div className="col-md-6"><Field label="電子信箱" req error={errs.email}><input className={`form-control${errs.email ? ' is-invalid' : ''}`} type="email" value={f.email} onChange={up('email')} autoComplete="email" /></Field></div>
                        <div className="col-md-6"><Field label="聯絡電話" error={errs.phone}><input className="form-control" value={f.phone} onChange={up('phone')} autoComplete="tel" placeholder="選填" /></Field></div>
                        <div className="col-md-6"><Field label="問題類型" req error={errs.topic}><select className={`form-select${errs.topic ? ' is-invalid' : ''}`} value={f.topic} onChange={up('topic')}><option value="">請選擇</option>{MESSAGE_TOPICS.map((t) => <option key={t}>{t}</option>)}</select></Field></div>
                      </div>
                      <Field label="留言內容" req error={errs.content} hint={`${f.content.length}/800`}><textarea className={`form-control${errs.content ? ' is-invalid' : ''}`} rows={6} maxLength={800} value={f.content} onChange={up('content')} placeholder="請描述你的問題，至少 10 個字" /></Field>
                      <div className="d-flex justify-content-end"><button className="btn btn-primary btn-lg" disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : <I n="paper-plane" />}送出留言</button></div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </section>
    </Sheet>
  )
}

export function NotFound() {
  useTitle('找不到頁面')
  return (
    <Sheet>
      <PageHead eyebrow="Page Not Found" title="找不到這個頁面" desc="網址可能打錯了，或頁面已經移除。" crumbs={[['404']]} />
      <section className="section text-center"><div className="container-xl"><div className="num fw-bold" style={{ fontSize: '6rem', color: 'var(--teal-soft)', WebkitTextStroke: '2px var(--teal)' }}>404</div><Link to="/" className="btn btn-primary btn-lg mt-3"><I n="house" />回到首頁</Link></div></section>
    </Sheet>
  )
}
