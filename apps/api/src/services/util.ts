// 共用小工具：日期格式、LIKE 跳脫、課程報名狀態
import type { Row } from '../db/pool'

/** 資料庫的 DATETIME（UTC 字串）→ ISO */
export const iso = (v: unknown) => (v ? new Date(String(v).replace(' ', 'T') + 'Z').toISOString() : null)
/** 資料庫的 DATE → YYYY-MM-DD */
export const ymd = (v: unknown) => (v ? String(v).slice(0, 10) : '')
export const like = (s: string) => '%' + s.replace(/[\\%_]/g, (c) => '\\' + c) + '%'
/** 台灣時間的今天 */
export const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)

/** 課程對外的報名狀態：開放報名、名額已滿（可備取）、已截止、已結訓 */
export function courseState(c: Row) {
  const t = today()
  if (ymd(c.end_date) < t) return 'ended'
  if (c.status === 'closed' || ymd(c.deadline) < t) return 'closed'
  if (Number(c.taken ?? 0) >= Number(c.capacity)) return 'full'
  return 'open'
}
