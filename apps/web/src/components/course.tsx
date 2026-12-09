// 課程卡片與封面：封面用程式產生的幾何圖樣，依分類換色、依編號換圖形
import { Link, useNavigate } from 'react-router'
import { CATEGORY_INFO, MODES, type Category, type Mode } from '@cta/shared'
import type { JSX } from 'react'
import { I } from './ui'
import { range, ymd, daysLeft } from '../lib/format'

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

// 封面：半圓形的能力地圖（原稿樣式），依分類換色、依編號換排列
const ARC: Record<string, [string, string]> = { teal: ['#E07B39', '#3E9A6B'], navy: ['#2F3845', '#3EB6D2'], green: ['#3C8F2B', '#9BCB5B'], amber: ['#DD4B39', '#F2A541'] }
export function Cover({ cat, seed, code, big }: { cat: Category; seed: number; code?: string; big?: boolean }) {
  const [a, b] = ARC[CATEGORY_INFO[cat]?.tone ?? 'teal']
  const rings = 4, seg = 9 + (seed % 3) * 2, cx = 200, cy = 190
  const arcs: JSX.Element[] = []
  for (let r = 0; r < rings; r++) {
    const r1 = 60 + r * 30, r2 = r1 + 26
    for (let k = 0; k < seg; k++) {
      const t1 = Math.PI + (k / seg) * Math.PI + 0.012, t2 = Math.PI + ((k + 1) / seg) * Math.PI - 0.012
      const p = (rr: number, t: number) => `${cx + rr * Math.cos(t)} ${cy + rr * Math.sin(t)}`
      const left = k < seg / 2
      const op = 0.35 + (((k * 7 + r * 3 + seed) % 5) / 5) * 0.65
      arcs.push(<path key={`${r}-${k}`} d={`M ${p(r1, t1)} A ${r1} ${r1} 0 0 1 ${p(r1, t2)} L ${p(r2, t2)} A ${r2} ${r2} 0 0 0 ${p(r2, t1)} Z`} fill={left ? a : b} fillOpacity={op} />)
    }
  }
  return (
    <svg viewBox="0 0 400 200" preserveAspectRatio={big ? 'xMidYMid meet' : 'xMidYMax meet'} role="img" aria-label={`${cat}課程封面`}>
      <rect width="400" height="200" fill="#F6F6F1" />
      {arcs}
      <circle cx={cx} cy={cy} r="48" fill="#fff" />
      <text x={cx} y={cy - 16} textAnchor="middle" fontSize="13" fontWeight="700" fill="#2F3845">{cat}</text>
      {code && <text x={cx} y={cy - 2} textAnchor="middle" fontSize="10" fill="#888" fontFamily="JetBrains Mono, monospace">{code}</text>}
      <rect x="20" y="186" width="160" height="10" rx="2" fill={a} /><rect x="220" y="186" width="160" height="10" rx="2" fill={b} />
    </svg>
  )
}

export function CourseCard({ c }: { c: CourseCardT }) {
  const st = STATE[c.state]
  const left = daysLeft(c.deadline)
  const nav = useNavigate()
  return (
    <div className="course-card" role="link" tabIndex={0} onClick={() => nav(`/courses/${c.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/courses/${c.id}`)} style={{ cursor: 'pointer' }}>
      <div className="cover"><Cover cat={c.category} seed={c.cover} code={c.code} /><span className={`st badge ${st.c}`} style={{ background: '#fff' }}>{st.t}</span></div>
      <div className="body">
        <div className="tags"><span className="tag-cyan">資安{c.category}課程</span><span className="tag-cyan">{MODES[c.mode]}</span>{c.state === 'open' && left >= 0 && left <= 14 && <span className="badge badge-soft-danger">剩 {left} 天截止</span>}</div>
        <h3>{c.title}</h3>
        <div className="lines">
          <span><b>授課老師：</b>{c.teachers.map((t) => t.name).join('、') || '—'}</span>
          <span><b>課程時數：</b>{c.hours} 小時・{c.level}</span>
          <span><b>開課日期：</b>{range(c.startDate, c.endDate)}</span>
          <span><b>截止日期：</b>{ymd(c.deadline)}</span>
          <span><b>報名人數：</b>{c.taken} / {c.capacity}</span>
        </div>
        <div className="acts" onClick={(e) => e.stopPropagation()}>
          <Link to={`/courses/${c.id}`} className="btn-view"><I n="eye" />課程介紹</Link>
          {c.state === 'open' || c.state === 'full' ? <Link to={`/courses/${c.id}?enroll=1`} className="btn-view"><I n="paper-plane" />{c.state === 'full' ? '登記備取' : '立即報名'}</Link> : <span className="btn-view" style={{ background: '#BDBDBD' }}><I n="ban" />已截止</span>}
        </div>
      </div>
    </div>
  )
}
