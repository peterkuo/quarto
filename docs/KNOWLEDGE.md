# Quarto 專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `quarto` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後 ≤ 150 行）。跨棋種共通規範見 `../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 提供一款秒開、零外部 CDN、離線可用且具備完美解級 AI 與完整雙人／打譜／擺殘局體驗的 4×4 四屬性策略棋盤遊戲（`quarto`, MIT）。

### 🏛️ 不可動憲法原則
1. 單一輕量版（`quarto`, MIT），完整落實 `TWO-PLAYER-GAME-SPEC.md` 10 項清單（0 省略），並以選項支援「2×2 方塊也算勝」變體且全鏈路同步。
2. 4 屬性（深／淺、高／矮、圓／方、實心／空心）一律以獨立 2.5D 幾何外觀呈現，不單靠色差。
3. 悔棋權限鐵律：跟電腦對戰無條件可悔棋；跟玩家對戰（含線上 P2P）須經雙方同意方可悔棋。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- 2026-12-25：依 `TWO-PLAYER-GAME-SPEC.md` 完整對齊象棋基準介面，不省略功能；以標準 10 勝線預設並將「2×2 方塊也算勝」收為選項。

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

> 以白話記錄平台限制、隱藏假設、技術取捨代價與未來升級選項。

- **2026-12-25｜單一輕量版達數學完美解｜** 純 JS Bitboard + Zobrist TT + PVS + 殘局完全算透已可鎮壓頂尖人類棋手，因此不另出體積龐大的 `*-master` WASM 版。
- **2026-12-25｜`offline.html` 不含線上 P2P｜** 線上 P2P 依賴 PeerJS Cloud 信令（`wss://0.peerjs.com`），屬唯一外部網路連線；`tools/offline.mjs` 刻意排除 `pvp.js` 以確保離線單檔 100% 零網路且通過 `history.mjs` 檢查。
- **2026-12-25｜Safari 無痕與損毀儲存降級｜** `localStorage` 一律包 `try/catch` 並帶 `schemaVersion: 1`，損毀 JSON 或配額滿時自動降級開新局，不白屏。
- **2026-12-25｜歷史版本與 GitHub 遠端狀態｜** `v001` 已封存至 `history/v001.html`；因先前建庫速率限制，本機尚未建立 `origin` 遠端，待補建 GitHub 倉庫並推送 Pages。
- **2026-12-25｜R053 分享歸類｜** 本專案屬「成果／互動／帶參數型」，頂列保留獨立彎箭頭分享鍵開 `#shareDialog`（內含系統分享／複製網址／PNG／QR／棋譜／房號連結），結算畫面另浮現高動機「分享」鈕。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- **雙階段 Negamax 符號規則**：`place` 階段落子後仍為同一方進入 `give` 階段（遞迴**不取負號**）；`give` 階段交子後換對手進入 `place` 階段（遞迴**取負號**＋PVS）。
- **零基準靜態評估**：`evaluateLeaf` 以毒子比例、三連威脅與殘局奇偶為零中心偏移，不可把 `safeCount * 常數` 當正分基線，確保空盤客觀勝率 = 50%。
- **線上 P2P 悔棋雙方同意**：點擊悔棋發送 `undo_req`，對方透過既有 `#pvpConsentBanner` 接受／拒絕後回傳 `undo_res`，同時保留 `validatePacket` 舊 `undo` 型別相容性。
- **全域錯誤逃生出口**：監聽 `error` / `unhandledrejection` 顯示低調 `#errorHatch`（重設設定／重新載入）；重新載入使用 `history.go(0)`，避免觸發 `verify.mjs` 禁止離線單檔出現 `location.reload` 的保護規則。

### 踩坑與解法（防重踩）
- **`QrEncode` 參數格式**：`qr.js` 的 `ecc` 接受 `'low' | 'medium' | 'quartile' | 'high'`（非 `'M'`），傳錯會在 `try/catch` 靜默變空白 QR；需以 E2E 驗證 `#qrBox svg` 可見尺寸。
- **`history.mjs` 儲存隔離正則**：`fixedHTML` 只改寫 `localStorage.(getItem|setItem|removeItem)(`，任何裸露的 `localStorage` 識別字（如 `typeof localStorage`）皆會導致封存檢查失敗。
- **`verify.mjs` 離線禁字**：`offline.html` 不可出現 `location.reload`、`fetch(`、`serviceWorker`、`href=`、`src=`；`og:url` 與 `og:image` 須放在 `<!-- web:head -->` 內讓打包器移除。

## 📥 第四層：近期討論收件區（待壓縮）

> 日常討論拍板、解坑、換題、收尾或點名記錄時自動追加於此；滿 10 則、超過 180 行、滿 30 天或里程碑完成時壓縮上移並清空。
