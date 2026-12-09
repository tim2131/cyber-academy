// 日期、數字、文字格式
const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (s?: string | null) => {
  if (!s) return '—'
  const d = new Date(s.length === 10 ? `${s}T00:00:00` : s)
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`
}
export const md = (s?: string | null) => {
  if (!s) return '—'
  const d = new Date(s.length === 10 ? `${s}T00:00:00` : s)
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`
}
export const dt = (s?: string | null) => {
  if (!s) return '—'
  const d = new Date(s)
  return `${ymd(s)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const WD = ['日', '一', '二', '三', '四', '五', '六']
export const wd = (s: string) => WD[new Date(`${s}T00:00:00`).getDay()]
export const range = (a: string, b: string) => (a === b ? `${ymd(a)}（${wd(a)}）` : `${ymd(a)} – ${md(b)}`)
export const ago = (s: string) => {
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000)
  if (m < 1) return '剛剛'
  if (m < 60) return `${m} 分鐘前`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} 小時前`
  const d = Math.round(h / 24)
  return d < 30 ? `${d} 天前` : ymd(s)
}
export const n = (v: number) => v.toLocaleString('zh-TW')
export const daysLeft = (s: string) => Math.ceil((new Date(`${s}T23:59:59`).getTime() - Date.now()) / 86400000)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const initial = (name: string) => name.slice(-2, -1) || name[0] || '?'
