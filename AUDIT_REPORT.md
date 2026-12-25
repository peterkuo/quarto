# Quarto 品質驗收報告（AUDIT_REPORT）

- 版本：`v002`（MIT License，單一輕量版；前版 `v001` 已封存於 `history/v001.html`）
- 日期：2026-12-25
- 規則範圍：標準 4×4（10 勝線）＋ 進階變體「2×2 方塊也算勝」（19 勝線），全鏈路同步

## 6 道強制品質驗收結果

| 閘門 | 項目 | 指令 | 結果 | 關鍵數據 |
| --- | --- | --- | --- | --- |
| Gate 1 | 獨立 Reference Model 差分測試 | `node tools/audit-quarto.mjs` | **PASS** | 3,000 局（2,000 標準＋1,000 2×2 變體），67,446 手零誤差 |
| Gate 2 | Property-Based 不變量與 D4 對稱性 | `node tools/audit-quarto.mjs` | **PASS** | 200 局 16 子守恆／Undo 對稱／盤面碼與棋譜匯入還原＋8 種 D4 對稱不變 |
| Gate 3 | AI 戰術回歸、殘局算透與 `opponentLevel` | `node tools/audit-quarto.mjs` | **PASS** | 10 題打譜全過、L3–L6 一步殺／避毒 0% 漏殺、7 步迫移算透、`opponentLevel` 單調 |
| Gate 4 | 隔離環境定向 Mutation Testing | `node tools/audit-mutation.mjs` | **PASS** | **12 / 12 KILLED（100%）** |
| Gate 5 | P2P 故障注入與安全對抗 | `node tools/audit-quarto.mjs` | **PASS** | 14 項異常情境（觀戰唯讀、亂序／重複 `seq`、偽造先後手、壞同步、輔助協商與認輸）全擋 |
| Gate 6 | `webapp-kit` 驗證＋無頭 Edge CDP 煙霧測試 | `node --test tools/verify.mjs`＋Edge CDP | **PASS** | `verify.mjs` 18/18 PASS（18 語系＋`offline.html`＋`history/v001.html`）；Desktop `1280×800`、Mobile `390×844` 與 `file:// offline.html` 皆 0 錯誤、0px 溢出、按鈕 ≥ 44×44px、QR `200×200`、R053 1.8s Toast、`schemaVersion: 1` 還原／損毀降級、同意制悔棋、`?`/`Esc`、`#errorHatch`、`prefers-reduced-motion` 全過 |

## L1–L6 單調分級校準（`node tools/calibrate-levels.mjs`）

| 指標 | 目標門檻 | 實測結果 | 狀態 |
| --- | --- | --- | --- |
| L2 vs L1 | 65%–92% | **75.0%** (W:36 D:0 L:12 / 48) | PASS |
| L3 vs L2 | 65%–92% | **66.7%** (W:23 D:18 L:7 / 48) | PASS |
| L4 vs L3 | 65%–92% | **74.0%** (W:31 D:9 L:8 / 48) | PASS |
| L5 vs L4 | 65%–92% | **76.0%** (W:29 D:15 L:4 / 48) | PASS |
| L6 vs L5 | 65%–92% | **65.6%** (W:16 D:31 L:1 / 48) | PASS |
| L3–L6 一步殺／避毒漏殺率 | 0% | **0 / 40**（全級 0%） | PASS |
| L4–L6 同局面 5 次確定性 | 100% | **100% 一致** | PASS |
| 延遲 P95（L1–L5 / L6） | ≤ 400ms / ≤ 1000ms | L1 `0.07ms` / L2 `0.51ms` / L3 `0.41ms` / L4 `8.66ms` / L5 `84.30ms` / L6 `307.86ms` | PASS |
