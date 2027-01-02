// 清單共用：篩選條件寫在網址上（可分享、可上一頁），資料載入狀態
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useSearchParams } from 'react-router'

/** 網址查詢參數當作篩選狀態；改條件時自動回到第 1 頁 */
export function useQueryState<K extends string>(keys: readonly K[]) {
  const [sp, setSp] = useSearchParams()
  const q = Object.fromEntries(keys.map((k) => [k, sp.get(k) ?? ''])) as Record<K, string>
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const set = useCallback((patch: Partial<Record<K | 'page', string | number>>) => {
    setSp((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) { if (v === '' || v === undefined || v === null || (k === 'page' && Number(v) <= 1)) next.delete(k); else next.set(k, String(v)) }
      if (!('page' in patch)) next.delete('page')
      return next
    }, { replace: false })
  }, [setSp])
  const clear = useCallback(() => setSp(new URLSearchParams(), { replace: false }), [setSp])
  const active = keys.filter((k) => q[k] && k !== ('sort' as K)).length
  return { q, page, set, clear, active, key: sp.toString() }
}

/** 載入資料；deps 改變就重新抓，舊的回應會被丟棄 */
export function useFetch<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  const load = useCallback(async () => {
    const id = ++seq.current
    setLoading(true); setError('')
    try { const d = await fn(); if (id === seq.current) setData(d) }
    catch (e) { if (id === seq.current) setError(e instanceof Error ? e.message : '載入失敗') }
    finally { if (id === seq.current) setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { void load() }, [load])
  return { data, error, loading, reload: load, setData }
}

export function useMedia(q: string) {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => { const mq = window.matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [q])
  return m
}

export function useTitle(t: string) { useEffect(() => { document.title = t ? `${t}｜資安技能學院` : '資安技能學院 CyberSkills Academy' }, [t]) }

export function useScrolled(px = 12) {
  const [s, setS] = useState(false)
  useEffect(() => { const f = () => setS(window.scrollY > px); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f) }, [px])
  return s
}

export const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 返回：有上一頁就回上一頁；從外面直接打開這一頁的，改到上一層，不會跳出網站 */
export function useBack(parent: string) {
  const nav = useNavigate()
  return () => ((window.history.state?.idx ?? 0) > 0 ? nav(-1) : nav(parent))
}
