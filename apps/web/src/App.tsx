import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { MotionConfig } from 'motion/react'
import type { Role } from '@cta/shared'
import { SessionProvider, useSession, homeOf } from './lib/session'
import { ToastProvider } from './components/ui'
import { PublicLayout, StudentLayout, AdminLayout, ScrollTop } from './components/layout'
import Home from './pages/site/Home'
import { About, Plan, Team, Org } from './pages/site/About'
import { NewsList, NewsDetail } from './pages/site/News'
import { CourseList } from './pages/site/Courses'
import CourseDetail from './pages/site/CourseDetail'
import { Partners, Faq, Contact, NotFound } from './pages/site/Misc'
import { Login, Register, RegisterDone, Verify, Forgot, Reset } from './pages/auth/Auth'

const My = lazy(() => import('./pages/my/My'))
const Admin = lazy(() => import('./pages/admin/Admin'))

function Loading() { return <div className="d-grid place-items-center py-5 text-secondary" style={{ minHeight: '50vh', placeItems: 'center' }}><span className="spinner-border text-primary" /></div> }

function Guard({ role, children }: { role: Role; children: ReactNode }) {
  const { ready, me } = useSession()
  const loc = useLocation()
  if (!ready) return <Loading />
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}&role=${role}`} replace />
  if (me.role !== role) return <Navigate to={homeOf(me.role)} replace />
  return <>{children}</>
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SessionProvider>
        <ToastProvider>
          <BrowserRouter>
            <ScrollTop />
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route index element={<Home />} />
                  <Route path="about" element={<About />} />
                  <Route path="about/plan" element={<Plan />} />
                  <Route path="about/team" element={<Team />} />
                  <Route path="about/org" element={<Org />} />
                  <Route path="news" element={<NewsList />} />
                  <Route path="news/:id" element={<NewsDetail />} />
                  <Route path="courses" element={<CourseList />} />
                  <Route path="courses/:id" element={<CourseDetail />} />
                  <Route path="partners" element={<Partners />} />
                  <Route path="faq" element={<Faq />} />
                  <Route path="contact" element={<Contact />} />
                  <Route path="login" element={<Login />} />
                  <Route path="register" element={<Register />} />
                  <Route path="register/done" element={<RegisterDone />} />
                  <Route path="verify" element={<Verify />} />
                  <Route path="forgot" element={<Forgot />} />
                  <Route path="reset" element={<Reset />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
                <Route path="my/*" element={<Guard role="student"><StudentLayout /></Guard>}>
                  <Route path="*" element={<My />} />
                </Route>
                <Route path="admin/*" element={<Guard role="admin"><AdminLayout /></Guard>}>
                  <Route path="*" element={<Admin />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </ToastProvider>
      </SessionProvider>
    </MotionConfig>
  )
}
