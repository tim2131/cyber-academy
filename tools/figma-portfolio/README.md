# Figma 作品集版產生工具（外掛「資安技能學院 作品集整備」）

從網站實際畫面產生 Figma 作品集檔：依身分（訪客／學員／管理者）× 裝置（桌機 1440、平板 834、手機 390）擷取每一頁，轉成可編輯圖層（文字、色塊、圖示），並接上原型連線。

1. 啟動網站（`npm run dev`，網址預設 http://127.0.0.1:5174）
2. 擷取：`node tools/figma-portfolio/grab.js`（可加 `ROLES=guest DEVS=d` 或頁面 id 只擷取部分），輸出到 `out/`
3. 產生外掛程式：`node build.js build guest|student|admin`，依序在 Figma 執行；最後 `node build.js links` 接原型連線與流程起點
4. Figma：外掛 › 開發 › 從 manifest 匯入 `manifest.json`，在檔名含「資安技能學院」的作品集檔執行（原稿不會被改到）；畫面分成「桌機／平板／手機」三頁，`arch/` 是架構圖（資訊架構、跨角色流程、各身分）

產生外掛前先跑 `node audit.js`（不透明圖層擋住文字／圖示、文字互相重疊）與 `node textfit.js`（文字溢出外框），兩個都要是 0。

`out/`、`code*.js` 是產出檔，不進版控。
