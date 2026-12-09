// 資安技能學院：要擷取成 Figma 畫面的頁面（手機 390、平板 834、桌機 1440 各一套），依身分分組
// path：網址；from＋click：先開清單再點第一筆進明細；open：載入後再點開彈窗；close：彈窗按鈕回到哪個畫面
const G = { guest: '01 訪客', student: '02 學員', admin: '03 管理者' }
const S = (role) => (id, name, path, extra) => Object.assign({ id, name, role, group: G[role], path }, extra || {})
const g = S('guest'), s = S('student'), a = S('admin')
module.exports = [
  g('home', '首頁', '/'),
  g('about', '關於學院・學院簡介', '/about'),
  g('plan', '關於學院・年度計畫', '/about/plan'),
  g('team', '關於學院・師資團隊', '/about/team'),
  g('org', '關於學院・組織架構', '/about/org'),
  g('news', '最新消息', '/news'),
  g('newsD', '最新消息內頁', null, { from: '/news', click: 'a[href^="/news/"]' }),
  g('courses', '課程專區', '/courses'),
  g('courseD', '課程介紹', null, { from: '/courses', click: 'a.btn-view[href^="/courses/"]' }),
  g('partners', '合作單位', '/partners'),
  g('faq', '常見問題', '/faq'),
  g('contact', '聯絡我們', '/contact'),
  g('login', '會員登入', '/login'),
  g('register', '註冊帳號', '/register'),
  g('forgot', '忘記密碼', '/forgot'),

  s('sSite', '首頁（學員登入後）', '/'),
  s('sCourses', '課程專區（學員）', '/courses'),
  s('sCourseD', '課程介紹（學員）', null, { from: '/courses', click: 'a.btn-view[href^="/courses/"]' }),
  s('sCourseD+enroll', '課程介紹・報名表單', null, { from: '/courses', click: 'a.btn-view[href*="?enroll=1"]', wait: '.mdl, .modal-dialog, [role="dialog"]', close: 'sCourseD' }),
  s('sHome', '學員專區首頁', '/my'),
  s('sEnroll', '報名課程瀏覽及取消', '/my/enrollments'),
  s('sEnroll+cancel', '報名課程・確認取消', '/my/enrollments', { open: 'td.act .btn-outline-danger', close: 'sEnroll' }),
  s('sOnline', '線上課程上課', '/my/online'),
  s('sOnlineD', '線上課程・課程內容', null, { from: '/my/online', click: 'a[href^="/my/online/"]' }),
  s('sOnsite', '實體課程上課', '/my/onsite'),
  s('sHistory', '學習歷程', '/my/history'),
  s('sCert', '研習證明', null, { from: '/my/history', click: 'a[href^="/my/certificate/"]' }),
  s('sProfile', '個人資料修改', '/my/profile'),
  s('sPassword', '變更密碼', '/my/password'),

  a('aHome', '營運總覽', '/admin'),
  a('aEnroll', '報名審核', '/admin/enrollments'),
  a('aEnroll+view', '報名審核・報名明細', '/admin/enrollments', { open: 'td.act .btn-light', close: 'aEnroll' }),
  a('aCourses', '課程管理', '/admin/courses'),
  a('aCourseEdit', '課程管理・編輯課程', null, { from: '/admin/courses', click: 'td.main a[href^="/admin/courses/"]' }),
  a('aCourseNew', '課程管理・新增課程', '/admin/courses/new'),
  a('aStudents', '學員管理', '/admin/students', { rows: 'aStudent' }),
  a('aStudent', '學員管理・學員資料', null, { from: '/admin/students', click: 'tr.go' }),
  a('aNews', '最新消息管理', '/admin/news'),
  a('aFaqs', '常見問題管理', '/admin/faqs'),
  a('aMessages', '聯絡訊息', '/admin/messages'),
  a('aLogs', '操作紀錄', '/admin/logs'),
  a('aMore', '更多功能（手機、平板）', '/admin/more', { devs: ['p', 't'] }),
]
// 網址 → 畫面（依目前身分）；學員看到的前台頁面，只有首頁、課程有學員版，其他連到訪客版
module.exports.route = function (path, role) {
  const p = path.replace(/\?.*$/, ''), q = path.includes('?enroll=1')
  const R = [
    [/^\/$/, role === 'student' ? 'sSite' : 'home'], [/^\/about$/, 'about'], [/^\/about\/plan$/, 'plan'], [/^\/about\/team$/, 'team'], [/^\/about\/org$/, 'org'],
    [/^\/news$/, 'news'], [/^\/news\/[^/]+$/, 'newsD'],
    [/^\/courses$/, role === 'student' ? 'sCourses' : 'courses'],
    [/^\/courses\/[^/]+$/, role === 'student' ? (q ? 'sCourseD+enroll' : 'sCourseD') : (q ? 'login' : 'courseD')],
    [/^\/partners$/, 'partners'], [/^\/faq$/, 'faq'], [/^\/contact$/, 'contact'],
    [/^\/login$/, role === 'guest' ? 'login' : null], [/^\/register$/, 'register'], [/^\/forgot$/, 'forgot'],
    [/^\/my$/, role === 'student' ? 'sHome' : 'login'], [/^\/my\/enrollments$/, 'sEnroll'], [/^\/my\/online$/, 'sOnline'], [/^\/my\/online\/[^/]+$/, 'sOnlineD'],
    [/^\/my\/onsite$/, 'sOnsite'], [/^\/my\/history$/, 'sHistory'], [/^\/my\/certificate\/[^/]+$/, 'sCert'], [/^\/my\/profile$/, 'sProfile'], [/^\/my\/password$/, 'sPassword'],
    [/^\/admin$/, 'aHome'], [/^\/admin\/enrollments$/, 'aEnroll'], [/^\/admin\/courses$/, 'aCourses'], [/^\/admin\/courses\/new$/, 'aCourseNew'], [/^\/admin\/courses\/[^/]+$/, 'aCourseEdit'],
    [/^\/admin\/students$/, 'aStudents'], [/^\/admin\/students\/[^/]+$/, 'aStudent'], [/^\/admin\/news$/, 'aNews'], [/^\/admin\/faqs$/, 'aFaqs'],
    [/^\/admin\/messages$/, 'aMessages'], [/^\/admin\/logs$/, 'aLogs'], [/^\/admin\/more$/, 'aMore'],
  ]
  if (role === 'guest' && /^\/(my|admin)/.test(p)) return 'login'
  for (const [re, id] of R) if (re.test(p)) return id
  return null
}
