# Quarto 四屬性棋 — 專案規範

- 遵循 `C:\projects\webApp\webapp-kit\AGENTS.md` 與 `TWO-PLAYER-GAME-SPEC.md`（🏛️ 棋類實作憲法 10 項全數實作，0 省略）。
- 授權：MIT License，單一輕量版（純 JS Bitboard + Zobrist TT + PVS + 殘局完全算透已達數學完美解級別，不另出 `*-master`）。
- 規則變體：預設標準 10 勝線；`☰ 模式` 與擺殘局內提供「2×2 方塊也算勝」（19 勝線）開關，全鏈路同步編入盤面碼（`Q1:S:...` / `Q1:B:...`）、文字棋譜、分享連結（`?r=1`）、P2P 封包與 AI／差分驗證。
- `offline.html` 透過 `tools/offline.mjs` 排除 `pvp.js` 以確保單檔 100% 離線零網路呼叫並通過 `tools/history.mjs` 檢查。

## 常用指令

```powershell
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/audit-quarto.mjs
node tools/audit-mutation.mjs
node tools/calibrate-levels.mjs
node tools/preview.mjs 4201 --lan 192.168.1.25
```
