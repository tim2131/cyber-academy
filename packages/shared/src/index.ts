// 前後端共用：常數、驗證規則、資料型別
import { z } from 'zod'

/* ------------------------------------------------------------ 品牌與示範帳號 */
export const BRAND = { name: '資安技能學院', en: 'CyberSkills Academy', short: '資安技能學院' } as const
export const DEMO_PASSWORD = 'Demo1234!'
export const ROLES = ['student', 'admin'] as const
export type Role = (typeof ROLES)[number]
export const DEMO_ACCOUNTS = [
  { role: 'student', email: 'student@example.com', label: '學員', name: '林宜蓁', hint: '報名課程、線上上課與測驗、實體課程簽到、學習歷程與證書' },
  { role: 'admin', email: 'admin@example.com', label: '管理者', name: '陳志豪', hint: '營運總覽、課程與報名審核、學員、最新消息、常見問題、聯絡訊息' },
] as const

/* ------------------------------------------------------------ 課程 */
export const CATEGORIES = ['職能訓練', '專業訓練', '證照訓練', '通識訓練'] as const
export type Category = (typeof CATEGORIES)[number]
export const CATEGORY_INFO: Record<Category, { en: string; desc: string; tone: string; icon: string }> = {
  職能訓練: { en: 'Role-based', desc: '依資安職務（管理、技術、稽核）規劃的系統化課程', tone: 'teal', icon: 'fa-user-shield' },
  專業訓練: { en: 'Advanced', desc: '滲透測試、事件應變、雲端安全等進階實作', tone: 'navy', icon: 'fa-terminal' },
  證照訓練: { en: 'Certification', desc: '對應國際證照考綱的衝刺班與模擬考', tone: 'green', icon: 'fa-award' },
  通識訓練: { en: 'Awareness', desc: '給全體教職員的資安意識與個資保護', tone: 'amber', icon: 'fa-lightbulb' },
}
export const MODES = { online: '線上課程', onsite: '實體課程', hybrid: '混成課程' } as const
export type Mode = keyof typeof MODES
export const LEVELS = ['入門', '進階', '專業'] as const
export const COURSE_STATUS = { published: '開放報名', closed: '已截止', draft: '草稿' } as const

/** 報名狀態：待審核 → 正取／備取／未錄取；學員可自行取消 */
export const ENROLL_STATUS = {
  pending: { label: '待審核', tone: 'warning' },
  accepted: { label: '正取', tone: 'success' },
  waitlist: { label: '備取', tone: 'info' },
  rejected: { label: '未錄取', tone: 'secondary' },
  cancelled: { label: '已取消', tone: 'secondary' },
} as const
export type EnrollStatus = keyof typeof ENROLL_STATUS

export const NEWS_CATEGORIES = ['公告', '招生', '活動', '成果'] as const
export const FAQ_CATEGORIES = ['帳號', '報名', '上課', '證書'] as const
export const MESSAGE_TOPICS = ['課程諮詢', '報名問題', '帳號問題', '合作提案', '其他'] as const
export const ORG_TYPES = ['大專校院', '高中職', '國中小', '教育行政機關', '其他'] as const

/** 線上課程測驗：80 分及格；問卷滿意度 1～5 */
export const PASS_SCORE = 80
export const SURVEY = [
  { k: 'content', q: '課程內容符合我的工作需求' },
  { k: 'teacher', q: '講師講解清楚、能回應問題' },
  { k: 'pace', q: '課程節奏與時數安排適當' },
  { k: 'practice', q: '實作練習有助於理解' },
  { k: 'recommend', q: '我會推薦同事參加這門課' },
] as const
export type SurveyKey = (typeof SURVEY)[number]['k']

/* ------------------------------------------------------------ 驗證規則 */
const email = z.string().trim().toLowerCase().email('電子信箱格式不正確').max(120)
const password = z.string().min(8, '密碼至少 8 個字元').max(64, '密碼最多 64 個字元')
  .regex(/[A-Za-z]/, '密碼需包含英文字母').regex(/\d/, '密碼需包含數字')
const phone = z.string().trim().regex(/^09\d{2}-?\d{3}-?\d{3}$|^0\d{1,2}-?\d{6,8}$/, '電話格式不正確，例如 0912-345-678')
const name = z.string().trim().min(2, '請輸入姓名').max(20, '姓名最多 20 個字')
const date = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg)

export const loginSchema = z.object({ email, password: z.string().min(1, '請輸入密碼').max(128), remember: z.boolean().optional(), owner: z.boolean().optional() })
export const registerSchema = z.object({
  email, password, confirm: z.string(), name, phone,
  org: z.string().trim().min(2, '請輸入服務單位').max(40),
  orgType: z.enum(ORG_TYPES, { message: '請選擇單位類型' }),
  jobTitle: z.string().trim().min(1, '請輸入職稱').max(30),
  agree: z.literal(true, { message: '請先閱讀並同意服務條款' }),
}).refine((d) => d.confirm === d.password, { message: '兩次輸入的密碼不一樣', path: ['confirm'] })
export const forgotSchema = z.object({ email })
export const resetSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/), password, confirm: z.string() })
  .refine((d) => d.confirm === d.password, { message: '兩次輸入的密碼不一樣', path: ['confirm'] })
