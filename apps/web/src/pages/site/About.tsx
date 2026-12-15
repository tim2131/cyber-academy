import { Link } from 'react-router'
import { CATEGORIES, CATEGORY_INFO } from '@cta/shared'
import { api } from '../../lib/api'
import { useFetch, useTitle } from '../../lib/hooks'
import { I, Reveal, CountUp, Skel, ErrorBox } from '../../components/ui'
import { PageHead, Sheet } from '../../components/layout'

const SUB: [string, string][] = [['學院簡介', '/about'], ['培訓計畫', '/about/plan'], ['師資團隊', '/about/team'], ['組織架構', '/about/org']]
function SubNav({ on }: { on: string }) {
  return (
    <div className="d-flex flex-wrap justify-content-center gap-2">
      {SUB.map(([t, to]) => <Link key={to} to={to} className={`btn btn-sm ${on === to ? 'btn-primary' : 'btn-outline-secondary'}`}>{t}</Link>)}
    </div>
  )
}

interface StatsRes { stats: { courses: number; teachers: number; learners: number; enrollments: number; completed: number; hours: number; orgs: number; satisfaction: number; surveys: number }; byCategory: { category: string; courses: number; avgHours: number; totalHours: number }[] }
const useStats = () => useFetch(() => api.get<StatsRes>('/stats'), [])

export function About() {
  useTitle('學院簡介')
  const st = useStats().data?.stats
  const VALUES = [
    { icon: 'school', t: '從校園情境出發', d: '課程案例取自學校真實會遇到的問題：校務系統、宿網、教學平台與個資。' },
    { icon: 'flask-vial', t: '動手做才算數', d: '每門專業課程都有實作環境，學員在隔離的靶機上練習，不怕弄壞正式系統。' },
    { icon: 'arrows-spin', t: '學完能持續運作', d: '提供範本、檢核表與課後社群，讓學員回到學校能把制度跑起來。' },
  ]
  return (
    <Sheet>
      <PageHead eyebrow="About Us" title="學院簡介" desc="我們相信資安不是買一套設備就結束，而是一群懂得判斷、能夠應變的人。" crumbs={[['關於學院'], ['學院簡介']]}><SubNav on="/about" /></PageHead>
      <section className="section">
        <div className="container-xl">
          <div className="row g-5 align-items-center">
            <div className="col-lg-6">
              <Reveal><div className="eyebrow">Our mission</div><h2 className="section-title">讓每一所學校，都有自己的資安人才</h2>
                <p className="text-secondary">資安技能學院是為各級學校資訊人員規劃的進修平台。學校資訊單位往往人力有限，卻要同時負責網路、系統、設備與資安稽核；我們把這些工作需要的能力拆成可以學、可以練、可以驗證的課程。</p>
                <p className="text-secondary mb-0">課程依「職能、專業、證照、通識」四大類規劃，由具備校園與業界經驗的講師授課，線上與實體並行，學員的研習時數與證明都會保存在個人學習歷程中。</p>
              </Reveal>
            </div>
            <div className="col-lg-6">
              <div className="row g-3">
                {[[st?.learners, '', '位學員參與課程'], [st?.orgs, '', '個學員服務單位'], [st?.hours, '', '小時累計結業時數'], [st?.satisfaction, ' / 5', `分課後滿意度（${st?.surveys ?? 0} 份問卷）`]].map(([v, s2, t], i) => (
                  <div key={i} className="col-6"><Reveal delay={i * 0.08} className="kpi"><div className="v">{v === undefined ? '–' : <CountUp to={v as number} dec={i === 3 ? 1 : 0} suffix={s2 as string} />}</div><div className="d">{t}</div></Reveal></div>
                ))}
              </div>
            </div>
          </div>
          <div className="row g-4 mt-4">
            {VALUES.map((v, i) => (
              <div key={v.t} className="col-md-4"><Reveal delay={i * 0.1} className="cat-tile tone-teal"><span className="ic"><I n={v.icon} /></span><h3>{v.t}</h3><p>{v.d}</p></Reveal></div>
            ))}
          </div>
        </div>
      </section>
      <section className="section pt-0">
        <div className="container-xl">
          <Reveal><div className="eyebrow">Milestones</div><h2 className="section-title mb-4">發展歷程</h2></Reveal>
          <div className="timeline">
            {[['112', '平台啟用', '首批職能課程上線，開始受理校園資訊人員報名。'], ['113', '開設證照班', '新增 CISSP、Security+ 證照課程與模擬考題庫。'], ['114', '資安技能地圖 1.0', '依校園資訊職務整理角色與對應能力。'], ['115', '混成學習', '線上＋實體混成課程上線，學習歷程與研習證明全面數位化。']].map(([y, t, d], i) => (
              <Reveal key={y} delay={i * 0.08} className="tl"><span className="mono text-teal fw-semibold">{y} 年</span><h3 className="h6 mt-1 mb-1">{t}</h3><p className="text-secondary small mb-0">{d}</p></Reveal>
            ))}
          </div>
        </div>
      </section>
    </Sheet>
  )
}

