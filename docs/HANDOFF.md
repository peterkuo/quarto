# 專案交接 — Quarto (`quarto`)

## 目標與使用情境
- 全裝置離線優先 4×4 四屬性策略棋盤遊戲（桌機橫向雙欄＋手機直向單欄 `390×844` 零溢出），完整對齊 `xiangqi` 母版功能與 6 道品質驗收。

## 使用者已確認的偏好、專案例外及原因
- 規則：標準 4×4（10 勝線）自動判勝（無須手動喊 Quarto），並於 `☰ 模式`／擺殘局內提供進階「2×2 方塊也算勝」（19 勝線）開關。
- 悔棋／記譜粒度：每個獨立動作（挑首子／放子／挑子）為一歷史節點，方便精準悔棋、猜著與接手續下。
- AI：純 JS 單一輕量版（MIT）即達數學完美解級別，不另出 `*-master`。
- 憲法 10 項清單：0 省略，全數實作。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`：8×16-bit 屬性 Bitboard、標準／2×2 雙規則、D4 對稱、`Q1:...` 盤面碼與文字棋譜匯入匯出。
- `ai.js`：Zobrist 置換表、雙階段 PVS、安全子／毒子剪枝、殘局完全算透、L1–L6 校準與 `opponentLevel` 勝率模型。
- `classics.js`：10 題驗證過之開局、避毒戰術、2×2 變體與精確殘局題庫。
- `pvp.js`：PeerJS Cloud WebRTC P2P、4 碼房號、最多 8 人唯讀觀戰、雙方同意電腦輔助與嚴格封包驗證。
- `app.js` / `style.css` / `index.html` / `locales.js`（18 語系）/ `qr.js`：完整前端介面與 `localStorage` 自動續盤（`quarto.state.v1`）。
- 目前版本：`v001`（已完成本機 `main` 首次提交 `8b06b3f`；因同時多專案建庫觸發 GitHub `createRepository` 短期速率限制 HTTP 403，尚未建立遠端 `peterkuo/quarto`、推送 Pages 與同步 `webApps`）。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `offline.html`（自動排除 `site.js`、`download.js`、`versions.js`、`pvp.js`，確保 0 網路呼叫並通過 `history.mjs` 封存安全檢查）。
- 全部程式、SVG 2.5D 棋子與 PNG 圖示均為自製原創，採 MIT License（`by TaiOne`）。

## 本機預覽、測試、建置及發布指令
- 區網預覽（執行中）：`http://192.168.1.25:4201`（`node tools/preview.mjs 4201 --lan 192.168.1.25`）
- 驗證指令：`node --test tools/verify.mjs`、`node tools/audit-quarto.mjs`、`node tools/audit-mutation.mjs`、`node tools/calibrate-levels.mjs`。

## 已測項目與結果、實機待測項目
- 已測全綠燈：Gate 1–6、`verify.mjs` 18/18、12/12 突變 100% KILLED、`calibrate-levels.mjs` 全項達標、Desktop `1280×800` & Mobile `390×844` Edge Chromium E2E（0 錯誤、0px 溢出、QR `<svg>` `200×200` 渲染、打譜／擺殘局／匯入／評估全過）。
- 待使用者試玩確認：實體手機手感與 4 屬性辨識度確認；獲准「發布」後才執行 `git init`／提交／推送 GitHub Pages 與 `webApps` 同步。
