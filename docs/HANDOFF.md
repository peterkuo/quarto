# 專案交接 — Quarto (`quarto`)

## 目標與使用情境
- 全裝置離線優先 4×4 四屬性策略棋盤遊戲（桌機橫向雙欄＋手機直向單欄 `390×844` 零溢出），完整對齊 `xiangqi` 母版功能、`d6540e5` 最新共通規範與 6 道品質驗收。

## 使用者已確認的偏好、專案例外及原因
- 規則：標準 4×4（10 勝線）自動判勝（無須手動喊 Quarto），並於 `☰ 模式`／擺殘局內提供進階「2×2 方塊也算勝」（19 勝線）開關。
- 悔棋／記譜粒度：每個獨立動作（挑首子／放子／挑子）為一歷史節點；AI 對戰無條件可悔棋，同機雙人與線上 P2P 採雙方同意制（`#pvpConsentBanner`、`undo_req`／`undo_res`）。
- AI：純 JS 單一輕量版（MIT）即達數學完美解級別，不另出 `*-master`。
- 憲法 10 項清單：0 省略，全數實作。
- R053 分享歸類：**成果／互動／帶參數型** — 保留頂列獨立彎箭頭 `#quickShareBtn` 開 `#shareDialog`（內置頂「分享連結」`#shareNativeUrlBtn`、棋盤 PNG、QR Code、位置連結、棋譜與房號連結），結算畫面另於 `.status-right` 浮現高動機「分享」鈕 `#winShareBtn`，優先呼叫 `navigator.share`，不支援時降級複製乾淨網址並顯示 1.8s 不擠動版面 Toast。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`：8×16-bit 屬性 Bitboard、標準／2×2 雙規則、D4 對稱、`Q1:...` 盤面碼與文字棋譜匯入匯出。
- `ai.js`：Zobrist 置換表、雙階段 PVS、安全子／毒子剪枝、殘局完全算透、L1–L6 校準與 `opponentLevel` 勝率模型。
- `classics.js`：10 題驗證過之開局、避毒戰術、2×2 變體與精確殘局題庫。
- `pvp.js`：PeerJS Cloud WebRTC P2P、4 碼房號、最多 8 人唯讀觀戰、雙方同意電腦輔助與悔棋協商（`undo_req`／`undo_res`）及嚴格封包驗證。
- `app.js` / `style.css` / `index.html` / `locales.js`（18 語系）/ `qr.js`：
  - Design Tokens（`--bg`、`--surface`、`--ink`、`--accent`、`--line`、`--radius`、`--tap-min: 44px`）、`:focus-visible`、WCAG AA `--muted: #5b5449`、`@media (prefers-reduced-motion: reduce)`、SVG 棋盤鍵盤操作（`tabindex="0"` + Enter/Space）。
  - 防禦性前端：`localStorage` 全包裝 `try/catch`（僅用 `getItem`/`setItem`/`removeItem` 相容 `history.mjs`）並帶 `schemaVersion: 1`，損毀 JSON 或不相容版號安全降級；全域 `error`/`unhandledrejection` 逃生出口 `#errorHatch`（重設設定／`history.go(0)` 重新載入）。
  - Open Graph：`og:type`、`og:title`、`og:description`（`og:url`、`og:image` 置於 `<!-- web:head -->` 內避免污染 `offline.html`）。
  - 快捷鍵：`?` 開說明、`Esc` 關彈窗、`Ctrl/⌘+S` 下載離線單檔。
- `.github/workflows/verify.yml`：自動化 CI 執行 `verify.mjs`、`audit-quarto.mjs`、`audit-mutation.mjs`、`calibrate-levels.mjs` 及部署後 HTTP 檢查。
- 目前版本：`v003`（`v001` 離線快照已封存於 `history/v001.html` 與 `history/index.json`）。
- 遠端狀態：`remote_pending`（本機尚未設定 `origin` 遠端，因先前同時多專案建庫觸發 GitHub `createRepository` 速率限制 HTTP 403；尚未推送 GitHub Pages 與同步 `webApps`）。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `v002` `offline.html`（自動排除 `site.js`、`download.js`、`versions.js`、`pvp.js`，零外部 CDN／網路呼叫並通過 `history.mjs` 檢查）。
- 全部程式、SVG 2.5D 棋子與 PNG 圖示均為自製原創，採 MIT License（`by TaiOne`）。

