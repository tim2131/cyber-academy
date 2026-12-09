// 主視覺動態：節點網路背景（滑鼠靠近會連線）、終端機打字效果
import { useEffect, useRef, useState } from 'react'
import { reduced } from '../lib/hooks'

export function NetCanvas({ density = 0.00009 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!
    let w = 0, h = 0, raf = 0, dpr = Math.min(2, window.devicePixelRatio || 1)
    const mouse = { x: -999, y: -999 }
    type P = { x: number; y: number; vx: number; vy: number; r: number; hot: boolean }
    let pts: P[] = []
    const init = () => {
      const r = cv.getBoundingClientRect(); w = r.width; h = r.height
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const n = Math.max(28, Math.min(110, Math.round(w * h * density)))
      pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35, r: Math.random() * 1.6 + 0.8, hot: Math.random() < 0.08 }))
    }
    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy
        if (p.x < 0 || p.x > w) p.vx *= -1
        if (p.y < 0 || p.y > h) p.vy *= -1
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j], dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy
          if (d < 15000) { ctx.strokeStyle = `rgba(69,191,189,${0.22 * (1 - d / 15000)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke() }
        }
        const mx = a.x - mouse.x, my = a.y - mouse.y, md = mx * mx + my * my
        if (md < 32000) { ctx.strokeStyle = `rgba(155,227,127,${0.5 * (1 - md / 32000)})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke() }
        ctx.fillStyle = a.hot ? 'rgba(244,215,11,.95)' : 'rgba(150,230,228,.85)'
        ctx.beginPath(); ctx.arc(a.x, a.y, a.hot ? a.r + 1.2 : a.r, 0, Math.PI * 2); ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    const onMove = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top }
    const onLeave = () => { mouse.x = -999; mouse.y = -999 }
    init()
    if (reduced()) { draw(); cancelAnimationFrame(raf) } else raf = requestAnimationFrame(draw)
    const ro = new ResizeObserver(() => { dpr = Math.min(2, window.devicePixelRatio || 1); init() }); ro.observe(cv)
    const host = cv.parentElement!
    host.addEventListener('pointermove', onMove); host.addEventListener('pointerleave', onLeave)
    const vis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (!reduced()) raf = requestAnimationFrame(draw) }
    document.addEventListener('visibilitychange', vis)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerleave', onLeave); document.removeEventListener('visibilitychange', vis) }
  }, [density])
  return <canvas ref={ref} className="net" aria-hidden="true" />
}

type Line = { t: string; c?: string; pause?: number }
const SCRIPT: Line[] = [
  { t: '$ cyberskills scan --campus demo-univ', c: 'key' },
  { t: '  › 盤點資訊資產 ........ 1,284 項', c: 'dim' },
  { t: '  › 弱點掃描 ............ 完成', c: 'dim' },
  { t: '  ! 發現 3 項高風險設定', c: 'warn', pause: 500 },
  { t: '$ cyberskills learn --recommend', c: 'key' },
  { t: '  ✓ 網頁應用程式滲透測試入門', c: 'ok' },
  { t: '  ✓ 資安事件應變與數位鑑識', c: 'ok' },
  { t: '  ✓ 雲端服務安全設定實務', c: 'ok', pause: 1600 },
]
export function Terminal() {
  const [lines, setLines] = useState<Line[]>(reduced() ? SCRIPT : [])
  const [cur, setCur] = useState('')
  useEffect(() => {
    if (reduced()) return
    let alive = true, li = 0, ci = 0, timer = 0
    const step = () => {
      if (!alive) return
      if (li >= SCRIPT.length) { timer = window.setTimeout(() => { setLines([]); li = 0; ci = 0; step() }, 2600); return }
      const L = SCRIPT[li]
      if (ci <= L.t.length) { setCur(L.t.slice(0, ci)); ci += L.t.startsWith('$') ? 1 : 3; timer = window.setTimeout(step, L.t.startsWith('$') ? 42 : 16) }
      else { setLines((x) => [...x, L]); setCur(''); li++; ci = 0; timer = window.setTimeout(step, L.pause ?? 260) }
    }
    timer = window.setTimeout(step, 600)
    return () => { alive = false; clearTimeout(timer) }
  }, [])
  return (
    <div className="terminal">
      <div className="bar"><i style={{ background: '#FF5F57' }} /><i style={{ background: '#FEBC2E' }} /><i style={{ background: '#28C840' }} /><span className="ms-2">academy@cyberskills: ~</span></div>
      <pre>{lines.map((l, i) => <div key={i} className={l.c}>{l.t}</div>)}<span className={cur.startsWith('$') ? 'key' : 'dim'}>{cur}</span><span className="caret" /></pre>
    </div>
  )
}
