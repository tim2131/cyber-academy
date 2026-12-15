// 後台共用：頁首、表格外框、批次列
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { I, Skel, Empty, ErrorBox } from '../../components/ui'
import { SecTitle } from '../../components/layout'

/** 後台頁面標題：和學員專區、原稿一樣——上方白色標題列（中文珊瑚紅＋英文），下面是返回、麵包屑與操作按鈕 */
const EN: Record<string, string> = { 營運總覽: 'Dashboard', 報名審核: 'Enrollment Review', 課程管理: 'Course Management', 新增課程: 'New Course', 編輯課程: 'Edit Course', 學員管理: 'Students', 學員資料: 'Student Profile', 最新消息: 'News', 常見問題: 'FAQ', 聯絡訊息: 'Messages', 操作紀錄: 'Activity Log', 更多功能: 'More' }
export function AHead({ title, desc, children, en, parent }: { title: string; desc?: string; children?: ReactNode; en?: string; parent?: [string, string] }) {
  const nav = useNavigate()
  return (
    <>
      <div className="my-title"><SecTitle zh={title} en={en ?? EN[title]} /></div>
      <div className="page-sub">
        <div className="min-w-0">
          <button type="button" className="back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/admin'))}><I n="arrow-left" />返回</button>
          <div className="crumbs-l"><Link to="/">首頁</Link><I n="chevron-right" className="small mx-1" /><Link to="/admin">管理後台</Link>{parent && <><I n="chevron-right" className="small mx-1" /><Link to={parent[1]}>{parent[0]}</Link></>}<I n="chevron-right" className="small mx-1" /><span className="cur">{title}</span></div>
          {desc && <p className="a-desc">{desc}</p>}
        </div>
        {children && <div className="tools">{children}</div>}
      </div>
    </>
  )
}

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