## 本機預覽、測試、建置及發布指令
- 區網預覽：`node tools/preview.mjs 4201 --lan 192.168.1.25`
- 驗證指令：`node --test tools/verify.mjs`、`node tools/audit-quarto.mjs`、`node tools/audit-mutation.mjs`、`node tools/calibrate-levels.mjs`

## 已測項目與結果、實機待測項目
- 已測全綠燈（`v002`）：
  - `tools/verify.mjs`：18/18 PASS（18 語系完整翻譯、離線單檔、`history/v001.html` 封存驗證、QR 直接呼叫）。
  - `tools/audit-quarto.mjs`：Gate 1（3,000 局差分／67,446 手）、Gate 2（200 局不變量＋D4 8 對稱）、Gate 3（10 題經典／戰術／`opponentLevel`／殘局算透）、Gate 5（14 項 P2P 故障注入）全 PASS。
  - `tools/audit-mutation.mjs`：12/12 KILLED（100%）。
  - `tools/calibrate-levels.mjs`：ALL GREEN（L2vL1 75.0%、L3vL2 66.7%、L4vL3 74.0%、L5vL4 76.0%、L6vL5 65.6%；L3–L6 一步殺／避毒 0/40 漏失；L4–L6 100% 確定；P95 L1–L5 ≤ 84.30ms、L6 307.86ms）。
  - 無頭 Edge CDP 煙霧測試：Desktop `1280×800`、Mobile `390×844`、`file:// offline.html` 全數 0 `console.error`、0 `pageerror`、0 HTTP≥400、0px 水平溢位、主要按鈕 ≥ 44×44px、QR `200×200`、R053 1.8s 不擠動版面 Toast、`schemaVersion: 1` 重整還原與損毀／未來版號安全降級、同機雙人同意制悔棋、`?`/`Esc`、`#errorHatch`、`prefers-reduced-motion` 全 PASS。
- 實機待測／下一步：補建 GitHub 遠端倉庫 `peterkuo/quarto`、執行 `git push -u origin main` 啟用 GitHub Pages 並由協調者統一同步 `webApps` 公開清單；實體手機確認觸控手感與 4 屬性辨識度。

