// 共用元件：分頁、搜尋、篩選、頁籤、提示、彈窗、動畫
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { ENROLL_STATUS, type EnrollStatus } from '@cta/shared'
import { useMedia, reduced } from '../lib/hooks'
import { n as fmtN } from '../lib/format'

export const I = ({ n, s = 'solid', className = '', fw }: { n: string; s?: 'solid' | 'regular' | 'brands'; className?: string; fw?: boolean }) =>
  <i className={`fa-${s} ${n.startsWith('fa-') ? n : `fa-${n}`}${fw ? ' fa-fw' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true" />

/* ---------------------------------------------------------------- 分頁 */
type Slot = number | 'L' | 'R'
export function pageSlots(page: number, pages: number, slots: number): Slot[] {
  if (pages <= slots) return Array.from({ length: pages }, (_, i) => i + 1)
  const k = (slots - 5) / 2
  if (page <= slots - 3) return [...Array.from({ length: slots - 2 }, (_, i) => i + 1), 'R', pages]
  if (page >= pages - (slots - 4)) return [1, 'L', ...Array.from({ length: slots - 2 }, (_, i) => pages - (slots - 3) + i)]
  return [1, 'L', ...Array.from({ length: 2 * k + 1 }, (_, i) => page - k + i), 'R', pages]
}
export function Pager({ page, pages, total, per, onPage, unit = '筆' }: { page: number; pages: number; total: number; per: number; onPage: (p: number) => void; unit?: string }) {
  const narrow = useMedia('(max-width: 480px)')
  if (total === 0) return null
  const slots = pageSlots(page, pages, narrow ? 5 : 7)
  const jump = narrow ? 3 : 5
  const go = (p: number) => { onPage(Math.min(pages, Math.max(1, p))); window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }) }
  const from = (page - 1) * per + 1, to = Math.min(total, page * per)
  return (
    <nav className="pager" aria-label="分頁">
      <span className="sum">共 <b className="num text-ink">{fmtN(total)}</b> {unit}，第 {from}–{to} {unit}</span>
      {pages > 1 && (
        <div className="pnav">
          <button type="button" onClick={() => go(1)} disabled={page === 1} aria-label="第一頁" className="d-none d-sm-inline-grid"><I n="angles-left" /></button>
          <button type="button" onClick={() => go(page - 1)} disabled={page === 1} aria-label="上一頁"><I n="angle-left" /></button>
          {slots.map((s) => typeof s === 'number'
            ? <button type="button" key={s} className={s === page ? 'on' : ''} aria-current={s === page ? 'page' : undefined} onClick={() => go(s)}>{s}</button>
            : <button type="button" key={s} className="gap" onClick={() => go(s === 'L' ? page - jump : page + jump)} aria-label={s === 'L' ? `往前 ${jump} 頁` : `往後 ${jump} 頁`} title={s === 'L' ? `往前 ${jump} 頁` : `往後 ${jump} 頁`}>…</button>)}
          <button type="button" onClick={() => go(page + 1)} disabled={page === pages} aria-label="下一頁"><I n="angle-right" /></button>
          <button type="button" onClick={() => go(pages)} disabled={page === pages} aria-label="最後一頁" className="d-none d-sm-inline-grid"><I n="angles-right" /></button>
        </div>
      )}
    </nav>
  )
}

/* ---------------------------------------------------------------- 搜尋、下拉篩選、結果列 */
export function SearchBox({ value, onSearch, placeholder = '輸入關鍵字', dark }: { value: string; onSearch: (v: string) => void; placeholder?: string; dark?: boolean }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <form className="search-box" role="search" onSubmit={(e) => { e.preventDefault(); onSearch(v.trim()) }}>
      <div className="input-wrap">
        <I n="magnifying-glass" />
        <input className="form-control" type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} enterKeyHint="search" maxLength={40} />
        {v && <button type="button" className="clr" aria-label="清除關鍵字" onClick={() => { setV(''); onSearch('') }}><I n="xmark" /></button>}
      </div>
      <button className={`btn ${dark ? 'btn-glow' : 'btn-primary'}`} type="submit">搜尋</button>
    </form>
  )
}
export function FSelect({ label, value, onChange, options, all = '全部' }: { label: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[]; all?: string | false }) {
  const id = useId()
  return (
    <label className={`f-select${value ? ' on' : ''}`} htmlFor={id}>
      <span className="lb">{label}</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {all !== false && <option value="">{all}</option>}
        {options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{t}</option> })}
      </select>
      <I n="chevron-down" />
    </label>
  )
}
export function Found({ total, active, onClear, unit = '筆' }: { total: number; active: number; onClear: () => void; unit?: string }) {
  return (
    <div className="found" aria-live="polite">
      <span>找到 <b>{fmtN(total)}</b> {unit}</span>
      {active > 0 && <button type="button" onClick={onClear}><I n="rotate-left" className="me-1" />清除 {active} 個條件</button>}
    </div>
  )
}
export function SegTabs({ value, onChange, items, dark, layout = 'seg' }: { value: string; onChange: (v: string) => void; items: { v: string; t: string; n?: number; icon?: string }[]; dark?: boolean; layout?: string }) {
  return (
    <div className={`seg-tabs${dark ? ' dark' : ''}`} role="tablist">
      {items.map((it) => (
        <button key={it.v || 'all'} type="button" role="tab" aria-selected={value === it.v} className={value === it.v ? 'on' : ''} onClick={() => onChange(it.v)}>
          {value === it.v && <motion.span layoutId={`pill-${layout}`} className="pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          {it.icon && <I n={it.icon} />}{it.t}{it.n !== undefined && <em>{it.n}</em>}
        </button>
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- 狀態標籤、空狀態、骨架 */
export const StatusBadge = ({ s }: { s: EnrollStatus }) => <span className={`badge badge-soft-${ENROLL_STATUS[s].tone}`}>{ENROLL_STATUS[s].label}</span>
export const Empty = ({ icon = 'inbox', title, text, children }: { icon?: string; title: string; text?: string; children?: ReactNode }) => (
  <div className="empty"><div className="ic"><I n={icon} /></div><h3 className="h5 text-ink mb-1">{title}</h3>{text && <p className="mb-3">{text}</p>}{children}</div>
)
export const Skel = ({ h = 16, w = '100%', r, className = '' }: { h?: number; w?: number | string; r?: number; className?: string }) =>
  <div className={`skel ${className}`} style={{ height: h, width: w, borderRadius: r }} />
export const ErrorBox = ({ msg, onRetry }: { msg: string; onRetry?: () => void }) => (
  <div className="alert alert-danger d-flex align-items-center gap-3 mb-0"><I n="triangle-exclamation" /><span className="flex-grow-1">{msg}</span>{onRetry && <button className="btn btn-sm btn-outline-danger" onClick={onRetry}>重新載入</button>}</div>
)

/* ---------------------------------------------------------------- 動畫：進場、數字滾動、進度環 */
export function Reveal({ children, delay = 0, y = 24, className, as = 'div' }: { children: ReactNode; delay?: number; y?: number; className?: string; as?: 'div' | 'section' | 'li' }) {
  const M = motion[as]
  if (reduced()) { const T = as; return <T className={className}>{children}</T> }
  return <M className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}>{children}</M>
}
export function CountUp({ to, dur = 1.6, dec = 0, suffix = '' }: { to: number; dur?: number; dec?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!inView) return
    if (reduced()) { setV(to); return }
    let raf = 0; const t0 = performance.now()
    const tick = (t: number) => { const p = Math.min(1, (t - t0) / (dur * 1000)); setV(to * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, to, dur])
  return <span ref={ref}>{dec ? v.toFixed(dec) : fmtN(Math.round(v))}{suffix}</span>
}
export function Ring({ value, size = 76, stroke = 7, color = 'url(#ringGrad)', label, sub }: { value: number; size?: number; stroke?: number; color?: string; label?: ReactNode; sub?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  const gid = useId().replace(/:/g, '')
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <defs><linearGradient id={`g${gid}`} x1="0" x2="1"><stop offset="0" stopColor="#45BFBD" /><stop offset="1" stopColor="#53B63E" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E6EEF1" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color === 'url(#ringGrad)' ? `url(#g${gid})` : color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - Math.min(100, value) / 100) }} viewport={{ once: true }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="lbl"><b>{label ?? `${Math.round(value)}%`}</b>{sub && <small>{sub}</small>}</div>
    </div>
  )
}
export const Fill = ({ v, hot }: { v: number; hot?: boolean }) => (
  <div className="fill"><motion.i className={hot ? 'hot' : ''} initial={{ scaleX: 0 }} whileInView={{ scaleX: Math.min(1, v) }} viewport={{ once: true }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} /></div>
)

