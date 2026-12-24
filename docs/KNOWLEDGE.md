# Quarto 專案知識庫

> 最後更新：2026-12-25
> 跨棋種共通規範見 `C:\projects\webApp\webapp-kit\docs\KNOWLEDGE-TWO-PLAYER.md`。本檔僅記錄 Quarto 專屬設計與踩坑。

## 🏛️ 第一層：專案憲法原則
1. 單一輕量版（`quarto`, MIT），完整落實 `TWO-PLAYER-GAME-SPEC.md` 10 項清單（0 省略），並以選項支援「2×2 方塊也算勝」變體且全鏈路同步。
2. 4 屬性（深／淺、高／矮、圓／方、實心／空心）一律以獨立 2.5D 幾何外觀呈現，不單靠色差。

## ⭐ 第二層：核心重點與踩坑解法
- **雙階段 Negamax 符號規則**：`place` 階段落子後仍為同一方進入 `give` 階段（遞迴**不取負號**）；`give` 階段交子後換對手進入 `place` 階段（遞迴**取負號**＋PVS）。
- **零基準靜態評估**：`evaluateLeaf` 不可把 `safeCount * 常數` 當正分基線，否則空盤或平靜局面 vs Lv.6 會偏移至 90%+；須以毒子比例、三連威脅與殘局奇偶為零中心偏移，確保空盤客觀勝率 = 50%。
- **`QrEncode` 參數格式**：`qr.js` 的 `ECMode` 接受 `'low' | 'medium' | 'quartile' | 'high'`（**非** `'M'`），傳錯會在 `try/catch` 裡靜默變空白 QR；已透過實機 E2E 驗證 `#qrBox svg` 尺寸 `200×200`。
- **`offline.html` 隔離 `pvp.js`**：`tools/offline.mjs` 排除 `pvp.js`（因含 `WebSocket`），`app.js` 內建離線 stub，使 `offline.html` 100% 通過 `tools/history.mjs` 零網路檢查。

## 📥 第三層：近期討論收件區
（目前清空）
