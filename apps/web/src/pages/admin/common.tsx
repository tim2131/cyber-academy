// 後台共用：頁首、表格外框、批次列
import type { ReactNode } from 'react'
import { I, Skel, Empty, ErrorBox } from '../../components/ui'

export const AHead = ({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) => (
  <div className="page-title"><div><h1>{title}</h1>{desc && <p>{desc}</p>}</div>{children && <div className="d-flex flex-wrap gap-2">{children}</div>}</div>
)

export function TableBox({ loading, error, empty, onRetry, onClear, children, emptyIcon = 'inbox', emptyText }: { loading: boolean; error: string; empty: boolean; onRetry: () => void; onClear?: () => void; children: ReactNode; emptyIcon?: string; emptyText?: string }) {
  if (error) return <ErrorBox msg={error} onRetry={onRetry} />
  return (
    <div className="table-card">
      {loading && empty ? <div className="p-4 d-grid gap-3">{[0, 1, 2, 3, 4].map((i) => <Skel key={i} h={22} />)}</div>
        : empty ? <Empty icon={emptyIcon} title="沒有符合條件的資料" text={emptyText ?? '試試其他關鍵字或清除篩選條件'}>{onClear && <button className="btn btn-soft" onClick={onClear}><I n="rotate-left" />清除條件</button>}</Empty>
          : <div className="scroll" style={{ opacity: loading ? 0.5 : 1, transition: 'opacity .2s' }}>{children}</div>}
    </div>
  )
}

export const toneOf: Record<string, string> = { published: 'badge-soft-success', closed: 'badge-soft-secondary', draft: 'badge-soft-amber', active: 'badge-soft-success', suspended: 'badge-soft-danger', new: 'badge-soft-danger', replied: 'badge-soft-success' }
export const labelOf: Record<string, string> = { published: '開放報名', closed: '已截止', draft: '草稿', active: '啟用中', suspended: '已停權', new: '待回覆', replied: '已回覆' }
export const Badge = ({ s, map = labelOf }: { s: string; map?: Record<string, string> }) => <span className={`badge ${toneOf[s] ?? 'badge-soft-secondary'}`}>{map[s] ?? s}</span>
