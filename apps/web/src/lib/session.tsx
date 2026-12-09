// 登入狀態：沙盒、目前使用者、示範帳號、瀏覽人次
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '@cta/shared'
import { api, setCsrf } from './api'

export interface Me { id?: number; email: string; name: string; phone: string; org: string; orgType: string; jobTitle: string; role: Role; createdAt?: string }
export interface Account { role: Role; email: string; label: string; name: string; hint: string }
interface SessionRes { csrf: string; me: Me | null; password: string; accounts: Account[]; visits: number }
interface Ctx {
  ready: boolean; me: Me | null; accounts: Account[]; password: string; visits: number
  setMe: (m: Me | null) => void; refresh: () => Promise<void>; logout: () => Promise<void>
}
const C = createContext<Ctx | null>(null)
let first: Promise<SessionRes> | null = null

export function SessionProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<SessionRes | null>(null)
  const refresh = useCallback(async (again = true) => {
    try {
      const r = await (!again && first ? first : (first = api.get<SessionRes>('/session')))
      setCsrf(r.csrf); setS(r)
    } catch { setS({ csrf: '', me: null, password: 'Demo1234!', accounts: [], visits: 0 }) }
  }, [])
  useEffect(() => { void refresh(false) }, [refresh])
  const setMe = useCallback((me: Me | null) => setS((p) => (p ? { ...p, me } : p)), [])
  const logout = useCallback(async () => { try { await api.post('/auth/logout') } finally { setMe(null) } }, [setMe])
  const v = useMemo<Ctx>(() => ({
    ready: !!s, me: s?.me ?? null, accounts: s?.accounts ?? [], password: s?.password ?? '', visits: s?.visits ?? 0, setMe, refresh, logout,
  }), [s, setMe, refresh, logout])
  return <C.Provider value={v}>{s ? children : <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><img src="/logo.svg" alt="載入中" height={64} style={{ animation: 'pulse 1.2s ease-in-out infinite' }} /></div>}</C.Provider>
}
export const useSession = () => { const c = useContext(C); if (!c) throw new Error('SessionProvider missing'); return c }
export const homeOf = (role?: Role) => (role === 'admin' ? '/admin' : '/my')
