import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { CATEGORIES, CATEGORY_INFO, LEVELS, MODES } from '@cta/shared'
import { api, type Paged } from '../../lib/api'
import { useFetch, useQueryState, useTitle } from '../../lib/hooks'
import { range, ymd } from '../../lib/format'
import { I, Pager, SearchBox, FSelect, SegTabs, Found, Skel, Empty, ErrorBox } from '../../components/ui'
import { PageHead, Sheet } from '../../components/layout'
import { CourseCard, STATE, MODE_ICON, type CourseCardT } from '../../components/course'

interface CoursesRes extends Paged<CourseCardT> { counts: Record<string, number> }

export function CourseList() {
  useTitle('課程專區')
  const nav = useNavigate()
  const { q, page, set, clear, active, key } = useQueryState(['category', 'q', 'mode', 'level', 'state', 'sort'] as const)
  const { data, error, loading, reload } = useFetch(() => api.get<CoursesRes>('/courses', { ...q, page }), [key])
  const [view, setView] = useState<'grid' | 'list'>(() => { try { return (localStorage.getItem('cta-view') as 'grid' | 'list') || 'grid' } catch { return 'grid' } })
  const pickView = (v: 'grid' | 'list') => { setView(v); try { localStorage.setItem('cta-view', v) } catch { /* 私密模式 */ } }
  return (
    <Sheet>
      <PageHead eyebrow="Course Section" title="課程專區" desc="依分類、上課方式與難度找到適合的課程；額滿課程仍可登記備取。" crumbs={[['課程專區']]}>
        <div className="w-100"><SegTabs layout="courses" value={q.category} onChange={(v) => set({ category: v })} items={[{ v: '', t: '全部', n: data?.counts[''] }, ...CATEGORIES.map((c) => ({ v: c, t: c, icon: CATEGORY_INFO[c].icon, n: data?.counts[c] ?? 0 }))]} /></div>
      </PageHead>
      <section className="section-sm">
        <div className="container-xl">
          <div className="filter-bar mb-3">
            <SearchBox value={q.q} onSearch={(v) => set({ q: v })} placeholder="課程名稱、代碼或關鍵字" />
            <FSelect label="上課方式" value={q.mode} onChange={(v) => set({ mode: v })} options={Object.entries(MODES) as [string, string][]} />
            <FSelect label="難度" value={q.level} onChange={(v) => set({ level: v })} options={[...LEVELS]} />
            <FSelect label="報名狀態" value={q.state} onChange={(v) => set({ state: v })} options={[['open', '開放報名'], ['ended', '已截止']]} />
          </div>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <Found total={data?.total ?? 0} active={active} onClear={clear} unit="門課程" />
            <div className="d-flex align-items-center gap-2">
              <FSelect label="排序" value={q.sort} onChange={(v) => set({ sort: v })} all="開課日期" options={[['new', '最新上架'], ['hours', '時數最多']]} />
              <div className="btn-group" role="group" aria-label="檢視方式">
                <button className={`btn btn-icon ${view === 'grid' ? 'btn-dark' : 'btn-light'}`} onClick={() => pickView('grid')} aria-label="卡片檢視" aria-pressed={view === 'grid'}><I n="grip" /></button>
                <button className={`btn btn-icon ${view === 'list' ? 'btn-dark' : 'btn-light'}`} onClick={() => pickView('list')} aria-label="列表檢視" aria-pressed={view === 'list'}><I n="list" /></button>
              </div>
            </div>
          </div>
          {error ? <ErrorBox msg={error} onRetry={reload} /> : loading && !data ? (
            <div className="row g-4">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="col-md-6 col-lg-4"><Skel h={360} r={18} /></div>)}</div>
          ) : data && data.data.length === 0 ? (
            <div className="panel"><Empty icon="magnifying-glass" title="沒有符合條件的課程" text="試試其他關鍵字，或放寬上課方式與難度。"><button className="btn btn-soft" onClick={clear}>清除全部條件</button></Empty></div>
          ) : (
            <AnimatePresence mode="wait">
              {view === 'grid' ? (
                <motion.div key={`g${key}`} className="row g-4" initial={{ opacity: 0 }} animate={{ opacity: loading ? 0.5 : 1 }} exit={{ opacity: 0 }}>
                  {data?.data.map((c, i) => <motion.div key={c.id} className="col-md-6 col-lg-4" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}><CourseCard c={c} /></motion.div>)}
                </motion.div>
              ) : (
                <motion.div key={`l${key}`} className="table-card" initial={{ opacity: 0 }} animate={{ opacity: loading ? 0.5 : 1 }} exit={{ opacity: 0 }}>
                  <div className="scroll"><table className="dtable stack">
                    <thead><tr><th>課程</th><th>分類</th><th>上課方式</th><th>上課日期</th><th>報名截止</th><th className="r">名額</th><th>狀態</th></tr></thead>
                    <tbody>{data?.data.map((c) => (
                      <tr key={c.id} className="go" onClick={() => nav(`/courses/${c.id}`)}>
                        <td className="main"><span className="t1">{c.title}</span><span className="t2 mono">{c.code}・{c.hours} 小時・{c.level}</span></td>
                        <td data-label="分類"><span className="badge badge-soft-teal">{c.category}</span></td>
                        <td data-label="上課方式"><I n={MODE_ICON[c.mode]} className="text-teal me-1" />{MODES[c.mode]}</td>
                        <td data-label="上課日期" className="mono small">{range(c.startDate, c.endDate)}</td>
                        <td data-label="報名截止" className="mono small">{ymd(c.deadline)}</td>
                        <td data-label="名額" className="r num">{c.taken}/{c.capacity}</td>
                        <td className="st"><span className={`badge ${STATE[c.state].c}`}>{STATE[c.state].t}</span></td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                </motion.div>
              )}
            </AnimatePresence>
          )}
          {data && <Pager page={data.page} pages={data.pages} total={data.total} per={data.per} onPage={(p) => set({ page: p })} unit="門" />}
        </div>
      </section>
    </Sheet>
  )
}