## 補推與公開上架紀錄（2026-12-26）
- **GitHub 儲存庫**：[peterkuo/quarto](https://github.com/peterkuo/quarto)（public，`main`）
- **正式網址 / Pages**：[https://peterkuo.github.io/quarto/](https://peterkuo.github.io/quarto/)（`main` / `/` 已啟用）
- **交付版本**：`v002`（程式提交 `ffe8e0e5b3a8e3c34fb22b89d9b3baf979bb0763`，純交接紀錄不升版）
- **公開目錄佇列**：已投遞進 `webapp-kit` `directory-queue`，待全批補推完成後合批同步至 `webApps`。

## v003 修繕紀錄（2026-12-26，依 `docs/REVIEW.md`）
- **關鍵 Bug 與防誤觸（Top 1）**：
  - 落實 `.cell-hit.is-disabled` / `.cell-group.is-disabled`：非落子階段（`give`、結算或非己方回合）關閉棋盤 hover 綠框與手指游標；`give` 階段誤點空盤時以 Top-Layer `#appToast` 引導先從棋池挑子。
  - `#newGameBtn` 於對局中（`history.length > 2 && !finished`）改為 2.5 秒內雙擊確認，防止誤觸毀檔。
  - 擺殘局 `#pendingPreview` 支援點擊與鍵盤（Enter/Space）清除待放手牌回到 `give` 階段；分享／匯出棋譜統一改讀 `currentExportState()`（修正在殘局模式複製到舊局的問題）。
  - 同機雙人（`local`）隱藏無效的 `#swapBtn` 並將 `.move-slot` 切為雙欄。
  - 修正 `engine.js` `parseImport` 與 `app.js` URL 還原在未帶 `&r=1` 或 `[Rule]` 時將 `Q1:B:...` 的 `rule2x2` 覆寫回 `false` 的問題。
  - 修正 P2P 認輸未同步給觀戰者（`pvp.js` `sync` 封包加入 `resignedWinner`，`app.js` 認輸時廣播觀戰同步）。
  - 離線單檔（`offline.html`）開啟雙人彈窗時禁用線上建房／加入頁籤並預設切至同機雙人模式。
- **手機端 44px 熱區與首屏緊湊化（Top 2）**：
  - `<= 820px` 下 `#poolGrid` 改為 4 欄 × 4 列緊湊大格（單格高 48px ≥ 44px），評估徽章 `.pool-badge` 移至右上角留白不遮棋子頂面孔洞，並收斂 `#pendingCard` 與棋盤高度提升單屏可視範圍。
- **80/20 主頁瘦身與傳播加分（Top 3）**：
  - 將 `#language` 移入 `#helpDialog`（手機頂欄收斂為單列）、`#evalStrengthSelect` 移入 `☰ 模式`（`#modeDialog`）、整併 `#ioDialog` 進 `#shareDialog` 底部折疊區；`#statusMeta` 改為多語步數文案（如 `第 12 手` / `Move 12`）；PNG 分享圖新增頂部 48px 無印風標題與戰況脈絡橫幅；補齊 18 語系 6 個新鍵值並重建 `offline.html`。
- **自動化驗收（v003 全綠燈）**：
  - `node tools/offline.mjs`：重建 `v003` `offline.html` 成功。
  - `node --test tools/verify.mjs`：18/18 PASS。
  - `node tools/audit-quarto.mjs`：Gate 1 / 2 / 3 / 5 全 PASS（含 `Q1:B` 2×2 保留與 `sync.resignedWinner` 回歸檢查）。
  - `stability-lint quarto`：0 error(s), 0 warn(s)。
  - `stability-smoke quarto`：5/5 gates PASS。

## v004 對齊 TWO-PLAYER-GAME-SPEC v2 + R163 護眼配色（2026-12-27）
- **版號與預設難度**：升至 `v004`；依 R106 預設 AI 難度調為新手友善 L2。
- **修復全部 `stability-lint` 警告（R110/R174、R168、R095）**：
  - `#helpDialog` 移至所有 `<dialog>` 第一個位置（R168）。
  - `#helpDialog` 底部 `<footer>`（`<!-- /web:install -->` 之外）補上 `https://peterkuo.github.io/webApps/` 回主頁連結（R110/R174），並於 `tools/verify.mjs` 與 `tools/history.mjs` 精確白名單放行該網址。
  - `app.js` `t(key)` 改用安全 fallback `?? ''`（R095）。
- **R163 護眼背景與功能區配色**：於「？」偏好設定新增 6 組校準預設色票（暖米白／羊皮紙／豆沙綠／霧藍冷灰／書房深茶木／深夜炭墨）與自訂 `<input type="color">`（WCAG 亮度推導 `--surface`/`--btn`/`--line`/`--ink`/`--danger`，深色模式棋盤微降亮度濾鏡防刺眼），持久化於 `quarto.theme.v1`，並補齊全部 18 語系翻譯。
- **手機 `390×844` 5 層 Flex 硬閘門與溢出修復**：隱藏手機 `.author-tag` 修正基線 `scrollWidth=407 > 390` 橫向溢出；`.board-stage { flex: 0 0 auto; }`、`.move-log { flex: 1 1 auto; }`、`#playBar button` 統一硬鎖 `44px`。
- **v2 體驗與 R099**：
  - 新增 `#evalBar` 細長勝率條（桌機 12px 垂直／手機 4px 水平，開關 0px 擠移）。
  - 猜招升級：防洩題自動隱藏評估提示／棋池徽章、`提示`／`看正解` 閉環、±3% 好手同認、不灌水首答命中率、不破梗 `#challenge=...` 分享挑戰題連結。
  - 賽後 3 大關鍵失誤覆盤（手動非同步掃描進度條＋SVG 勝率曲線＋點擊重練）與 `quarto.mistakes.v1` 本機錯題本分頁。
  - 進行中開新局（3s）、認輸、清空擺陣、清空錯題本、切換規則皆加 3 秒兩段確認（R099）。
- **驗收結果（v004）**：
  - `node tools/offline.mjs` 重建離線單檔通過。
  - `node --test tools/verify.mjs`：**18/18 PASS**；`node tools/audit-quarto.mjs`：**Gate 1/2/3/5 PASS**。
  - `stability-lint quarto`：**0 error(s), 0 warn(s)**；`stability-smoke quarto`：**8/8 gates PASS**。
  - 無頭 Edge v2 驗證：手機 `.topbar=44px`、`rawGap=11px`、按鈕全 `44px`、`overflow=false`、`overlap=false`、`evalShift=(0,0)px`、6 色票與自訂深色推導正常、桌機棋盤 `560×560`、0 錯誤。

## 2026-12-29 · wave4 QUARTO-P2-001

已修正「猜著模式揭示落子答案」。Chrome 本機與離線版回測及專案驗證 18 項通過，靜態檢查無新增項目。v005 僅本機預覽，未提交、未發布。
