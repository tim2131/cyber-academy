import { Link, useNavigate, useParams } from 'react-router'
import { NEWS_CATEGORIES } from '@cta/shared'
import { api, type Paged } from '../../lib/api'
import { useFetch, useQueryState, useTitle } from '../../lib/hooks'
import { ymd, n } from '../../lib/format'
import { I, Words, Pager, SearchBox, FSelect, SegTabs, Found, Skel, Empty, ErrorBox } from '../../components/ui'
import { PageHead, Sheet } from '../../components/layout'

interface NewsItem { id: number; category: string; title: string; summary: string; pinned: boolean; views: number; publishedAt: string }
interface NewsRes extends Paged<NewsItem> { counts: Record<string, number>; facets: { years: number[] } }

export function NewsList() {
  useTitle('最新消息')
  const nav = useNavigate()
  const { q, page, set, clear, active, key } = useQueryState(['category', 'q', 'year'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<NewsRes>('/news', { ...q, page }), [key])
  return (
    <Sheet>
      <PageHead eyebrow="Latest News" title="最新消息" desc="課程公告、招生資訊、活動與成果發布。" crumbs={[['最新消息']]} />
      <section className="section-sm">
        <div className="container-xl">
          <div className="filter-bar mb-3">
            <FSelect label="年度" value={q.year} onChange={(v) => set({ year: v })} options={(data?.facets.years ?? []).map((y) => [String(y), `${y - 1911} 年`] as [string, string])} />
            <SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="搜尋標題或內容" />
          </div>
          <div className="mb-3"><SegTabs layout="news" value={q.category} onChange={(v) => set({ category: v })} items={[{ v: '', t: '全部', n: data?.counts[''] }, ...NEWS_CATEGORIES.map((c) => ({ v: c, t: c, n: data?.counts[c] ?? 0 }))]} /></div>
          <div className="mb-3"><Found total={data?.total ?? 0} active={active} onClear={clear} unit="則" /></div>
          {error ? <ErrorBox msg={error} onRetry={reload} /> : data && data.data.length === 0 ? (
            <Empty icon="newspaper" title="找不到符合條件的消息" text="換個關鍵字，或清除篩選條件再試一次。"><button className="btn btn-soft" onClick={clear}>清除條件</button></Empty>
          ) : (
            <table className="otable" style={{ opacity: loading ? 0.5 : 1 }}>
              <thead><tr><th style={{ width: 130 }}>發布日期</th><th style={{ width: 110 }}>文章分類</th><th>文章標題</th><th style={{ width: 100 }}>瀏覽次數</th></tr></thead>
              <tbody>
                {!data ? [0, 1, 2, 3, 4, 5].map((i) => <tr key={i}><td colSpan={4}><Skel h={18} /></td></tr>) : data.data.map((x) => (
                  <tr key={x.id} className="go" onClick={() => nav(`/news/${x.id}`)}>
                    <td>{ymd(x.publishedAt)}</td>
                    <td>{x.category}</td>
                    <td className="t">{x.pinned && <I n="thumbtack" className="me-2 text-coral" />}<Link to={`/news/${x.id}`} className="text-reset text-decoration-none" onClick={(e) => e.stopPropagation()}>{x.title}</Link></td>
                    <td className="views"><I n="eye" className="me-1 text-secondary d-md-none" />{n(x.views)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} unit="則" />}
        </div>
      </section>
    </Sheet>
  )
}

interface NewsDetailRes { news: NewsItem & { body: string }; prev: { id: number; title: string } | null; next: { id: number; title: string } | null; more: { id: number; title: string; publishedAt: string }[] }
export function NewsDetail() {
  const { id } = useParams()
  const { data, error, reload } = useFetch(() => api.get<NewsDetailRes>(`/news/${id}`), [id])
  useTitle(data?.news.title ?? '最新消息')
  if (error) return <Sheet><PageHead title="最新消息" crumbs={[['最新消息', '/news']]} /><div className="container-xl section-sm"><ErrorBox msg={error} onRetry={reload} /></div></Sheet>
  const x = data?.news
  return (
    <Sheet>
      <PageHead eyebrow="Latest News" title="最新消息" crumbs={[['最新消息', '/news'], [x?.category ?? '…']]} />
      {x && <div className="mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2"><span className="tag-cyan">{x.category}</span>{x.pinned && <span className="badge bg-warning text-dark"><I n="thumbtack" className="me-1" />置頂</span>}<span className="small text-secondary"><I n="calendar" className="me-1" />{ymd(x.publishedAt)}</span><span className="small text-secondary"><I n="eye" className="me-1" />{n(x.views)} 次瀏覽</span></div>
        <h2 className="h3 fw-bold text-ink mb-0"><Words>{x.title}</Words></h2>
      </div>}
      <section className="section-sm">
        <div className="container-xl">
          <div className="row g-4">
            <div className="col-lg-8">
              <article className="panel">
                {x ? <><p className="lead fw-semibold text-ink">{x.summary}</p><hr /><div className="prose">{x.body}</div></> : <><Skel h={22} className="mb-3" /><Skel h={14} className="mb-2" /><Skel h={14} className="mb-2" /><Skel h={14} w="70%" /></>}
              </article>
              {data && (
                <div className="row g-3 mt-1">
                  <div className="col-sm-6">{data.prev ? <Link to={`/news/${data.prev.id}`} className="panel d-block text-decoration-none card-lift h-100"><small className="text-secondary"><I n="arrow-left" className="me-1" />上一則</small><div className="fw-semibold text-ink mt-1">{data.prev.title}</div></Link> : <div className="panel text-secondary small h-100">已經是第一則</div>}</div>
                  <div className="col-sm-6">{data.next ? <Link to={`/news/${data.next.id}`} className="panel d-block text-decoration-none card-lift text-sm-end h-100"><small className="text-secondary">下一則<I n="arrow-right" className="ms-1" /></small><div className="fw-semibold text-ink mt-1">{data.next.title}</div></Link> : <div className="panel text-secondary small text-sm-end h-100">已經是最後一則</div>}</div>
                </div>
              )}
            </div>
            <aside className="col-lg-4">
              <div className="panel sticky-aside">
                <div className="panel-hd"><h3><I n="list" />其他消息</h3></div>
                {data?.more.map((m) => <Link key={m.id} to={`/news/${m.id}`} className="d-block py-2 border-bottom text-decoration-none"><span className="mono small text-secondary d-block">{ymd(m.publishedAt)}</span><span className="text-ink fw-semibold small">{m.title}</span></Link>)}
                <Link to="/news" className="btn btn-soft w-100 mt-3"><I n="arrow-left" />回消息列表</Link>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </Sheet>
  )
}