export const verifySchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/) })
export const changePasswordSchema = z.object({ current: z.string().min(1, '請輸入目前密碼'), next: password, confirm: z.string() })
  .refine((d) => d.confirm === d.next, { message: '兩次輸入的密碼不一樣', path: ['confirm'] })
  .refine((d) => d.current !== d.next, { message: '新密碼不能跟目前密碼一樣', path: ['next'] })
export const profileSchema = z.object({
  name, phone, org: z.string().trim().min(2, '請輸入服務單位').max(40), orgType: z.enum(ORG_TYPES, { message: '請選擇單位類型' }),
  jobTitle: z.string().trim().min(1, '請輸入職稱').max(30),
})
export const enrollSchema = z.object({ motive: z.string().trim().max(200, '最多 200 個字').default(''), agree: z.literal(true, { message: '請確認已閱讀注意事項' }) })
export const lessonSchema = z.object({ index: z.number().int().min(0).max(40) })
export const quizSubmitSchema = z.object({ answers: z.array(z.number().int().min(-1).max(3)).min(1).max(20) })
export const surveySchema = z.object({
  ratings: z.record(z.string(), z.number().int().min(1, '請評分').max(5)),
  comment: z.string().trim().max(300, '最多 300 個字').default(''),
}).refine((d) => SURVEY.every((s) => d.ratings[s.k] >= 1), { message: '每一題都要評分', path: ['ratings'] })
export const messageSchema = z.object({
  name, email, phone: z.string().trim().max(16).default(''),
  topic: z.enum(MESSAGE_TOPICS, { message: '請選擇問題類型' }),
  content: z.string().trim().min(10, '請至少輸入 10 個字').max(800, '最多 800 字'),
})

/* 後台 */
const chapter = z.object({ title: z.string().trim().min(2, '章節名稱至少 2 個字').max(40), mins: z.coerce.number().int().min(5, '每章至少 5 分鐘').max(600) })
const question = z.object({ q: z.string().trim().min(4, '題目至少 4 個字').max(120), options: z.array(z.string().trim().min(1, '選項不能空白').max(60)).length(4), answer: z.coerce.number().int().min(0).max(3) })
export const courseSchema = z.object({
  title: z.string().trim().min(4, '課程名稱至少 4 個字').max(60, '最多 60 個字'),
  category: z.enum(CATEGORIES, { message: '請選擇課程類別' }),
  mode: z.enum(['online', 'onsite', 'hybrid'], { message: '請選擇上課方式' }),
  level: z.enum(LEVELS),
  hours: z.coerce.number().min(1, '時數至少 1 小時').max(200, '時數最多 200 小時'),
  startDate: date('請選擇開課日期'),
  endDate: date('請選擇結訓日期'),
  deadline: date('請選擇報名截止日'),
  location: z.string().trim().min(2, '請填寫上課地點').max(60),
  capacity: z.coerce.number().int().min(5, '名額至少 5 人').max(500, '名額最多 500 人'),
  teacherIds: z.array(z.coerce.number().int().positive()).min(1, '請至少選一位講師').max(4, '最多 4 位講師'),
  summary: z.string().trim().min(10, '摘要至少 10 個字').max(160, '摘要最多 160 個字'),
  intro: z.string().trim().min(20, '課程簡介至少 20 個字').max(3000),
  chapters: z.array(chapter).min(1, '請至少新增一個章節').max(20),
  notes: z.string().trim().max(2000).default(''),
  status: z.enum(['published', 'closed', 'draft']),
}).refine((d) => d.endDate >= d.startDate, { message: '結訓日期不能早於開課日期', path: ['endDate'] })
  .refine((d) => d.deadline <= d.startDate, { message: '報名截止日要在開課日（含）之前', path: ['deadline'] })
export const quizSchema = z.object({ quiz: z.array(question).min(3, '至少 3 題').max(20, '最多 20 題') })
export const decideSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, '請先勾選報名資料').max(200),
  status: z.enum(['accepted', 'waitlist', 'rejected', 'pending']),
  note: z.string().trim().max(200).optional(),
})
export const newsSchema = z.object({
  title: z.string().trim().min(4, '標題至少 4 個字').max(80), category: z.enum(NEWS_CATEGORIES, { message: '請選擇分類' }),
  summary: z.string().trim().min(10, '摘要至少 10 個字').max(200),
  body: z.string().trim().min(20, '內文至少 20 個字').max(6000), pinned: z.boolean(), status: z.enum(['published', 'draft']),
  publishedAt: date('請選擇發布日期'),
})
export const faqSchema = z.object({ category: z.enum(FAQ_CATEGORIES, { message: '請選擇分類' }), q: z.string().trim().min(4, '問題至少 4 個字').max(120), a: z.string().trim().min(10, '回答至少 10 個字').max(2000) })
export const faqSortSchema = z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
export const replySchema = z.object({ reply: z.string().trim().min(5, '回覆至少 5 個字').max(800, '回覆最多 800 個字') })
export const userStatusSchema = z.object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().max(100).optional() })

/* ------------------------------------------------------------ 型別 */
export interface Me { email: string; name: string; phone: string; org: string; orgType: string; jobTitle: string; verified: boolean; role: Role; createdAt: string }
export interface Paged<T> { data: T[]; total: number; page: number; pages: number; per: number; counts?: Record<string, number>; facets?: Record<string, unknown> }