/* ---------------------------------------------------------------- 彈窗、側邊抽屜 */
export function Modal({ open, onClose, children, size }: { open: boolean; onClose: () => void; children: ReactNode; size?: 'lg' }) {
  useEffect(() => {
    if (!open) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', f); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', f); document.body.style.overflow = '' }
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="mdl-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div className={`mdl${size ? ` ${size}` : ''}`} role="dialog" aria-modal="true" initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
export function Confirm({ open, onClose, onOk, title, text, ok = '確定', tone = 'danger', icon = 'triangle-exclamation', busy, children }: { open: boolean; onClose: () => void; onOk: () => void; title: string; text?: ReactNode; ok?: string; tone?: 'danger' | 'primary' | 'success'; icon?: string; busy?: boolean; children?: ReactNode }) {
  const bg = tone === 'danger' ? 'rgba(217,71,47,.12)' : tone === 'success' ? 'rgba(61,154,46,.12)' : 'var(--teal-soft)'
  const fg = tone === 'danger' ? 'var(--coral)' : tone === 'success' ? 'var(--green)' : 'var(--teal)'
  return (
    <Modal open={open} onClose={onClose}>
      <div className="ic-top" style={{ background: bg, color: fg }}><I n={icon} /></div>
      <h3>{title}</h3>
      {text && <div className="text-secondary">{text}</div>}
      {children}
      <div className="mdl-foot">
        <button className="btn btn-light" onClick={onClose} disabled={busy}>取消</button>
        <button className={`btn btn-${tone}`} onClick={onOk} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm" />}{ok}</button>
      </div>
    </Modal>
  )
}
export function Drawer({ open, onClose, title, children, foot }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; foot?: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', f); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', f); document.body.style.overflow = '' }
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="drawer-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.aside className="drawer" role="dialog" aria-modal="true" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 360, damping: 38 }}>
            <div className="drawer-hd"><h3>{title}</h3><button className="btn btn-light btn-icon" onClick={onClose} aria-label="關閉"><I n="xmark" /></button></div>
            <div className="drawer-bd">{children}</div>
            {foot && <div className="drawer-ft">{foot}</div>}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------------------------------------------------------------- 提示訊息 */
