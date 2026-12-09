// 與後端溝通：自動帶 CSRF 標頭、統一錯誤格式
let csrf = ''
export const setCsrf = (t: string) => { csrf = t }

export class ApiError extends Error {
  constructor(public status: number, message: string, public code = 'ERROR', public fields: Record<string, string> = {}) { super(message) }
}

type Q = Record<string, string | number | undefined | null>
export const qs = (q: Q = {}) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '' && v !== 0) p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api${url}`, {
    method,
    credentials: 'include',
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-csrf-token': csrf } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await r.text()
  const data = text ? JSON.parse(text) : {}
  if (!r.ok) {
    const e = data?.error ?? {}
    const fields = e.details && typeof e.details === 'object' && !Array.isArray(e.details) ? (e.details as Record<string, string>) : {}
    throw new ApiError(r.status, e.message ?? '連線發生問題，請稍後再試', e.code, fields)
  }
  return data as T
}

export const api = {
  get: <T>(url: string, q?: Q) => req<T>('GET', url + qs(q)),
  post: <T>(url: string, body: unknown = {}) => req<T>('POST', url, body),
  put: <T>(url: string, body: unknown = {}) => req<T>('PUT', url, body),
  patch: <T>(url: string, body: unknown = {}) => req<T>('PATCH', url, body),
  del: <T>(url: string) => req<T>('DELETE', url),
}

export interface Paged<T> { data: T[]; total: number; page: number; pages: number; per: number }