export function Plan() {
  useTitle('培訓計畫')
  const sd = useStats().data
  const STAGES = [
    { t: '基礎', en: 'Foundation', d: '建立共同語言：資安意識、個資保護與學校資安管理制度概念。', who: '全體教職員、新進資訊人員', cats: ['通識訓練', '職能訓練'] },
    { t: '進階', en: 'Practitioner', d: '針對職務深入：網路與端點防護、稽核實務、事件通報與應變。', who: '資訊組長、系統與網路管理者', cats: ['職能訓練', '專業訓練'] },
    { t: '專業', en: 'Expert', d: '攻防實作與證照：滲透測試、數位鑑識、雲端安全、國際證照衝刺。', who: '資安專責人員、資訊中心主管', cats: ['專業訓練', '證照訓練'] },
  ]
  return (
    <Sheet>
      <PageHead eyebrow="Training Plan" title="培訓計畫" desc={`本年度依三階段學習路徑規劃 ${sd?.stats.courses ?? '…'} 門課程，學員可依職務選擇起點。`} crumbs={[['關於學院', '/about'], ['培訓計畫']]}><SubNav on="/about/plan" /></PageHead>
      <section className="section">
        <div className="container-xl">
          <div className="row g-4">
            {STAGES.map((s, i) => (
              <div key={s.t} className="col-lg-4">
                <Reveal delay={i * 0.12} className="panel h-100 position-relative overflow-hidden">
                  <div className="position-absolute end-0 top-0 num" aria-hidden="true" style={{ pointerEvents: 'none', zIndex: 0, fontSize: '6rem', lineHeight: 1, color: 'rgba(15,127,125,.07)', fontWeight: 700, padding: '0 1rem' }}>0{i + 1}</div>
                  <div className="eyebrow">{s.en}</div>
                  <h2 className="h3 mt-1">{s.t}階段</h2>
                  <p className="text-secondary">{s.d}</p>
                  <div className="info-row"><span><I n="user-group" />適合對象</span><span>{s.who}</span></div>
                  <div className="d-flex flex-wrap gap-2 mt-3">{s.cats.map((c) => <Link key={c} to={`/courses?category=${encodeURIComponent(c)}`} className="badge badge-soft-teal text-decoration-none"><I n={CATEGORY_INFO[c as keyof typeof CATEGORY_INFO].icon} className="me-1" />{c}</Link>)}</div>
                </Reveal>
              </div>
            ))}
          </div>
          <Reveal className="panel mt-4">
            <div className="panel-hd"><h2><I n="table-cells" />課程分類與時數規劃</h2></div>
            <div className="table-card"><div className="scroll"><table className="dtable stack">
              <thead><tr><th>分類</th><th>說明</th><th className="r">年度門數</th><th className="r">平均時數</th></tr></thead>
              <tbody>
                {CATEGORIES.map((c, i) => <tr key={c}><td className="main"><span className="t1"><I n={CATEGORY_INFO[c].icon} className="text-teal me-2" />{c}</span></td><td data-label="說明" className="full">{CATEGORY_INFO[c].desc}</td><td data-label="年度門數" className="r num">{sd ? sd.byCategory[i].courses : '–'}</td><td data-label="平均時數" className="r num">{sd ? `${sd.byCategory[i].avgHours} 小時` : '–'}</td></tr>)}
              </tbody>
            </table></div></div>
          </Reveal>
        </div>
      </section>
    </Sheet>
  )
}

