# Quarto

Play online: **https://peterkuo.github.io/quarto/**

More offline-first web tools: **https://peterkuo.github.io/webApps/**

An offline-ready 4×4 four-attribute strategy board game (MIT License) with a pure-JS Bitboard + Zobrist TT + PVS + exact-endgame solver AI, optional 2×2 Box win variant, curated study puzzles, interactive endgame setup, and zero-server WebRTC P2P play with spectators.

## Highlights
- **Unmistakable 2.5D 4-Attribute Pieces**: Dark/Light, Tall/Short, Round/Square, and Solid/Hollow each have distinct geometric cues on a warm Muji palette, with 0px overflow on desktop and mobile (`390×844`).
- **Calibrated 6-Level AI + Exact Endgame Solver**: L1–L6 calibrated monotonically (65%–92% adjacent win rates, 0% tactical miss on L3–L6, 100% deterministic L4–L6), plus `opponentLevel`-aware live evaluation (`◎ Evaluate`) and solved-endgame proof display.
- **Full Board-Game Experience**: 10 curated classic games & puzzles (with Guess Mode and `↩ Back to study`), interactive Endgame Setup, Save/Load notation (`Q1:...` position codes, move lists, share URLs), optional **2×2 Box Win Variant**, independent Share dialog (PNG + QR Code), Same-Device 2P, and Online P2P rooms (4-digit code, QR join, up to 8 read-only spectators, mutual-consent computer assist).
- **18 Languages & Single-File Offline HTML**: Download `offline.html` (`Ctrl+S` / `⌘S`) for a fixed, zero-network portable copy, or add to Home Screen on iPhone/iPad/Android.
- **Privacy**: Game state and preferences stay in local storage. Only public online page views on `https://peterkuo.github.io/quarto/` are counted via GoatCounter without URL parameters or game data.

## Development & Verification
```powershell
node tools/offline.mjs
node --test tools/verify.mjs
node tools/audit-quarto.mjs
node tools/audit-mutation.mjs
node tools/calibrate-levels.mjs
node tools/preview.mjs 4201 --lan 192.168.1.25
```
