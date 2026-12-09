// 課程卡片與封面：封面用程式產生的幾何圖樣，依分類換色、依編號換圖形
import { Link } from 'react-router'
import { CATEGORY_INFO, MODES, type Category, type Mode } from '@cta/shared'
import { I, Fill } from './ui'
import { range, daysLeft } from '../lib/format'

export interface CourseCardT {
  id: number; code: string; title: string; category: Category; mode: Mode; level: string; hours: number
  startDate: string; endDate: string; deadline: string; location: string; capacity: number; taken: number
  summary: string; tags: string[]; cover: number; status: string; state: 'open' | 'closed' | 'ended' | 'full'
  teachers: { id: number; name: string; title: string; org: string; tone: number }[]
}

const TONES: Record<string, [string, string, string]> = {
  teal: ['#0B4D57', '#0F7F7D', '#45BFBD'], navy: ['#0B2233', '#13324A', '#3E7CB1'], green: ['#164A22', '#3D9A2E', '#9BE37F'], amber: ['#5A3A06', '#C98A12', '#F4D70B'],
}
export const MODE_ICON: Record<Mode, string> = { online: 'laptop', onsite: 'building-columns', hybrid: 'shuffle' }
export const STATE: Record<CourseCardT['state'], { t: string; c: string }> = {
  open: { t: '報名中', c: 'badge-soft-success' }, full: { t: '額滿・可備取', c: 'badge-soft-warning' }, closed: { t: '已截止', c: 'badge-soft-secondary' }, ended: { t: '已截止', c: 'badge-soft-secondary' },
}

export function Cover({ cat, seed, code, big }: { cat: Category; seed: number; code?: string; big?: boolean }) {
  const [a, b, c] = TONES[CATEGORY_INFO[cat]?.tone ?? 'teal']
  const k = seed % 4, id = `cv${cat}${seed}${big ? 'b' : ''}`
  return (
    <svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${cat}課程封面`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <pattern id={`${id}g`} width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#fff" strokeOpacity=".07" /></pattern>
      </defs>
      <rect width="400" height="200" fill={`url(#${id})`} />
      <rect width="400" height="200" fill={`url(#${id}g)`} />
      {k === 0 && <g fill="none" stroke={c} strokeWidth="2">{[30, 55, 80, 105].map((r, i) => <circle key={r} cx="320" cy="100" r={r} strokeOpacity={0.75 - i * 0.16} />)}<path d="M320 100 L425 60" strokeOpacity=".9" /><circle cx="320" cy="100" r="7" fill={c} /></g>}
      {k === 1 && <g>{Array.from({ length: 6 }, (_, i) => <rect key={i} x={250 + (i % 3) * 44} y={40 + Math.floor(i / 3) * 62} width="34" height="48" rx="6" fill={c} fillOpacity={0.15 + (i % 4) * 0.15} />)}<path d="M240 160h150" stroke={c} strokeWidth="3" strokeLinecap="round" /></g>}
      {k === 2 && <g fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M310 30 L365 52 V100 C365 135 340 158 310 170 C280 158 255 135 255 100 V52 Z" fill={c} fillOpacity=".12" /><path d="M285 100 l18 18 l32 -36" strokeWidth="5" /></g>}
      {k === 3 && <g fill={c}>{Array.from({ length: 9 }, (_, i) => <circle key={i} cx={250 + (i % 3) * 50} cy={50 + Math.floor(i / 3) * 50} r={i === 4 ? 9 : 5} fillOpacity={i === 4 ? 1 : 0.6} />)}<g stroke={c} strokeOpacity=".5" strokeWidth="1.5"><path d="M250 50L300 100L350 50M250 150L300 100L350 150M300 50V150M250 100H350" /></g></g>}
      {code && <text x="22" y="158" fill="#fff" fillOpacity=".55" fontFamily="JetBrains Mono, monospace" fontSize="13" letterSpacing="2">{code}</text>}
    </svg>
  )
}

export function CourseCard({ c }: { c: CourseCardT }) {
  const st = STATE[c.state]
  const ratio = c.capacity ? c.taken / c.capacity : 0
  const left = daysLeft(c.deadline)
  return (
    <Link to={`/courses/${c.id}`} className="course-card">
      <div className="cover">
        <Cover cat={c.category} seed={c.cover} code={c.code} />
        <span className="tag badge bg-light text-ink"><I n={CATEGORY_INFO[c.category].icon} className="me-1" />{c.category}</span>
        <span className={`st badge ${st.c}`} style={{ background: 'rgba(255,255,255,.92)' }}>{st.t}</span>
      </div>
      <div className="body">
        <h3>{c.title}</h3>
        <div className="meta">
          <span><I n="calendar" />{range(c.startDate, c.endDate)}</span>
          <span><I n={MODE_ICON[c.mode]} />{MODES[c.mode]}</span>
          <span><I n="clock" />{c.hours} 小時</span>
          <span><I n="signal" />{c.level}</span>
        </div>
        <p className="small text-secondary mb-0" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{c.summary}</p>
        <div className="foot">
          <div className="flex-grow-1" style={{ maxWidth: 150 }}>
            <div className="d-flex justify-content-between mb-1"><span className="text-secondary">名額</span><span className="num fw-semibold">{c.taken}/{c.capacity}</span></div>
            <Fill v={ratio} hot={ratio >= 0.85} />
          </div>
          {c.state === 'open' && left >= 0 && left <= 14 ? <span className="badge badge-soft-danger"><I n="hourglass-half" className="me-1" />剩 {left} 天截止</span>
            : <span className="text-teal fw-semibold d-inline-flex align-items-center gap-1">查看課程 <I n="arrow-right" /></span>}
        </div>
      </div>
    </Link>
  )
}