interface Teacher { id: number; name: string; title: string; org: string; expertise: string; bio: string; certs: string[]; tone: number; courses: number }
export function Team() {
  useTitle('師資團隊')
  const { data, error, reload } = useFetch(() => api.get<{ teachers: Teacher[] }>('/teachers'), [])
  return (
    <Sheet>
      <PageHead eyebrow="Our Team" title="師資團隊" desc="講師來自學校資訊單位、資安顧問公司與雲端服務業者，課程內容都經過實務驗證。" crumbs={[['關於學院', '/about'], ['師資團隊']]}><SubNav on="/about/team" /></PageHead>
      <section className="section">
        <div className="container-xl">
          {error ? <ErrorBox msg={error} onRetry={reload} /> : (
            <div className="row g-4">
              {data ? data.teachers.map((t, i) => (
                <div key={t.id} className="col-md-6"><Reveal delay={(i % 2) * 0.08} className="teacher card-lift">
                  <div className={`pic tone${t.tone % 4}`}>{t.name.slice(0, 1)}</div>
                  <div className="min-w-0">
                    <div className="d-flex flex-wrap align-items-center gap-2"><h3 className="h5 mb-0">{t.name}</h3><span className="badge badge-soft-teal">{t.title}</span></div>
                    <div className="small text-secondary mt-1"><I n="building" className="me-1" />{t.org}・授課 {t.courses} 門</div>
                    <p className="small mt-2 mb-2">{t.bio}</p>
                    <div className="small"><b className="text-teal me-1">專長</b>{t.expertise}</div>
                    <div>{t.certs.map((c) => <span key={c} className="cert-chip">{c}</span>)}</div>
                  </div>
                </Reveal></div>
              )) : [0, 1, 2, 3].map((i) => <div key={i} className="col-md-6"><Skel h={170} r={18} /></div>)}
            </div>
          )}
        </div>
      </section>
    </Sheet>
  )
}

export function Org() {
  useTitle('組織架構')
  const GROUPS = [
    { icon: 'book-open-reader', t: '課程規劃組', d: '年度課程地圖、講師邀請、教材審查', who: '組長 王淑芬', tel: '分機 1201' },
    { icon: 'clipboard-check', t: '教務行政組', d: '報名審核、上課通知、研習時數與證明', who: '組長 李家豪', tel: '分機 1202' },
    { icon: 'server', t: '平台技術組', d: '學習平台維運、實作環境、帳號問題', who: '組長 張雅雯', tel: '分機 1203' },
    { icon: 'bullhorn', t: '推廣合作組', d: '合作學校聯繫、活動辦理、成果發布', who: '組長 周建宏', tel: '分機 1204' },
  ]
  return (
    <Sheet>
      <PageHead eyebrow="Organizational Structure" title="組織架構" desc="學院下設四個組別，分工負責課程、教務、平台與推廣。" crumbs={[['關於學院', '/about'], ['組織架構']]}><SubNav on="/about/org" /></PageHead>
      <section className="section">
        <div className="container-xl">
          <div className="d-flex flex-column align-items-center">
            <Reveal className="org-node top" ><span className="d-block mb-1" style={{ color: '#45BFBD' }}><I n="user-tie" /></span><b>學院主任</b><small>綜理學院業務</small></Reveal>
            <div style={{ width: 2, height: 28, background: '#CFDAE0' }} />
            <Reveal delay={0.1} className="org-node" ><b>諮詢委員會</b><small>學界與業界委員 7 名</small></Reveal>
            <div style={{ width: 2, height: 28, background: '#CFDAE0' }} />
            <div className="d-none d-lg-block" style={{ height: 2, width: '75%', background: '#CFDAE0' }} />
          </div>
          <div className="row g-4 mt-0 mt-lg-2">
            {GROUPS.map((g, i) => (
              <div key={g.t} className="col-sm-6 col-lg-3"><Reveal delay={0.15 + i * 0.08} className="cat-tile tone-navy text-center">
                <span className="ic mx-auto"><I n={g.icon} /></span><h3>{g.t}</h3><p>{g.d}</p>
                <div className="small mt-3 pt-3 border-top"><b className="d-block text-ink">{g.who}</b><span className="text-secondary">(02) 2000-0000 {g.tel}</span></div>
              </Reveal></div>
            ))}
          </div>
        </div>
      </section>
    </Sheet>
  )
}
