# 資安技能學院 CyberSkills Academy

為校園資訊人員設計的資安課程平台：課程報名、線上學習、測驗與問卷、實體簽到、學習歷程與研習證明。這是作品集示範網站，**單位、人物與聯絡方式皆為虛構**。

## 角色

| 角色 | 示範帳號 | 可以做的事 |
| --- | --- | --- |
| 訪客 | 不需登入 | 瀏覽課程、最新消息、常見問題，註冊、留言 |
| 學員 | student@example.com | 報名與取消、線上上課（章節 → 測驗 → 問卷）、實體簽到、學習歷程、研習證明、個人資料 |
| 管理者 | admin@example.com | 營運總覽、批次審核報名（不會超過名額）、課程與題庫、學員停權、消息、常見問題排序、回覆留言、操作紀錄 |

密碼都是 `Demo1234!`，登入頁已預先填好。每位訪客進站會拿到一份獨立的示範資料（沙盒），30 天沒使用就自動清除，可以放心操作。

## 技術

- 前端：React 19、React Router 7、Vite 7、Bootstrap 5.3.9（Sass 客製）、Font Awesome Free 7.3.1、Motion 12
- 後端：Node.js、Express 5、zod 4、mysql2（MySQL／MariaDB／TiDB）
- 安全：JWT httpOnly Cookie、CSRF 雙重送出、登入鎖定、速率限制、所有資料表以沙盒隔離
- 部署：Vercel（靜態網站＋無伺服器函式），資料庫 TiDB Serverless

## 本機開發

```bash
npm install
cp .env.example .env            # 設定 DATABASE_URL
npm run db:setup                # 建立資料表
npm run dev                     # API :4200、網站 :5174
npm test                        # API 流程測試（使用 cta_test 資料庫）
```

## Docker

```bash
# 開發環境（熱更新，不必在主機安裝 Node.js）
docker compose -f docker-compose.dev.yml up
#   網站 http://localhost:5174、API http://localhost:4200/api/health、MySQL 127.0.0.1:3311（帳號／密碼 cta）
#   測試：docker compose -f docker-compose.dev.yml exec api npm test

# 正式版映像本機試跑
docker compose up --build        # http://localhost:4210
```

埠號被占用時可用 `WEB_PORT`、`API_PORT`、`DB_PORT`（正式版為 `APP_PORT`）改掉。

## 部署到 Vercel

1. 匯入這個 repo，Framework 選 Other（`vercel.json` 已設定好建置與路由）。
2. 環境變數只需要 `DATABASE_URL`（TiDB 連線字串，資料庫名稱建議 `cta`）。
3. 不需要手動建表：API 第一次啟動時會自動執行資料表遷移。
4. （選用）站長模式：在 Vercel 加上 `OWNER_PASSWORD`（至少 12 字元的隨機密碼，只放在環境變數，不要寫進程式碼）。
   登入頁會多一個「站長」選項，帳號 `owner@example.com`（可用 `OWNER_EMAIL` 改），進去後是永久保存的正式資料，和訪客的示範資料完全分開。
   站長密碼以環境變數為準，要改密碼就改環境變數後重新部署。
5. 訪客的示範資料預設 30 天沒使用才清除（`SANDBOX_TTL_HOURS`，預設 720）。