type T = { id: number; msg: string; err?: boolean }
const ToastC = createContext<(msg: string, err?: boolean) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<T[]>([])
  const push = useCallback((msg: string, err?: boolean) => {
    const id = Date.now() + Math.random()
    setList((l) => [...l.slice(-2), { id, msg, err }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 3200)
  }, [])
  return (
    <ToastC.Provider value={push}>
      {children}
      <div className="toast-wrap" aria-live="polite">
        <AnimatePresence>
          {list.map((t) => (
            <motion.div key={t.id} className={`toast-x${t.err ? ' err' : ''}`} initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }} layout>
              <I n={t.err ? 'circle-exclamation' : 'circle-check'} />{t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastC.Provider>
  )
}
export const useToast = () => useContext(ToastC)

/* ---------------------------------------------------------------- 表單欄位 */
export function Field({ label, error, hint, children, req, className = 'mb-3' }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; req?: boolean; className?: string }) {
  return (
    <div className={className}>
      <label className="form-label">{label}{req && <span className="text-danger ms-1">*</span>}</label>
      {children}
      {error ? <div className="invalid-feedback d-block">{error}</div> : hint ? <div className="form-text">{hint}</div> : null}
    </div>
  )
}
export function PwInput({ value, onChange, invalid, autoComplete = 'current-password', placeholder }: { value: string; onChange: (v: string) => void; invalid?: boolean; autoComplete?: string; placeholder?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="position-relative">
      <input className={`form-control pe-5${invalid ? ' is-invalid' : ''}`} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} />
      <button type="button" className="btn btn-link position-absolute top-50 end-0 translate-middle-y text-secondary px-3" onClick={() => setShow(!show)} aria-label={show ? '隱藏密碼' : '顯示密碼'}><I n={show ? 'eye-slash' : 'eye'} /></button>
    </div>
  )
}
export function pwScore(p: string) { let s = 0; if (p.length >= 8) s++; if (/[A-Za-z]/.test(p) && /\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++; if (p.length >= 12) s++; return s }
export function PwMeter({ v }: { v: string }) {
  const s = pwScore(v), c = ['#E3EBEF', '#D9472F', '#E0A800', '#45BFBD', '#3D9A2E'][s]
  return <><div className="pw-meter">{[0, 1, 2, 3].map((i) => <i key={i} style={{ background: i < s ? c : undefined }} />)}</div><div className="form-text">{v ? ['太短', '偏弱', '普通', '良好', '很強'][s] : '至少 8 碼，需包含英文與數字'}</div></>
}

const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null
/** 中文標題折行時不拆開詞（「技能」不會變成「技／能」） */
export const Words = ({ children }: { children: string }) => (
  <>{seg ? [...seg.segment(children)].map((w, i) => (w.segment.length > 1 ? <span key={i} className="text-nowrap">{w.segment}</span> : w.segment)) : children}</>
)
