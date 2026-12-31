'use strict';

// Quarto — Main UI Controller
(() => {
  const Engine = QuartoEngine;
  const AI = QuartoAI;
  const Classics = QuartoClassics;
  const isOfflineMode = typeof QuartoP2P === 'undefined';
  const P2P = !isOfflineMode ? QuartoP2P : {
    sanitizeRoomCode: r => String(r || '').replace(/\D+/g, '').slice(0, 6),
    generateRoomCode: () => '0000',
    validatePacket: () => ({ ok: false, reason: 'offline' }),
    createRoom: (_g, _c, cb) => { setTimeout(() => cb?.onStatus?.('error', 'offline'), 0); return { send: () => false, sendToSpectators: () => {}, isOpen: () => false, close: () => {} }; },
    joinRoom: (_g, _c, cb) => { setTimeout(() => cb?.onStatus?.('error', 'offline'), 0); return { send: () => false, sendToSpectators: () => {}, isOpen: () => false, close: () => {} }; }
  };

  const STORAGE_KEY = 'quarto.state.v1';
  const LANG_KEY = 'quarto.lang.v1';
  const THEME_KEY = 'quarto.theme.v1';
  const MISTAKES_KEY = 'quarto.mistakes.v1';
  const SCHEMA_VERSION = 1;
  const CANONICAL_URL = 'https://peterkuo.github.io/quarto/';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const THEME_PRESETS = {
    warm: {
      bg: '#f4f1e8', surface: '#fbf9f3', surfaceAlt: '#efe9dc', btn: '#e7e2d5', btnActive: '#dcd5c4',
      ink: '#2c2a26', muted: '#5b5449', line: '#d6cfc0', accent: '#38574a', accentInk: '#ffffff',
      accentSoft: '#eef3f0', accentSoftInk: '#1f4434', accentBorder: '#9cb9ab',
      danger: '#a8322d', dangerSoft: '#f3dfde', dangerBorder: '#d7b2ae',
      inputBg: '#ffffff', bannerBg: '#edf4ef', bannerBorder: '#b5cfc0', bannerInk: '#1d3528',
      boardFilter: 'none', labelKey: 'themeWarm'
    },
    parchment: {
      bg: '#dfd9cb', surface: '#e8e2d5', surfaceAlt: '#d6cebd', btn: '#ded6c5', btnActive: '#d0c7b4',
      ink: '#26221c', muted: '#524b40', line: '#c2b9a5', accent: '#315243', accentInk: '#ffffff',
      accentSoft: '#d5e2d8', accentSoftInk: '#1a3327', accentBorder: '#8da997',
      danger: '#a02622', dangerSoft: '#f2dedd', dangerBorder: '#d6a4a2',
      inputBg: '#f3efe6', bannerBg: '#efe4cf', bannerBorder: '#c9ad76', bannerInk: '#36270e',
      boardFilter: 'brightness(0.97)', labelKey: 'themeParchment'
    },
    sage: {
      bg: '#d3dfd4', surface: '#dfe9e0', surfaceAlt: '#c5d5c7', btn: '#cddbcd', btnActive: '#becebe',
      ink: '#1c261f', muted: '#435247', line: '#b0c4b3', accent: '#25523d', accentInk: '#ffffff',
      accentSoft: '#c6dac9', accentSoftInk: '#143324', accentBorder: '#7fa48a',
      danger: '#9e2623', dangerSoft: '#eddcd9', dangerBorder: '#cfa09c',
      inputBg: '#edf4ee', bannerBg: '#e7e2cd', bannerBorder: '#bca971', bannerInk: '#33290e',
      boardFilter: 'brightness(0.96)', labelKey: 'themeSage'
    },
    slate: {
      bg: '#d4dce3', surface: '#e0e7ed', surfaceAlt: '#c6d1db', btn: '#cfd9e2', btnActive: '#c0ccd7',
      ink: '#1b232a', muted: '#45515c', line: '#b2bfcc', accent: '#284c66', accentInk: '#ffffff',
      accentSoft: '#c8d9e6', accentSoftInk: '#152e40', accentBorder: '#83a2b8',
      danger: '#9e2727', dangerSoft: '#eedddd', dangerBorder: '#cfa0a0',
      inputBg: '#eff3f7', bannerBg: '#eae4d4', bannerBorder: '#bfa977', bannerInk: '#342912',
      boardFilter: 'brightness(0.96)', labelKey: 'themeSlate'
    },
    walnut: {
      bg: '#231f1b', surface: '#2e2923', surfaceAlt: '#3b342c', btn: '#38312a', btnActive: '#473e35',
      ink: '#f3ece0', muted: '#c7bba8', line: '#4f463b', accent: '#7fb399', accentInk: '#102018',
      accentSoft: '#293e34', accentSoftInk: '#d8f0e3', accentBorder: '#4e7562',
      danger: '#ff9b95', dangerSoft: '#4a2625', dangerBorder: '#8f4c49',
      inputBg: '#1e1a16', bannerBg: '#41341f', bannerBorder: '#8b6d39', bannerInk: '#f7e5c2',
      boardFilter: 'brightness(0.93)', labelKey: 'themeWalnut'
    },
    charcoal: {
      bg: '#161918', surface: '#202523', surfaceAlt: '#2c3330', btn: '#29302d', btnActive: '#37403c',
      ink: '#eef1ed', muted: '#b6bfb9', line: '#3d4642', accent: '#80baa0', accentInk: '#0f1f18',
      accentSoft: '#1f362d', accentSoftInk: '#daf2e6', accentBorder: '#4a7562',
      danger: '#ff9c97', dangerSoft: '#452424', dangerBorder: '#8a4a49',
      inputBg: '#141716', bannerBg: '#3a301d', bannerBorder: '#826939', bannerInk: '#f6e4c1',
      boardFilter: 'brightness(0.92)', labelKey: 'themeCharcoal'
    }
  };

  const $ = id => document.getElementById(id);

  function safeGetStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSetStorage(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function safeRemoveStorage(key) {
    try { localStorage.removeItem(key); } catch {}
  }

  // DOM references
  const dom = {
    version: $('version'),
    modeBadge: $('modeBadge'),
    ruleBadge: $('ruleBadge'),
    levelSelect: $('levelSelect'),
    localAssistTopSelect: $('localAssistTopSelect'),
    pvpRoomBadge: $('pvpRoomBadge'),
    language: $('language'),
    quickShareBtn: $('quickShareBtn'),
    help: $('help'),
    turnSwatch: $('turnSwatch'),
    statusText: $('statusText'),
    statusMeta: $('statusMeta'),
    resumeAiBtn: $('resumeAiBtn'),
    backToStudyBtn: $('backToStudyBtn'),
    winShareBtn: $('winShareBtn'),
    pvpConsentBanner: $('pvpConsentBanner'),
    pvpConsentText: $('pvpConsentText'),
    pvpConsentAcceptBtn: $('pvpConsentAcceptBtn'),
    pvpConsentDeclineBtn: $('pvpConsentDeclineBtn'),
    boardSvg: $('boardSvg'),
    coordLayer: $('coordLayer'),
    cellLayer: $('cellLayer'),
    winLayer: $('winLayer'),
    pieceLayer: $('pieceLayer'),
    evalBoardLayer: $('evalBoardLayer'),
    evalBar: $('evalBar'),
    evalBarFill: $('evalBarFill'),
    hitLayer: $('hitLayer'),
    pendingCard: $('pendingCard'),
    pendingTitle: $('pendingTitle'),
    pendingAttrs: $('pendingAttrs'),
    pendingPreview: $('pendingPreview'),
    evalSummary: $('evalSummary'),
    reviewBtn: $('reviewBtn'),
    reviewPanel: $('reviewPanel'),
    reviewCloseBtn: $('reviewCloseBtn'),
    reviewProgressWrap: $('reviewProgressWrap'),
    reviewProgressBar: $('reviewProgressBar'),
    reviewStatus: $('reviewStatus'),
    reviewChart: $('reviewChart'),
    reviewList: $('reviewList'),
    poolCard: $('poolCard'),
    poolTitle: $('poolTitle'),
    poolCount: $('poolCount'),
    poolGrid: $('poolGrid'),
    moveLog: $('moveLog'),
    playBar: $('playBar'),
    moveSlot: $('moveSlot'),
    undoBtn: $('undoBtn'),
    redoBtn: $('redoBtn'),
    swapBtn: $('swapBtn'),
    evalSlot: $('evalSlot'),
    evalBtn: $('evalBtn'),
    evalStrengthSelect: $('evalStrengthSelect'),
    newGameBtn: $('newGameBtn'),
    menuBtn: $('menuBtn'),
    setupBar: $('setupBar'),
    setupToolBoard: $('setupToolBoard'),
    setupToolPending: $('setupToolPending'),
    setupToolRemove: $('setupToolRemove'),
    setupTurnBtn: $('setupTurnBtn'),
    setupRuleBtn: $('setupRuleBtn'),
    setupShareBtn: $('setupShareBtn'),
    setupClearBtn: $('setupClearBtn'),
    setupCancelBtn: $('setupCancelBtn'),
    setupStartBtn: $('setupStartBtn'),
    studyBar: $('studyBar'),
    studyTitle: $('studyTitle'),
    studyNote: $('studyNote'),
    studyMoves: $('studyMoves'),
    studyFirstBtn: $('studyFirstBtn'),
    studyPrevBtn: $('studyPrevBtn'),
    studyPlayBtn: $('studyPlayBtn'),
    studyPlayLabel: $('studyPlayLabel'),
    studyNextBtn: $('studyNextBtn'),
    studyEvalBtn: $('studyEvalBtn'),
    studyGuessBtn: $('studyGuessBtn'),
    studyHintBtn: $('studyHintBtn'),
    studyRevealBtn: $('studyRevealBtn'),
    studyChallengeBtn: $('studyChallengeBtn'),
    studyTakeoverBtn: $('studyTakeoverBtn'),
    studyShareBtn: $('studyShareBtn'),
    studyListBtn: $('studyListBtn'),
    studyExitBtn: $('studyExitBtn'),
    studyStatus: $('studyStatus'),
    studyMistakeBar: $('studyMistakeBar'),
    studyMistakeCount: $('studyMistakeCount'),
    clearMistakesBtn: $('clearMistakesBtn'),
    customThemeColor: $('customThemeColor'),
    themeCurrentLabel: $('themeCurrentLabel'),
    shareChallengeBtn: $('shareChallengeBtn'),
    modeDialog: $('modeDialog'),
    rule2x2ToggleBtn: $('rule2x2ToggleBtn'),
    soloAiBtn: $('soloAiBtn'),
    pvpModeBtn: $('pvpModeBtn'),
    studyLibraryBtn: $('studyLibraryBtn'),
    endgameBtn: $('endgameBtn'),
    openShareFromMenuBtn: $('openShareFromMenuBtn'),
    shareAdvancedIo: $('shareAdvancedIo'),
    ioCopyPosBtn: $('ioCopyPosBtn'),
    ioDownloadTxtBtn: $('ioDownloadTxtBtn'),
    ioImportInput: $('ioImportInput'),
    ioImportBtn: $('ioImportBtn'),
    studyDialog: $('studyDialog'),
    studySearch: $('studySearch'),
    studyCats: $('studyCats'),
    studyList: $('studyList'),
    shareDialog: $('shareDialog'),
    shareRoomBox: $('shareRoomBox'),
    shareRoomLinkBtn: $('shareRoomLinkBtn'),
    shareRoomQrBtn: $('shareRoomQrBtn'),
    shareNativeUrlBtn: $('shareNativeUrlBtn'),
    shareBoardBtn: $('shareBoardBtn'),
    shareQrBtn: $('shareQrBtn'),
    copyShareUrlBtn: $('copyShareUrlBtn'),
    copyNotationBtn: $('copyNotationBtn'),
    qrDialog: $('qrDialog'),
    qrBox: $('qrBox'),
    qrCaptionText: $('qrCaptionText'),
    pvpDialog: $('pvpDialog'),
    pvpSetup: $('pvpSetup'),
    pvpActive: $('pvpActive'),
    pvpTabCreate: $('pvpTabCreate'),
    pvpTabJoin: $('pvpTabJoin'),
    pvpTabLocal: $('pvpTabLocal'),
    pvpPaneCreate: $('pvpPaneCreate'),
    pvpPaneJoin: $('pvpPaneJoin'),
    pvpPaneLocal: $('pvpPaneLocal'),
    createAssistSelect: $('createAssistSelect'),
    createRoomBtn: $('createRoomBtn'),
    roomCodeInput: $('roomCodeInput'),
    joinRoomBtn: $('joinRoomBtn'),
    localAssistSelect: $('localAssistSelect'),
    startLocalBtn: $('startLocalBtn'),
    pvpCodeDisplay: $('pvpCodeDisplay'),
    pvpStatusText: $('pvpStatusText'),
    pvpSpectatorText: $('pvpSpectatorText'),
    pvpActiveAssistRow: $('pvpActiveAssistRow'),
    pvpActiveAssistSelect: $('pvpActiveAssistSelect'),
    pvpProposeAssistBtn: $('pvpProposeAssistBtn'),
    pvpQrWrap: $('pvpQrWrap'),
    copyLinkBtn: $('copyLinkBtn'),
    resignBtn: $('resignBtn'),
    leaveRoomBtn: $('leaveRoomBtn'),
    helpDialog: $('helpDialog'),
    errorHatch: $('errorHatch'),
    errorHatchText: $('errorHatchText'),
    errorResetBtn: $('errorResetBtn'),
    errorReloadBtn: $('errorReloadBtn'),
    appToast: $('appToast')
  };

  // Expose minimal state hook for site.js canApplyUpdate()
  window.__quartoBusy = () => app.history.length > 1 && !app.state.finished;

  const app = {
    lang: 'en',
    themePref: 'warm',
    mode: 'ai', // 'ai' | 'local' | 'pvp' | 'study' | 'setup'
    aiLevel: 2,
    humanPlayer: Engine.P1,
    rule2x2: false,
    assistMode: 'off', // 'off' | 'both' | 'p1' | 'p2'
    evalOn: false,
    evalBeforeGuess: false,
    evalStrength: 'deep',
    evalResult: null,
    aiTimer: null,
    aiThinking: false,
    reviewRunning: false,
    reviewToken: 0,

    // Timeline: history[0..historyIndex..history.length-1]
    state: Engine.createInitialState(),
    history: [],
    historyIndex: 0,

    // Study mode
    studyItem: null,
    studyStates: [],
    studyIndex: 0,
    studyTimer: null,
    studyGuess: false,
    challengeHidden: false,
    guessHintLevel: 0,
    guessAttempted: new Set(),
    guessCorrect: 0,
    guessTotal: 0,
    studyCat: 'all',
    studyReturnSnap: null,

    // Setup mode
    setupTool: 'board', // 'board' | 'pending' | 'remove'
    setupSelectedPiece: 0,
    setupBoard: new Int8Array(16).fill(-1),
    setupPending: -1,
    setupTurn: Engine.P1,
    setupRule2x2: false,
    setupBeforeSnap: null,

    // Online P2P
    pvp: {
      session: null,
      role: null, // 'host' | 'guest'
      roomCode: '',
      myPlayer: Engine.P1,
      hostPlayer: Engine.P1,
      spectator: false,
      spectatorCount: 0,
      connected: false,
      disconnectedBy: null, // null | 'self' | 'peer' | 'resign'
      resignedWinner: 0,
      pendingAssistReq: null,
      pendingUndoReq: null
    },
    localPendingUndo: false
  };

  function currentLang() {
    return messages[app.lang] ? app.lang : 'en';
  }

  function t(key, vars) {
    const dict = messages[currentLang()] || messages.en;
    let str = dict[key] ?? messages.en[key] ?? '';
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  // R163 Theme engine
  function parseHex(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  }
  function mixHex(a, b, ratio) {
    const ra = parseHex(a), rb = parseHex(b);
    if (!ra || !rb) return a;
    return rgbToHex(ra[0] + (rb[0] - ra[0]) * ratio, ra[1] + (rb[1] - ra[1]) * ratio, ra[2] + (rb[2] - ra[2]) * ratio);
  }
  function relLum(hex) {
    const rgb = parseHex(hex) || [244, 241, 232];
    const lin = rgb.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  function contrastRatio(a, b) {
    const l1 = relLum(a), l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function deriveCustomTheme(hex) {
    const clean = parseHex(hex) ? ('#' + hex.replace('#', '').toLowerCase()) : '#f4f1e8';
    const isDark = relLum(clean) < 0.36;
    const ink = isDark
      ? (contrastRatio('#f2f0ea', clean) >= 7 ? '#f2f0ea' : '#ffffff')
      : (contrastRatio('#1e1d1a', clean) >= 7 ? '#1e1d1a' : '#000000');
    return {
      bg: clean,
      surface: isDark ? mixHex(clean, '#ffffff', 0.07) : mixHex(clean, '#ffffff', 0.42),
      surfaceAlt: isDark ? mixHex(clean, '#ffffff', 0.14) : mixHex(clean, '#000000', 0.07),
      btn: isDark ? mixHex(clean, '#ffffff', 0.11) : mixHex(clean, '#ffffff', 0.56),
      btnActive: isDark ? mixHex(clean, '#ffffff', 0.18) : mixHex(clean, '#000000', 0.09),
      ink,
      muted: isDark ? mixHex(ink, clean, 0.28) : mixHex(ink, clean, 0.26),
      line: isDark ? mixHex(clean, '#ffffff', 0.22) : mixHex(clean, '#000000', 0.16),
      accent: isDark ? '#80baa0' : '#2f5242',
      accentInk: isDark ? '#0e1d16' : '#ffffff',
      accentSoft: isDark ? mixHex(clean, '#80baa0', 0.22) : mixHex(clean, '#2f5242', 0.14),
      accentSoftInk: isDark ? '#dff3e9' : '#183025',
      accentBorder: isDark ? '#54826d' : '#7b9f8d',
      danger: isDark ? '#ff9c97' : '#a62622',
      dangerSoft: isDark ? mixHex(clean, '#b52b27', 0.3) : mixHex('#ffffff', '#b52b27', 0.12),
      dangerBorder: isDark ? '#8f4c49' : '#d6a4a2',
      inputBg: isDark ? mixHex(clean, '#000000', 0.22) : mixHex(clean, '#ffffff', 0.78),
      bannerBg: isDark ? mixHex(clean, '#a97b2f', 0.28) : '#edf4ef',
      bannerBorder: isDark ? '#8b6d39' : '#b5cfc0',
      bannerInk: isDark ? '#f7e6c4' : '#1d3528',
      boardFilter: isDark ? 'brightness(0.93)' : 'none'
    };
  }
  function applyTheme(pref) {
    const p = pref || 'warm';
    app.themePref = (THEME_PRESETS[p] || /^custom:#[0-9a-f]{6}$/i.test(p)) ? p : 'warm';
    const isCustom = app.themePref.startsWith('custom:');
    const tk = isCustom ? deriveCustomTheme(app.themePref.slice(7)) : THEME_PRESETS[app.themePref];
    const rs = document.documentElement.style;
    rs.setProperty('--bg', tk.bg); rs.setProperty('--surface', tk.surface); rs.setProperty('--surface-alt', tk.surfaceAlt);
    rs.setProperty('--btn', tk.btn); rs.setProperty('--btn-active', tk.btnActive);
    rs.setProperty('--ink', tk.ink); rs.setProperty('--muted', tk.muted); rs.setProperty('--line', tk.line);
    rs.setProperty('--accent', tk.accent); rs.setProperty('--accent-ink', tk.accentInk);
    rs.setProperty('--accent-soft', tk.accentSoft); rs.setProperty('--accent-soft-ink', tk.accentSoftInk); rs.setProperty('--accent-border', tk.accentBorder);
    rs.setProperty('--danger', tk.danger); rs.setProperty('--danger-soft', tk.dangerSoft); rs.setProperty('--danger-border', tk.dangerBorder);
    rs.setProperty('--input-bg', tk.inputBg); rs.setProperty('--banner-bg', tk.bannerBg);
    rs.setProperty('--banner-border', tk.bannerBorder); rs.setProperty('--banner-ink', tk.bannerInk);
    rs.setProperty('--board-filter', tk.boardFilter);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', tk.bg);
    for (const sw of document.querySelectorAll('.theme-swatch')) {
      sw.setAttribute('aria-checked', (!isCustom && sw.dataset.theme === app.themePref) ? 'true' : 'false');
    }
    if (dom.customThemeColor) dom.customThemeColor.value = isCustom ? app.themePref.slice(7) : tk.bg;
    if (dom.themeCurrentLabel) dom.themeCurrentLabel.textContent = isCustom ? app.themePref.slice(7) : (t(tk.labelKey) + ' ' + tk.bg);
  }

  // R099 3-second two-tap confirm helper
  const confirmMap = new WeakMap();
  function resetConfirm(btn) {
    const rec = confirmMap.get(btn);
    if (!rec) return;
    if (rec.timer) clearTimeout(rec.timer);
    btn.classList.remove('confirm-armed');
    if (rec.labelEl) rec.labelEl.textContent = rec.orig;
    else btn.textContent = rec.orig;
    confirmMap.delete(btn);
  }
  function armConfirm(btn, promptKey, action) {
    if (confirmMap.has(btn)) { resetConfirm(btn); action(); return; }
    const labelEl = btn.querySelector('.btn-label');
    const orig = labelEl ? labelEl.textContent : btn.textContent;
    const msg = t(promptKey);
    if (labelEl) labelEl.textContent = msg;
    else btn.textContent = msg;
    btn.classList.add('confirm-armed');
    const timer = setTimeout(() => resetConfirm(btn), 3000);
    confirmMap.set(btn, { timer, orig, labelEl });
    showToast(msg, btn);
  }

  // Mistakes notebook
  function loadMistakes() {
    try {
      const raw = safeGetStorage(MISTAKES_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(x => x && typeof x.pos === 'string' && typeof x.best === 'number') : [];
    } catch { return []; }
  }
  function saveMistake(st, bestAction, source) {
    const pos = Engine.encodePosition(st);
    const list = loadMistakes().filter(x => x.pos !== pos);
    list.unshift({ pos, best: bestAction, rule2x2: st.rule2x2, source: source || 'guess', at: Date.now() });
    if (list.length > 50) list.length = 50;
    safeSetStorage(MISTAKES_KEY, JSON.stringify(list));
  }

  // Challenge link encoder (obfuscates solution action)
  function encodeChallenge(st, act) {
    const bytes = new TextEncoder().encode(JSON.stringify({ p: Engine.encodePosition(st), a: act, r: st.rule2x2 ? 1 : 0 }));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ^ 0x5a);
    return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  }
  function decodeChallenge(tok) {
    try {
      let b64 = String(tok).replaceAll('-', '+').replaceAll('_', '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ 0x5a;
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      if (!obj || typeof obj.p !== 'string' || typeof obj.a !== 'number') return null;
      const st = Engine.decodePosition(obj.p);
      if (!st || !Engine.isLegalAction(st, obj.a)) return null;
      return { state: st, action: obj.a };
    } catch { return null; }
  }
  function buildChallengeUrl(st, act) {
    const base = location.protocol === 'file:' ? CANONICAL_URL : (location.origin + location.pathname);
    return base + '#challenge=' + encodeURIComponent(encodeChallenge(st, act));
  }

  function isViewingHistory() {
    return app.mode !== 'study' && app.mode !== 'setup' && app.historyIndex < app.history.length - 1;
  }

  function activeState() {
    if (app.mode === 'study') return app.studyStates[app.studyIndex] || app.state;
    return app.history[app.historyIndex] || app.state;
  }

  function currentExportState() {
    if (app.mode === 'setup') return buildSetupState() || activeState();
    return activeState();
  }

  function pieceAttrLabel(piece) {
    if (piece < 0 || piece >= 16) return '';
    const a = Engine.pieceAttrs(piece);
    return [
      a.dark ? t('attrDark') : t('attrLight'),
      a.tall ? t('attrTall') : t('attrShort'),
      a.square ? t('attrSquare') : t('attrRound'),
      a.solid ? t('attrSolid') : t('attrHollow')
    ].join(' · ');
  }

  // Toast near trigger element (top-layer popover, zero layout shift, 1.8s fade)
  let toastTimer = null;
  let toastHideTimer = null;
  function showToast(msg, anchor) {
    const el = dom.appToast;
    if (!el) return;
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (toastHideTimer) { clearTimeout(toastHideTimer); toastHideTimer = null; }
    el.classList.remove('is-visible');
    el.textContent = msg;
    if (typeof el.showPopover === 'function') {
      try { if (el.matches(':popover-open')) el.hidePopover(); } catch {}
      try { el.showPopover(); } catch {}
    } else {
      el.hidden = false;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let x = vw / 2 - el.offsetWidth / 2;
    let y = vh - el.offsetHeight - 24;
    if (anchor && anchor.getBoundingClientRect) {
      const r = anchor.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        x = Math.max(10, Math.min(vw - el.offsetWidth - 10, r.left + r.width / 2 - el.offsetWidth / 2));
        y = r.top > el.offsetHeight + 16 ? r.top - el.offsetHeight - 8 : Math.min(vh - el.offsetHeight - 10, r.bottom + 8);
      }
    }
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
    el.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      el.classList.remove('is-visible');
      toastHideTimer = setTimeout(() => {
        if (typeof el.hidePopover === 'function') {
          try { if (el.matches(':popover-open')) el.hidePopover(); } catch {}
        } else {
          el.hidden = true;
        }
      }, 220);
    }, 1800);
  }

  // Global error recovery escape hatch
  function showErrorHatch() {
    if (!dom.errorHatch) return;
    if (dom.errorHatchText && typeof messages !== 'undefined') {
      dom.errorHatchText.textContent = t('errorNotice');
    }
    if (dom.errorResetBtn && typeof messages !== 'undefined') {
      dom.errorResetBtn.textContent = t('errorReset');
    }
    if (dom.errorReloadBtn && typeof messages !== 'undefined') {
      dom.errorReloadBtn.textContent = t('errorReload');
    }
    dom.errorHatch.hidden = false;
  }
  window.addEventListener('error', showErrorHatch);
  window.addEventListener('unhandledrejection', showErrorHatch);

  // Crisp 2.5D SVG piece builder (unmistakable Light/Dark, Tall/Short, Round/Square, Solid/Hollow)
  function createPieceSvgNode(piece, cx, cy, scale = 1) {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `translate(${cx},${cy}) scale(${scale})`);
    const a = Engine.pieceAttrs(piece);

    const fillTop = a.dark ? '#5a4132' : '#f7ebd2';
    const fillSide = a.dark ? '#2f2017' : '#c9b084';
    const strokeCol = a.dark ? '#1c120c' : '#7b6340';
    const holeFill = a.dark ? '#1b110b' : '#7d6544';
    const holeRim = a.dark ? '#856651' : '#fff8e8';
    const hiStroke = a.dark ? 'rgba(255,235,215,0.22)' : 'rgba(255,255,255,0.65)';

    // Height geometry: Tall rises visibly high; Short sits compact & low
    const h = a.tall ? 26 : 10;
    const baseY = 24;
    const topY = baseY - h;

    // Ground shadow
    const shadow = document.createElementNS(SVG_NS, 'ellipse');
    shadow.setAttribute('cx', '2');
    shadow.setAttribute('cy', String(baseY + 5));
    shadow.setAttribute('rx', a.square ? '25' : '23');
    shadow.setAttribute('ry', '10');
    shadow.setAttribute('fill', 'rgba(30,24,16,0.22)');
    g.appendChild(shadow);

    if (a.square) {
      // Chamfered 2.5D square prism
      const w = 42;
      const hw = w / 2;
      const ry = 13;
      // Front/side wall
      const wall = document.createElementNS(SVG_NS, 'path');
      wall.setAttribute('d', `M ${-hw} ${topY} L ${-hw} ${baseY} Q ${-hw} ${baseY + ry} 0 ${baseY + ry} Q ${hw} ${baseY + ry} ${hw} ${baseY} L ${hw} ${topY} Z`);
      wall.setAttribute('fill', fillSide);
      wall.setAttribute('stroke', strokeCol);
      wall.setAttribute('stroke-width', '2.2');
      g.appendChild(wall);

      // Subtle vertical bevel lines for tall square prism
      if (a.tall) {
        const bevel = document.createElementNS(SVG_NS, 'line');
        bevel.setAttribute('x1', String(-hw + 8));
        bevel.setAttribute('y1', String(topY + 10));
        bevel.setAttribute('x2', String(-hw + 8));
        bevel.setAttribute('y2', String(baseY + 6));
        bevel.setAttribute('stroke', hiStroke);
        bevel.setAttribute('stroke-width', '2');
        g.appendChild(bevel);
      }

      // Top face (crisp rounded square)
      const top = document.createElementNS(SVG_NS, 'rect');
      top.setAttribute('x', String(-hw));
      top.setAttribute('y', String(topY - 14));
      top.setAttribute('width', String(w));
      top.setAttribute('height', '28');
      top.setAttribute('rx', '6');
      top.setAttribute('ry', '6');
      top.setAttribute('fill', fillTop);
      top.setAttribute('stroke', strokeCol);
      top.setAttribute('stroke-width', '2.2');
      g.appendChild(top);

      if (!a.solid) {
        // Hollow bore hole
        const hole = document.createElementNS(SVG_NS, 'ellipse');
        hole.setAttribute('cx', '0');
        hole.setAttribute('cy', String(topY));
        hole.setAttribute('rx', '10.5');
        hole.setAttribute('ry', '7.2');
        hole.setAttribute('fill', holeFill);
        hole.setAttribute('stroke', holeRim);
        hole.setAttribute('stroke-width', '1.8');
        g.appendChild(hole);
      } else {
        // Solid highlight mark
        const cap = document.createElementNS(SVG_NS, 'rect');
        cap.setAttribute('x', String(-hw + 6));
        cap.setAttribute('y', String(topY - 9));
        cap.setAttribute('width', String(w - 12));
        cap.setAttribute('height', '18');
        cap.setAttribute('rx', '3');
        cap.setAttribute('fill', 'none');
        cap.setAttribute('stroke', hiStroke);
        cap.setAttribute('stroke-width', '1.6');
        g.appendChild(cap);
      }
    } else {
      // Smooth 2.5D cylinder
      const rx = 20;
      const ry = 12.5;
      const body = document.createElementNS(SVG_NS, 'path');
      body.setAttribute('d', `M ${-rx} ${topY} L ${-rx} ${baseY} A ${rx} ${ry} 0 0 0 ${rx} ${baseY} L ${rx} ${topY} Z`);
      body.setAttribute('fill', fillSide);
      body.setAttribute('stroke', strokeCol);
      body.setAttribute('stroke-width', '2.2');
      g.appendChild(body);

      if (a.tall) {
        const shine = document.createElementNS(SVG_NS, 'line');
        shine.setAttribute('x1', String(-rx + 6));
        shine.setAttribute('y1', String(topY + 9));
        shine.setAttribute('x2', String(-rx + 6));
        shine.setAttribute('y2', String(baseY + 5));
        shine.setAttribute('stroke', hiStroke);
        shine.setAttribute('stroke-width', '2.2');
        shine.setAttribute('stroke-linecap', 'round');
        g.appendChild(shine);
      }

      const top = document.createElementNS(SVG_NS, 'ellipse');
      top.setAttribute('cx', '0');
      top.setAttribute('cy', String(topY));
      top.setAttribute('rx', String(rx));
      top.setAttribute('ry', String(ry));
      top.setAttribute('fill', fillTop);
      top.setAttribute('stroke', strokeCol);
      top.setAttribute('stroke-width', '2.2');
      g.appendChild(top);

      if (!a.solid) {
        const hole = document.createElementNS(SVG_NS, 'ellipse');
        hole.setAttribute('cx', '0');
        hole.setAttribute('cy', String(topY));
        hole.setAttribute('rx', '10');
        hole.setAttribute('ry', '6.4');
        hole.setAttribute('fill', holeFill);
        hole.setAttribute('stroke', holeRim);
        hole.setAttribute('stroke-width', '1.8');
        g.appendChild(hole);
      } else {
        const cap = document.createElementNS(SVG_NS, 'ellipse');
        cap.setAttribute('cx', '-3');
        cap.setAttribute('cy', String(topY - 2));
        cap.setAttribute('rx', '11');
        cap.setAttribute('ry', '5.5');
        cap.setAttribute('fill', 'none');
        cap.setAttribute('stroke', hiStroke);
        cap.setAttribute('stroke-width', '1.6');
        g.appendChild(cap);
      }
    }

    return g;
  }

  function makeStandalonePieceSvg(piece) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '-30 -32 60 72');
    svg.appendChild(createPieceSvgNode(piece, 0, 0, 0.96));
    return svg;
  }

  // Board geometry: 4x4 grid centered inside 460x460 viewBox
  const BOARD_PAD = 44;
  const CELL_STEP = 93;
  function cellCenter(sq) {
    const r = sq >> 2;
    const c = sq & 3;
    return {
      x: BOARD_PAD + c * CELL_STEP + CELL_STEP / 2,
      y: BOARD_PAD + r * CELL_STEP + CELL_STEP / 2
    };
  }

  function initStaticBoard() {
    dom.coordLayer.innerHTML = '';
    dom.cellLayer.innerHTML = '';
    dom.hitLayer.innerHTML = '';

    // Coordinates a-d and 4-1
    for (let c = 0; c < 4; c++) {
      const txt = document.createElementNS(SVG_NS, 'text');
      txt.setAttribute('x', String(BOARD_PAD + c * CELL_STEP + CELL_STEP / 2));
      txt.setAttribute('y', '440');
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', '14');
      txt.setAttribute('font-weight', '700');
      txt.setAttribute('fill', '#6d6250');
      txt.textContent = Engine.COLS[c];
      dom.coordLayer.appendChild(txt);
    }
    for (let r = 0; r < 4; r++) {
      const txt = document.createElementNS(SVG_NS, 'text');
      txt.setAttribute('x', '26');
      txt.setAttribute('y', String(BOARD_PAD + r * CELL_STEP + CELL_STEP / 2 + 5));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', '14');
      txt.setAttribute('font-weight', '700');
      txt.setAttribute('fill', '#6d6250');
      txt.textContent = Engine.ROWS[r];
      dom.coordLayer.appendChild(txt);
    }

    // 16 recessed circular wells + clickable hit areas
    for (let sq = 0; sq < 16; sq++) {
      const { x, y } = cellCenter(sq);
      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('cx', String(x));
      circle.setAttribute('cy', String(y));
      circle.setAttribute('r', '38');
      circle.setAttribute('fill', 'url(#cellWell)');
      circle.setAttribute('stroke', '#b5a68c');
      circle.setAttribute('stroke-width', '2');
      dom.cellLayer.appendChild(circle);

      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('class', 'cell-group');
      const ring = document.createElementNS(SVG_NS, 'circle');
      ring.setAttribute('cx', String(x));
      ring.setAttribute('cy', String(y));
      ring.setAttribute('r', '40');
      ring.setAttribute('class', 'cell-hover-ring');
      g.appendChild(ring);

      const hit = document.createElementNS(SVG_NS, 'rect');
      hit.setAttribute('x', String(x - CELL_STEP / 2 + 2));
      hit.setAttribute('y', String(y - CELL_STEP / 2 + 2));
      hit.setAttribute('width', String(CELL_STEP - 4));
      hit.setAttribute('height', String(CELL_STEP - 4));
      hit.setAttribute('rx', '12');
      hit.setAttribute('class', 'cell-hit');
      hit.setAttribute('tabindex', '0');
      hit.setAttribute('role', 'button');
      hit.setAttribute('aria-label', `${Engine.COLS[sq & 3]}${Engine.ROWS[sq >> 2]}`);
      hit.dataset.sq = String(sq);
      hit.addEventListener('click', () => handleBoardClick(sq));
      hit.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          handleBoardClick(sq);
        }
      });
      g.appendChild(hit);
      g.insertBefore(hit, ring);
      dom.hitLayer.appendChild(g);
    }
  }

  function canUseEval() {
    if (app.mode === 'study') return !app.studyGuess;
    if (app.mode === 'setup') return false;
    if (app.mode === 'ai') return true;
    if (app.mode === 'local') {
      if (app.assistMode === 'both') return true;
      if (app.assistMode === 'p1') return activeState().turn === Engine.P1;
      if (app.assistMode === 'p2') return activeState().turn === Engine.P2;
      return false;
    }
    if (app.mode === 'pvp') {
      if (app.pvp.spectator) return true;
      if (app.assistMode === 'both') return true;
      if (app.assistMode === 'p1') return app.pvp.myPlayer === Engine.P1;
      if (app.assistMode === 'p2') return app.pvp.myPlayer === Engine.P2;
      return false;
    }
    return false;
  }

  function computeEvaluation() {
    if (!app.evalOn || !canUseEval()) {
      app.evalResult = null;
      return;
    }
    const st = activeState();
    const oppLevel = (app.mode === 'ai' && !isViewingHistory()) ? app.aiLevel : 6;
    app.evalResult = AI.evaluatePosition(st, {
      strength: app.evalStrength,
      opponentLevel: oppLevel
    });
  }

  function renderBoard() {
    const st = app.mode === 'setup'
      ? { board: app.setupBoard, winLines: [], lastMove: null, phase: 'setup', rule2x2: app.setupRule2x2 }
      : activeState();

    dom.winLayer.innerHTML = '';
    dom.pieceLayer.innerHTML = '';
    dom.evalBoardLayer.innerHTML = '';

    // Update interactive/disabled state on board cells (fix phantom hover ring in give phase)
    const canPlacePhase = (() => {
      if (app.mode === 'setup') return true;
      if (app.mode === 'study') return Boolean(app.studyGuess && !st.finished && st.phase === 'place');
      if (app.aiThinking || st.finished || st.phase !== 'place') return false;
      if (app.mode === 'pvp') return !app.pvp.spectator && app.pvp.connected && st.turn === app.pvp.myPlayer;
      if (app.mode === 'ai' && !isViewingHistory() && st.turn !== app.humanPlayer) return false;
      return true;
    })();
    const groups = dom.hitLayer.children;
    for (let sq = 0; sq < groups.length; sq++) {
      const g = groups[sq];
      const hit = g.querySelector('.cell-hit');
      const interactive = app.mode === 'setup' ? true : (canPlacePhase && st.board[sq] < 0);
      g.classList.toggle('is-disabled', !interactive);
      if (hit) hit.classList.toggle('is-disabled', !interactive);
    }

    // Highlight winning lines
    if (st.winLines && st.winLines.length) {
      for (const wl of st.winLines) {
        for (const sq of wl.cells) {
          const { x, y } = cellCenter(sq);
          const halo = document.createElementNS(SVG_NS, 'circle');
          halo.setAttribute('cx', String(x));
          halo.setAttribute('cy', String(y));
          halo.setAttribute('r', '42');
          halo.setAttribute('fill', 'rgba(56, 87, 74, 0.22)');
          halo.setAttribute('stroke', '#2c7a4b');
          halo.setAttribute('stroke-width', '4');
          dom.winLayer.appendChild(halo);
        }
      }
    }

    // Highlight last placed square
    if (st.lastMove && st.lastMove.type === 'place') {
      const { x, y } = cellCenter(st.lastMove.sq);
      const mk = document.createElementNS(SVG_NS, 'circle');
      mk.setAttribute('cx', String(x));
      mk.setAttribute('cy', String(y));
      mk.setAttribute('r', '41');
      mk.setAttribute('fill', 'none');
      mk.setAttribute('stroke', '#b8762c');
      mk.setAttribute('stroke-width', '3');
      dom.winLayer.appendChild(mk);
    }

    // Draw pieces row-by-row (top to bottom for natural 2.5D overlap)
    for (let sq = 0; sq < 16; sq++) {
      const p = st.board[sq];
      if (p >= 0) {
        const { x, y } = cellCenter(sq);
        dom.pieceLayer.appendChild(createPieceSvgNode(p, x, y - 3, 1.16));
      }
    }

    // Evaluation overlay on empty squares during 'place' phase
    if (app.evalOn && app.evalResult && st.phase === 'place' && !st.finished) {
      const best = app.evalResult.bestAction;
      for (const cand of app.evalResult.candidates) {
        const sq = cand.action - 16;
        if (sq < 0 || sq >= 16) continue;
        const { x, y } = cellCenter(sq);
        const isBest = cand.action === best;
        const isMate = cand.score >= AI.MATE_THRESHOLD;
        const badge = document.createElementNS(SVG_NS, 'g');
        const bg = document.createElementNS(SVG_NS, 'rect');
        bg.setAttribute('x', String(x - 24));
        bg.setAttribute('y', String(y - 12));
        bg.setAttribute('width', '48');
        bg.setAttribute('height', '24');
        bg.setAttribute('rx', '8');
        bg.setAttribute('fill', isMate || isBest ? '#2c7a4b' : 'rgba(44,42,38,0.75)');
        badge.appendChild(bg);

        const txt = document.createElementNS(SVG_NS, 'text');
        txt.setAttribute('x', String(x));
        txt.setAttribute('y', String(y + 4));
        txt.setAttribute('text-anchor', 'middle');
        txt.setAttribute('font-size', '11');
        txt.setAttribute('font-weight', '700');
        txt.setAttribute('fill', '#fff');
        txt.textContent = isMate ? t('evalWinShort') : `${Math.round(cand.winProb)}%`;
        badge.appendChild(txt);
        dom.evalBoardLayer.appendChild(badge);
      }
    }
  }

  function renderPendingAndPool() {
    const isSetup = app.mode === 'setup';
    const st = isSetup
      ? { board: app.setupBoard, pendingPiece: app.setupPending, placedMask: computeMaskFromBoard(app.setupBoard), phase: 'setup', finished: false }
      : activeState();

    // Pending piece card
    dom.pendingPreview.innerHTML = '';
    dom.pendingCard.classList.toggle('is-place-phase', !isSetup && st.phase === 'place' && !st.finished);
    dom.poolCard.classList.toggle('is-give-phase', !isSetup && st.phase === 'give' && !st.finished);

    if (st.pendingPiece >= 0) {
      dom.pendingPreview.classList.add('has-piece');
      dom.pendingPreview.appendChild(makeStandalonePieceSvg(st.pendingPiece));
      dom.pendingAttrs.textContent = pieceAttrLabel(st.pendingPiece);
    } else {
      dom.pendingPreview.classList.remove('has-piece');
      dom.pendingPreview.textContent = '—';
      dom.pendingAttrs.textContent = '';
    }
    const canClearPending = isSetup && st.pendingPiece >= 0;
    dom.pendingPreview.classList.toggle('is-removable', canClearPending);
    if (canClearPending) {
      dom.pendingPreview.setAttribute('tabindex', '0');
      dom.pendingPreview.setAttribute('role', 'button');
      dom.pendingPreview.setAttribute('aria-label', t('setupRemovePendingHint'));
      dom.pendingPreview.setAttribute('title', t('setupRemovePendingHint'));
    } else {
      dom.pendingPreview.removeAttribute('tabindex');
      dom.pendingPreview.removeAttribute('role');
      dom.pendingPreview.removeAttribute('aria-label');
      dom.pendingPreview.removeAttribute('title');
    }

    // Evaluation bar (fixed 12px/4px slot, 0px shift)
    if (dom.evalBar && dom.evalBarFill) {
      if (app.evalOn && app.evalResult && canUseEval() && !isSetup) {
        dom.evalBar.classList.remove('eval-bar-hidden');
        const p1Win = st.turn === Engine.P1 ? app.evalResult.winProb : (100 - app.evalResult.winProb);
        const pct = Math.max(2, Math.min(98, Math.round(p1Win)));
        dom.evalBarFill.style.setProperty('--eval-pct', pct + '%');
        dom.evalBar.title = `${t('p1Name')} ${pct}% / ${t('p2Name')} ${100 - pct}%`;
      } else {
        dom.evalBar.classList.add('eval-bar-hidden');
      }
    }

    // Eval summary box (safe DOM nodes)
    if (app.evalOn && app.evalResult && canUseEval() && !isSetup) {
      dom.evalSummary.hidden = false;
      dom.evalSummary.textContent = '';
      const ev = app.evalResult;
      const bestTxt = ev.bestAction >= 0 ? Engine.formatActionToken(ev.bestAction) : '—';
      const strong = document.createElement('strong');
      if (ev.exact && ev.exactOutcome) {
        const key = ev.exactOutcome === 'win' ? 'evalExactWin' : (ev.exactOutcome === 'loss' ? 'evalExactLoss' : 'evalExactDraw');
        strong.textContent = t(key, { n: ev.pliesToEnd ?? 0 });
      } else {
        strong.textContent = t('evalWinRate', { pct: Math.round(ev.winProb) });
      }
      const codeEl = document.createElement('code');
      codeEl.textContent = bestTxt;
      dom.evalSummary.append(strong, ` · ${t('evalBest')}: `, codeEl);
    } else {
      dom.evalSummary.hidden = true;
    }

    // Pool grid (all 16 pieces in consistent 4x4/8x2 order)
    dom.poolGrid.innerHTML = '';
    let avail = 0;
    const evalMap = new Map();
    if (app.evalOn && app.evalResult && st.phase === 'give' && !st.finished) {
      for (const c of app.evalResult.candidates) evalMap.set(c.action, c);
    }

    for (let p = 0; p < 16; p++) {
      const used = Boolean((st.placedMask >> p) & 1) || p === st.pendingPiece;
      if (!used) avail++;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pool-item';
      btn.setAttribute('aria-label', `${Engine.pieceCode(p)} ${pieceAttrLabel(p)}`);
      btn.title = `${Engine.pieceCode(p)} · ${pieceAttrLabel(p)}`;
      btn.dataset.piece = String(p);

      if (used) {
        btn.classList.add('is-used');
        btn.disabled = true;
      } else if (isSetup && app.setupSelectedPiece === p) {
        btn.classList.add('is-selected');
      }

      btn.appendChild(makeStandalonePieceSvg(p));

      if (!used && evalMap.has(p)) {
        const c = evalMap.get(p);
        const isBest = p === app.evalResult.bestAction;
        const isPoison = c.score <= -AI.MATE_THRESHOLD;
        if (isBest) btn.classList.add('is-best');
        if (isPoison) btn.classList.add('is-poison');
        const b = document.createElement('span');
        b.className = 'pool-badge' + (isPoison ? ' is-bad' : '');
        b.textContent = isPoison ? '✕' : (c.score >= AI.MATE_THRESHOLD ? t('evalWinShort') : `${Math.round(c.winProb)}%`);
        btn.appendChild(b);
      }

      if (!used) {
        btn.addEventListener('click', () => handlePoolClick(p));
      }
      dom.poolGrid.appendChild(btn);
    }
    dom.poolCount.textContent = `${avail} / 16`;
  }

  function computeMaskFromBoard(board) {
    let m = 0;
    for (let i = 0; i < 16; i++) if (board[i] >= 0) m |= (1 << board[i]);
    return m;
  }

  function renderMoveLog() {
    if (app.mode === 'study' || app.mode === 'setup') {
      dom.moveLog.hidden = true;
      return;
    }
    dom.moveLog.hidden = false;
    dom.moveLog.innerHTML = '';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'move-chip' + (app.historyIndex === 0 ? ' is-active' : '');
    startBtn.textContent = t('studyStartChip');
    startBtn.addEventListener('click', () => jumpToHistory(0));
    dom.moveLog.appendChild(startBtn);

    for (let i = 1; i < app.history.length; i++) {
      const hst = app.history[i];
      const act = hst.moves[hst.moves.length - 1];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'move-chip' + (app.historyIndex === i ? ' is-active' : '');
      chip.textContent = `${i}.${Engine.formatActionToken(act)}`;
      chip.addEventListener('click', () => jumpToHistory(i));
      dom.moveLog.appendChild(chip);
    }
    const activeChip = dom.moveLog.querySelector('.is-active');
    if (activeChip && activeChip.scrollIntoView) {
      activeChip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function renderStatusAndControls() {
    const st = activeState();

    // Mode badge & rule badge
    dom.modeBadge.className = 'mode-badge';
    if (app.mode === 'ai') {
      dom.modeBadge.textContent = t('modeAi');
    } else if (app.mode === 'local') {
      dom.modeBadge.textContent = t('modeLocal');
      dom.modeBadge.classList.add('is-local');
    } else if (app.mode === 'pvp') {
      dom.modeBadge.textContent = app.pvp.spectator ? t('modeSpectate') : t('modeOnline');
      dom.modeBadge.classList.add('is-pvp');
    } else if (app.mode === 'study') {
      dom.modeBadge.textContent = t('modeStudy');
      dom.modeBadge.classList.add('is-study');
    } else if (app.mode === 'setup') {
      dom.modeBadge.textContent = t('modeEndgame');
      dom.modeBadge.classList.add('is-endgame');
    }

    const activeRule2x2 = app.mode === 'setup' ? app.setupRule2x2 : st.rule2x2;
    dom.ruleBadge.hidden = !activeRule2x2;
    dom.ruleBadge.textContent = t('rule2x2Badge');
    dom.rule2x2ToggleBtn.setAttribute('aria-pressed', String(app.rule2x2));
    dom.rule2x2ToggleBtn.textContent = app.rule2x2 ? t('rule2x2Short') : t('ruleStandardShort');

    // Topbar controls visibility
    dom.levelSelect.hidden = app.mode !== 'ai';
    dom.localAssistTopSelect.hidden = app.mode !== 'local';
    dom.localAssistTopSelect.value = app.assistMode;
    dom.pvpRoomBadge.hidden = app.mode !== 'pvp';
    if (app.mode === 'pvp') {
      dom.pvpRoomBadge.textContent = `#${app.pvp.roomCode}`;
    }

    // Bottom bars
    dom.playBar.hidden = app.mode === 'setup' || app.mode === 'study';
    dom.setupBar.hidden = app.mode !== 'setup';
    dom.studyBar.hidden = app.mode !== 'study';

    // Status text
    dom.turnSwatch.className = 'turn-swatch ' + (st.turn === Engine.P1 ? 'p1' : 'p2');
    if (app.mode === 'setup') {
      dom.statusText.textContent = t('setupStatus');
      dom.statusMeta.textContent = `${app.setupTurn === Engine.P1 ? t('p1Name') : t('p2Name')} · ${app.setupRule2x2 ? t('rule2x2Short') : t('ruleStandardShort')}`;
    } else if (app.mode === 'pvp' && app.pvp.disconnectedBy === 'resign') {
      dom.statusText.textContent = app.pvp.resignedWinner === Engine.P1 ? t('p1WinResign') : t('p2WinResign');
      dom.statusMeta.textContent = '';
    } else if (st.finished) {
      if (st.winner === Engine.P1 || st.winner === Engine.P2) {
        const attrKey = st.winLines[0]?.attrs?.[0];
        const attrName = attrKey !== undefined ? t('attr_' + Engine.ATTR_NAMES[attrKey]) : '';
        dom.statusText.textContent = t(st.winner === Engine.P1 ? 'p1Win' : 'p2Win', { attr: attrName });
      } else {
        dom.statusText.textContent = t('drawResult');
      }
      dom.statusMeta.textContent = t('plyCount', { n: st.ply });
    } else if (app.aiThinking) {
      dom.statusText.textContent = t('aiThinking');
      dom.statusMeta.textContent = t('plyCount', { n: st.ply });
    } else {
      const key = st.turn === Engine.P1
        ? (st.phase === 'place' ? 'p1Place' : 'p1Give')
        : (st.phase === 'place' ? 'p2Place' : 'p2Give');
      dom.statusText.textContent = t(key);
      dom.statusMeta.textContent = t('plyCount', { n: st.ply });
    }

    // Resume AI, Back to Study & settlement Share pills
    const showResumeAi = app.mode === 'ai' && isViewingHistory() && !st.finished;
    const isResignWin = app.mode === 'pvp' && app.pvp.disconnectedBy === 'resign';
    dom.resumeAiBtn.hidden = !showResumeAi;
    dom.backToStudyBtn.hidden = !app.studyReturnSnap || app.mode === 'study';
    dom.winShareBtn.hidden = app.mode === 'setup' || (!st.finished && !isResignWin);
    if (dom.reviewBtn) dom.reviewBtn.hidden = !(app.mode !== 'setup' && app.mode !== 'study' && st.finished && app.history.length >= 4 && !app.reviewRunning);
    if (dom.shareChallengeBtn) dom.shareChallengeBtn.hidden = !(app.mode === 'study' && app.studyIndex < app.studyStates.length - 1);

    // Play bar buttons
    dom.undoBtn.disabled = app.historyIndex <= 0 || (app.mode === 'pvp' && app.pvp.spectator);
    dom.redoBtn.disabled = app.historyIndex >= app.history.length - 1 || app.mode === 'pvp';
    dom.swapBtn.hidden = app.mode === 'local';
    dom.swapBtn.disabled = app.mode === 'pvp' || app.mode === 'local';
    if (dom.moveSlot) dom.moveSlot.classList.toggle('is-two', app.mode === 'local');

    const evalAllowed = canUseEval();
    dom.evalBtn.disabled = !evalAllowed;
    dom.evalBtn.setAttribute('aria-pressed', String(app.evalOn && evalAllowed));
    dom.evalStrengthSelect.disabled = !evalAllowed;

    // Setup bar labels
    if (app.mode === 'setup') {
      dom.setupToolBoard.setAttribute('aria-pressed', String(app.setupTool === 'board'));
      dom.setupToolPending.setAttribute('aria-pressed', String(app.setupTool === 'pending'));
      dom.setupToolRemove.setAttribute('aria-pressed', String(app.setupTool === 'remove'));
      dom.setupTurnBtn.textContent = app.setupTurn === Engine.P1 ? t('setupTurnP1') : t('setupTurnP2');
      dom.setupRuleBtn.textContent = app.setupRule2x2 ? t('rule2x2Short') : t('ruleStandardShort');
    }

    // Study bar
    if (app.mode === 'study' && app.studyItem) {
      renderStudyBar();
    }
  }

  function renderAll() {
    computeEvaluation();
    renderBoard();
    renderPendingAndPool();
    renderMoveLog();
    renderStatusAndControls();
  }

  function cancelAi() {
    if (app.aiTimer) {
      clearTimeout(app.aiTimer);
      app.aiTimer = null;
    }
    app.aiThinking = false;
  }

  function scheduleAiIfNeeded() {
    cancelAi();
    if (app.mode !== 'ai') return;
    if (isViewingHistory()) return;
    const st = activeState();
    if (st.finished) return;
    if (st.turn === app.humanPlayer) return;

    app.aiThinking = true;
    renderStatusAndControls();
    app.aiTimer = setTimeout(() => {
      app.aiTimer = null;
      app.aiThinking = false;
      const cur = activeState();
      if (app.mode !== 'ai' || cur.finished || cur.turn === app.humanPlayer) {
        renderAll();
        return;
      }
      const act = AI.chooseAction(cur, app.aiLevel);
      if (act >= 0) {
        commitAction(act, { fromAi: true });
      }
    }, 180);
  }

  function commitAction(action, opts = {}) {
    const base = activeState();
    const next = Engine.applyAction(base, action);
    if (!next) return false;

    // If branching from history, truncate future branch
    if (app.historyIndex < app.history.length - 1) {
      app.history = app.history.slice(0, app.historyIndex + 1);
    }
    app.history.push(next);
    app.historyIndex = app.history.length - 1;
    app.state = next;

    // Broadcast P2P action if initiated locally
    if (app.mode === 'pvp' && !opts.fromRemote && app.pvp.session && app.pvp.session.isOpen()) {
      const pkt = { type: 'action', seq: base.ply, action, player: base.turn };
      app.pvp.session.send(pkt);
      if (app.pvp.role === 'host') broadcastSpectatorSync();
    }

    saveLocalState();
    renderAll();

    if (app.mode === 'ai' && !next.finished && next.turn !== app.humanPlayer) {
      scheduleAiIfNeeded();
    }
    return true;
  }

  function handleBoardClick(sq) {
    if (app.mode === 'setup') {
      handleSetupBoardClick(sq);
      return;
    }
    if (app.mode === 'study') {
      if (app.studyGuess) handleStudyGuess(16 + sq);
      return;
    }
    if (app.aiThinking) return;
    const st = activeState();
    if (st.finished) return;

    if (app.mode === 'pvp') {
      if (app.pvp.spectator || !app.pvp.connected || st.turn !== app.pvp.myPlayer) return;
    }
    if (app.mode === 'ai' && !isViewingHistory() && st.turn !== app.humanPlayer) return;

    if (st.phase === 'give') {
      showToast(t('pickPieceFirst'), dom.poolCard);
      return;
    }
    if (st.phase !== 'place') return;

    const act = 16 + sq;
    if (!Engine.isLegalAction(st, act)) return;
    commitAction(act);
  }

  function handlePoolClick(piece) {
    if (app.mode === 'setup') {
      handleSetupPoolClick(piece);
      return;
    }
    if (app.mode === 'study') {
      if (app.studyGuess) handleStudyGuess(piece);
      return;
    }
    if (app.aiThinking) return;
    const st = activeState();
    if (st.finished || st.phase !== 'give') return;

    if (app.mode === 'pvp') {
      if (app.pvp.spectator || !app.pvp.connected || st.turn !== app.pvp.myPlayer) return;
    }
    if (app.mode === 'ai' && !isViewingHistory() && st.turn !== app.humanPlayer) return;

    if (!Engine.isLegalAction(st, piece)) return;
    commitAction(piece);
  }

  function jumpToHistory(idx) {
    if (idx < 0 || idx >= app.history.length) return;
    cancelAi();
    app.historyIndex = idx;
    renderAll();
  }

  function startNewGame(customState = null) {
    cancelAi();
    stopStudyAuto();
    app.reviewToken++;
    app.reviewRunning = false;
    if (dom.reviewPanel) dom.reviewPanel.hidden = true;
    app.studyReturnSnap = null;
    app.challengeHidden = false;
    app.studyGuess = false;
    app.pvp.disconnectedBy = null;
    app.pvp.resignedWinner = 0;

    const st = customState || Engine.createInitialState({ rule2x2: app.rule2x2 });
    app.rule2x2 = st.rule2x2;
    app.state = st;
    app.history = [st];
    app.historyIndex = 0;

    if (app.mode === 'pvp' && app.pvp.session && app.pvp.session.isOpen() && !app.pvp.spectator) {
      app.pvp.session.send({
        type: 'newGame',
        hostPlayer: app.pvp.hostPlayer,
        rule2x2: st.rule2x2,
        startPosition: st.startPosition,
        assistMode: app.assistMode
      });
      if (app.pvp.role === 'host') broadcastSpectatorSync();
    }

    saveLocalState();
    renderAll();
    scheduleAiIfNeeded();
  }

  // ===== Study Mode =====
  function stopStudyAuto() {
    if (app.studyTimer) {
      clearInterval(app.studyTimer);
      app.studyTimer = null;
    }
    dom.studyPlayBtn.setAttribute('aria-pressed', 'false');
    dom.studyPlayLabel.textContent = t('studyPlay');
  }

  function openStudyLibrary() {
    renderStudyCatalog();
    dom.studyDialog.showModal();
  }

  function renderStudyCatalog() {
    const cats = ['all', 'opening', 'tactics', 'endgame', 'variant', 'mistakes'];
    dom.studyCats.innerHTML = '';
    for (const c of cats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn';
      btn.setAttribute('aria-pressed', String(app.studyCat === c));
      btn.textContent = t('studyCat_' + c);
      btn.addEventListener('click', () => {
        app.studyCat = c;
        renderStudyCatalog();
      });
      dom.studyCats.appendChild(btn);
    }

    dom.studyList.innerHTML = '';
    if (app.studyCat === 'mistakes') {
      const mistakes = loadMistakes();
      dom.studyMistakeBar.hidden = false;
      dom.studyMistakeCount.textContent = t('mistakeCountLabel', { n: mistakes.length });
      dom.clearMistakesBtn.disabled = mistakes.length === 0;
      if (!mistakes.length) {
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = t('mistakesEmpty');
        dom.studyList.appendChild(p);
        return;
      }
      for (const m of mistakes) {
        const st = Engine.decodePosition(m.pos);
        if (!st) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'study-item';
        btn.innerHTML = `<strong>${escapeHtml(t('studyCat_mistakes'))} · ${escapeHtml(m.source)}</strong><small>${escapeHtml(m.pos)}</small>`;
        btn.addEventListener('click', () => {
          dom.studyDialog.close();
          enterStudyItem({
            id: 'mistake-' + m.at,
            cat: 'mistakes',
            title: { en: t('studyCat_mistakes') },
            note: { en: '' },
            startPosition: m.pos,
            rule2x2: st.rule2x2,
            moves: [m.best]
          });
          app.studyGuess = true;
          app.challengeHidden = true;
          dom.studyStatus.textContent = t('studyChallengeLoaded');
          renderAll();
        });
        dom.studyList.appendChild(btn);
      }
      return;
    }
    dom.studyMistakeBar.hidden = true;

    const q = (dom.studySearch.value || '').trim().toLowerCase();
    const list = Classics.list().filter(it => {
      if (app.studyCat !== 'all' && it.cat !== app.studyCat) return false;
      if (!q) return true;
      const title = (it.title[currentLang()] || it.title.en || '').toLowerCase();
      const note = (it.note[currentLang()] || it.note.en || '').toLowerCase();
      return title.includes(q) || note.includes(q) || it.id.includes(q);
    });

    for (const it of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'study-item';
      const title = it.title[currentLang()] || it.title.en;
      const note = it.note[currentLang()] || it.note.en;
      btn.innerHTML = `<strong>${escapeHtml(title)}${it.rule2x2 ? ' · 2×2' : ''}</strong><small>${escapeHtml(note)}</small>`;
      btn.addEventListener('click', () => {
        dom.studyDialog.close();
        enterStudyItem(it);
      });
      dom.studyList.appendChild(btn);
    }
  }

  function enterStudyItem(item) {
    cancelAi();
    stopStudyAuto();
    leavePvpSession(true);
    app.mode = 'study';
    app.studyItem = item;
    app.studyGuess = false;
    app.challengeHidden = false;
    app.guessHintLevel = 0;
    app.guessAttempted = new Set();
    app.guessCorrect = 0;
    app.guessTotal = 0;
    app.studyStates = [];

    let st = item.startPosition
      ? Engine.decodePosition(item.startPosition)
      : Engine.createInitialState({ rule2x2: item.rule2x2 });
    app.studyStates.push(st);
    for (const act of item.moves) {
      const nx = Engine.applyAction(st, act);
      if (!nx) break;
      st = nx;
      app.studyStates.push(st);
    }
    app.studyIndex = 0;
    dom.studyStatus.textContent = '';
    renderAll();
  }

  function renderStudyBar() {
    const it = app.studyItem;
    if (!it) return;
    dom.studyTitle.textContent = it.title[currentLang()] || it.title.en;
    const note = it.note[currentLang()] || it.note.en;
    dom.studyNote.textContent = app.studyGuess && app.studyIndex < it.moves.length ? '' : note;
    dom.studyNote.hidden = !note;

    dom.studyMoves.innerHTML = '';
    for (let i = 0; i < app.studyStates.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'move-chip' + (i === app.studyIndex ? ' is-active' : '');
      if (i === 0) btn.textContent = t('studyStartChip');
      else {
        const act = it.moves[i - 1];
        btn.textContent = `${i}.${app.studyGuess && i > app.studyIndex ? '?' : Engine.formatActionToken(act)}`;
      }
      btn.addEventListener('click', () => {
        stopStudyAuto();
        app.studyIndex = i;
        dom.studyStatus.textContent = '';
        renderAll();
      });
      dom.studyMoves.appendChild(btn);
    }

    dom.studyFirstBtn.disabled = app.studyIndex <= 0;
    dom.studyPrevBtn.disabled = app.studyIndex <= 0;
    dom.studyNextBtn.disabled = app.studyIndex >= app.studyStates.length - 1;
    dom.studyEvalBtn.disabled = app.studyGuess;
    dom.studyEvalBtn.setAttribute('aria-pressed', String(app.evalOn && !app.studyGuess));
    dom.studyGuessBtn.setAttribute('aria-pressed', String(app.studyGuess));
    const showGuessTools = app.studyGuess && app.studyIndex < app.studyStates.length - 1;
    if (dom.studyHintBtn) dom.studyHintBtn.hidden = !showGuessTools;
    if (dom.studyRevealBtn) dom.studyRevealBtn.hidden = !showGuessTools;
    dom.studyMoves.hidden = app.challengeHidden;
    const activeStudyChip = dom.studyMoves.querySelector('.is-active');
    if (activeStudyChip && activeStudyChip.scrollIntoView) {
      activeStudyChip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function formatGuessStatus(base) {
    return app.guessTotal > 0 ? `${base} · ${t('studyGuessStats', { ok: app.guessCorrect, total: app.guessTotal })}` : base;
  }

  function handleStudyGuess(action) {
    if (!app.studyItem || app.studyIndex >= app.studyStates.length - 1) return;
    const st = app.studyStates[app.studyIndex];
    const expected = app.studyItem.moves[app.studyIndex];
    const isFirst = !app.guessAttempted.has(app.studyIndex);
    let ok = false, goodDiff = -1;
    if (action === expected) {
      ok = true;
    } else if (Engine.isLegalAction(st, action)) {
      const ev = AI.evaluatePosition(st, { strength: 'fast', opponentLevel: 6 });
      const cBook = ev.candidates.find(c => c.action === expected);
      const cAct = ev.candidates.find(c => c.action === action);
      if (cBook && cAct) {
        const diff = cBook.winProb - cAct.winProb;
        if (diff <= 3) { ok = true; goodDiff = Math.max(0, Math.round(diff)); }
      }
    }
    if (isFirst) {
      app.guessAttempted.add(app.studyIndex);
      app.guessTotal++;
      if (ok) app.guessCorrect++;
    }
    if (ok) {
      const wasCh = app.challengeHidden;
      app.challengeHidden = false;
      app.guessHintLevel = 0;
      const msg = goodDiff >= 0
        ? t('studyGuessGood', { move: Engine.formatActionToken(expected), diff: goodDiff })
        : t('studyGuessCorrect');
      app.studyIndex++;
      dom.studyStatus.textContent = formatGuessStatus(msg);
      if (wasCh && app.studyIndex >= app.studyStates.length - 1) {
        showToast(t('studyChallengeSolved', { move: Engine.formatActionToken(expected) }));
      }
      renderAll();
    } else {
      saveMistake(st, expected, 'guess');
      dom.studyStatus.textContent = formatGuessStatus(t('studyGuessWrong', { hint: app.guessHintLevel >= 1 ? Engine.formatActionToken(expected) : '?' }));
    }
  }

  // Post-game review: async scan for top 3 blunders
  function startPostGameReview() {
    if (app.reviewRunning || app.history.length < 4) return;
    app.reviewRunning = true;
    const tok = ++app.reviewToken;
    dom.reviewPanel.hidden = false;
    dom.reviewProgressWrap.hidden = false;
    dom.reviewProgressBar.style.width = '0%';
    dom.reviewChart.hidden = true;
    dom.reviewList.textContent = '';
    dom.reviewBtn.hidden = true;

    const total = app.history.length - 1;
    const p1Probs = new Array(app.history.length).fill(50);
    const drops = [];
    let idx = 0;

    function step() {
      if (tok !== app.reviewToken) return;
      if (idx < app.history.length) {
        dom.reviewStatus.textContent = t('reviewScanning', { cur: idx + 1, total: app.history.length });
        dom.reviewProgressBar.style.width = Math.round(((idx + 1) / app.history.length) * 100) + '%';
        const st = app.history[idx];
        if (st.finished) {
          p1Probs[idx] = st.winner === Engine.P1 ? 100 : (st.winner === Engine.P2 ? 0 : 50);
        } else {
          const ev = AI.evaluatePosition(st, { strength: 'fast', opponentLevel: 6 });
          p1Probs[idx] = st.turn === Engine.P1 ? ev.winProb : (100 - ev.winProb);
        }
        if (idx >= 1) {
          const prevSt = app.history[idx - 1];
          const prevTurn = prevSt.turn;
          const before = prevTurn === Engine.P1 ? p1Probs[idx - 1] : (100 - p1Probs[idx - 1]);
          const after = prevTurn === Engine.P1 ? p1Probs[idx] : (100 - p1Probs[idx]);
          const drop = before - after;
          const lastAct = st.moves[st.moves.length - 1];
          if (drop >= 8 && (app.mode !== 'ai' || prevTurn === app.humanPlayer)) {
            drops.push({ ply: idx - 1, move: Engine.formatActionToken(lastAct), from: Math.round(before), to: Math.round(after), drop });
            if (drop >= 14) {
              const bEv = AI.evaluatePosition(prevSt, { strength: 'fast', opponentLevel: 6 });
              if (bEv.bestAction >= 0) saveMistake(prevSt, bEv.bestAction, 'review');
            }
          }
        }
        idx++;
        setTimeout(step, 16);
        return;
      }

      app.reviewRunning = false;
      dom.reviewProgressWrap.hidden = true;
      dom.reviewChart.textContent = '';
      const mid = document.createElementNS(SVG_NS, 'line');
      mid.setAttribute('x1', '0'); mid.setAttribute('y1', '32'); mid.setAttribute('x2', '280'); mid.setAttribute('y2', '32');
      mid.setAttribute('stroke', '#888'); mid.setAttribute('stroke-opacity', '0.35'); mid.setAttribute('stroke-dasharray', '4 3');
      dom.reviewChart.appendChild(mid);
      const pts = p1Probs.map((p, i) => `${(total > 0 ? (i / total) * 280 : 140).toFixed(1)},${(58 - (p / 100) * 52).toFixed(1)}`).join(' ');
      const poly = document.createElementNS(SVG_NS, 'polyline');
      poly.setAttribute('fill', 'none'); poly.setAttribute('stroke', 'var(--accent)'); poly.setAttribute('stroke-width', '2.2');
      poly.setAttribute('points', pts); poly.setAttribute('stroke-linejoin', 'round');
      dom.reviewChart.appendChild(poly);
      dom.reviewChart.hidden = false;

      drops.sort((a, b) => b.drop - a.drop);
      const top3 = drops.slice(0, 3);
      if (!top3.length) {
        dom.reviewStatus.textContent = t('reviewNoBlunders');
      } else {
        dom.reviewStatus.textContent = t('reviewSummary', { n: top3.length });
        for (const d of top3) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'review-item';
          const lbl = document.createElement('span');
          lbl.textContent = t('reviewMoveDrop', { ply: d.ply + 1, move: d.move, from: d.from, to: d.to });
          const badge = document.createElement('span');
          badge.className = 'review-drop';
          badge.textContent = `-${Math.round(d.drop)}%`;
          btn.append(lbl, badge);
          btn.addEventListener('click', () => {
            app.evalOn = true;
            jumpToHistory(d.ply);
          });
          dom.reviewList.appendChild(btn);
        }
      }
      renderStatusAndControls();
    }
    setTimeout(step, 16);
  }

  // ===== Endgame Setup Mode =====
  function enterSetupMode() {
    cancelAi();
    stopStudyAuto();
    leavePvpSession(true);
    const cur = activeState();
    app.setupBeforeSnap = { mode: app.mode, history: app.history.slice(), historyIndex: app.historyIndex };
    app.mode = 'setup';
    app.setupBoard = new Int8Array(cur.board);
    app.setupPending = cur.pendingPiece;
    app.setupTurn = cur.turn;
    app.setupRule2x2 = cur.rule2x2;
    app.setupTool = 'board';
    app.setupSelectedPiece = findFirstUnusedSetupPiece();
    renderAll();
  }

  function findFirstUnusedSetupPiece() {
    const mask = computeMaskFromBoard(app.setupBoard);
    for (let p = 0; p < 16; p++) {
      if (((mask >> p) & 1) === 0 && p !== app.setupPending) return p;
    }
    return -1;
  }

  function handleSetupPoolClick(piece) {
    if (app.setupTool === 'pending') {
      app.setupPending = piece;
      app.setupSelectedPiece = findFirstUnusedSetupPiece();
      renderAll();
      return;
    }
    app.setupTool = 'board';
    app.setupSelectedPiece = piece;
    renderAll();
  }

  function handleSetupBoardClick(sq) {
    if (app.setupTool === 'remove') {
      app.setupBoard[sq] = -1;
      if (app.setupSelectedPiece < 0) app.setupSelectedPiece = findFirstUnusedSetupPiece();
      renderAll();
      return;
    }
    if (app.setupBoard[sq] >= 0) {
      // Tap occupied square to remove it quickly
      app.setupBoard[sq] = -1;
      renderAll();
      return;
    }
    if (app.setupSelectedPiece >= 0) {
      app.setupBoard[sq] = app.setupSelectedPiece;
      app.setupSelectedPiece = findFirstUnusedSetupPiece();
      renderAll();
    }
  }

  function buildSetupState() {
    return Engine.createCustomState({
      board: app.setupBoard,
      pendingPiece: app.setupPending,
      turn: app.setupTurn,
      rule2x2: app.setupRule2x2
    });
  }

  // ===== Share, QR, PNG & Notation I/O =====
  function buildShareUrl(forRoom = false) {
    const isLocalFile = location.protocol === 'file:';
    const base = isLocalFile ? CANONICAL_URL : (location.origin + location.pathname);
    const url = new URL(base);
    url.search = '';
    url.hash = '';
    if (forRoom && app.mode === 'pvp' && app.pvp.roomCode) {
      url.searchParams.set('room', app.pvp.roomCode);
      return url.href;
    }
    const st = app.mode === 'setup' ? (buildSetupState() || activeState()) : activeState();
    if (st.rule2x2) url.searchParams.set('r', '1');
    if (st.startPosition) {
      url.searchParams.set('pos', st.startPosition);
    }
    if (st.moves && st.moves.length) {
      url.searchParams.set('moves', Engine.encodeMovesParam(st.moves));
    } else if (!st.startPosition && st.placedCount > 0) {
      url.searchParams.set('pos', Engine.encodePosition(st));
    }
    return url.href;
  }

  async function shareAppOrPosition(anchor, opts = {}) {
    const shareUrl = buildShareUrl(Boolean(opts.forRoom));
    const st = activeState();
    const isDone = st.finished || (app.mode === 'pvp' && app.pvp.disconnectedBy === 'resign');
    const payload = { title: t('title'), url: shareUrl };
    if (opts.text) payload.text = opts.text;
    else if (isDone) payload.text = `${t('shareTextWin')} ${dom.statusText.textContent}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(payload);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyText(shareUrl, anchor);
  }

  function renderQrInto(container, url) {
    container.innerHTML = '';
    if (typeof QrEncode !== 'function') return;
    try {
      const svgStr = QrEncode(url, 'svg', { ecc: 'medium', border: 2 });
      container.innerHTML = svgStr;
    } catch {}
  }

  function showQrPopup(url, captionKey = 'qrCaption') {
    renderQrInto(dom.qrBox, url);
    dom.qrCaptionText.textContent = t(captionKey);
    dom.qrDialog.showModal();
  }

  async function copyText(text, anchor) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t('copied'), anchor);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast(t('copied'), anchor); }
      catch { showToast(t('copyFailed'), anchor); }
      ta.remove();
    }
  }

  async function shareBoardPng(anchor) {
    const svgClone = dom.boardSvg.cloneNode(true);
    svgClone.setAttribute('xmlns', SVG_NS);
    svgClone.setAttribute('width', '600');
    svgClone.setAttribute('height', '600');
    const xml = new XMLSerializer().serializeToString(svgClone);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast(t('copyFailed'), anchor);
    };
    img.onload = async () => {
      const headerH = 48;
      const canvas = document.createElement('canvas');
      canvas.width = 600;
      canvas.height = 600 + headerH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f4f1e8';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Muji-style header banner with game context
      ctx.fillStyle = '#fbf9f3';
      ctx.fillRect(0, 0, canvas.width, headerH);
      ctx.fillStyle = '#d6cfc0';
      ctx.fillRect(0, headerH - 1, canvas.width, 1);
      ctx.fillStyle = '#38574a';
      ctx.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(t('title'), 18, headerH / 2);
      const statusSummary = dom.statusText ? dom.statusText.textContent : '';
      if (statusSummary) {
        ctx.fillStyle = '#5b5449';
        ctx.font = '600 14px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(statusSummary.slice(0, 42), canvas.width - 18, headerH / 2);
        ctx.textAlign = 'left';
      }

      ctx.drawImage(img, 0, headerH, 600, 600);
      URL.revokeObjectURL(url);
      canvas.toBlob(async pngBlob => {
        if (!pngBlob) return;
        const shareUrl = buildShareUrl(false);
        const file = new File([pngBlob], 'quarto-board.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ title: t('title'), url: shareUrl, files: [file] });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        const dlUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.setAttribute('href', dlUrl);
        a.setAttribute('download', 'quarto-board.png');
        a.click();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
        showToast(t('savedImage'), anchor);
      }, 'image/png');
    };
    img.setAttribute('src', url);
  }

  function downloadNotationTxt(anchor) {
    const st = currentExportState();
    const content = Engine.formatNotation(st);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', dlUrl);
    a.setAttribute('download', 'quarto-game.txt');
    a.click();
    setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
    showToast(t('downloaded'), anchor);
  }

  // ===== Online P2P =====
  function broadcastSpectatorSync() {
    if (!app.pvp.session || app.pvp.role !== 'host') return;
    const st = app.history[app.history.length - 1] || app.state;
    app.pvp.session.sendToSpectators({
      type: 'sync',
      moves: st.moves,
      hostPlayer: app.pvp.hostPlayer,
      rule2x2: st.rule2x2,
      startPosition: st.startPosition,
      assistMode: app.assistMode,
      resignedWinner: app.pvp.disconnectedBy === 'resign' ? app.pvp.resignedWinner : 0,
      spectator: true
    });
  }

  function leavePvpSession(silent = false) {
    if (app.pvp.session) {
      app.pvp.session.close();
      app.pvp.session = null;
    }
    app.pvp.connected = false;
    app.pvp.spectator = false;
    app.pvp.spectatorCount = 0;
    app.pvp.roomCode = '';
    app.pvp.pendingAssistReq = null;
    app.pvp.pendingUndoReq = null;
    app.localPendingUndo = false;
    dom.pvpConsentBanner.hidden = true;
    if (!silent && app.mode === 'pvp') {
      app.mode = 'ai';
      renderAll();
    }
  }

  function startOnlineRoom(role, code) {
    leavePvpSession(true);
    cancelAi();
    stopStudyAuto();
    app.mode = 'pvp';
    app.pvp.role = role;
    app.pvp.roomCode = code;
    app.pvp.hostPlayer = Engine.P1;
    app.pvp.myPlayer = role === 'host' ? Engine.P1 : Engine.P2;
    app.pvp.spectator = false;
    app.pvp.connected = false;
    app.pvp.disconnectedBy = null;
    if (role === 'host') {
      app.assistMode = dom.createAssistSelect.value || 'off';
    }

    dom.pvpSetup.hidden = true;
    dom.pvpActive.hidden = false;
    dom.pvpCodeDisplay.textContent = code;
    dom.pvpActiveAssistSelect.value = app.assistMode;
    renderQrInto(dom.pvpQrWrap, buildShareUrl(true));
    dom.pvpQrWrap.hidden = false;

    const callbacks = {
      onStatus(status, detail) {
        if (status === 'waiting') {
          dom.pvpStatusText.textContent = t('pvpWaiting');
        } else if (status === 'connecting' || status === 'signaling') {
          dom.pvpStatusText.textContent = t('pvpConnecting');
        } else if (status === 'connected') {
          app.pvp.connected = true;
          dom.pvpStatusText.textContent = t('pvpConnected');
          if (role === 'host') {
            const cur = app.history[app.history.length - 1] || app.state;
            app.pvp.session.send({
              type: 'sync',
              moves: cur.moves,
              hostPlayer: app.pvp.hostPlayer,
              rule2x2: cur.rule2x2,
              startPosition: cur.startPosition,
              assistMode: app.assistMode,
              spectator: false
            });
          }
          if (dom.pvpDialog.open) dom.pvpDialog.close();
          renderAll();
        } else if (status === 'disconnected') {
          app.pvp.connected = false;
          app.pvp.disconnectedBy = 'peer';
          dom.pvpStatusText.textContent = t('pvpDisconnected');
          renderAll();
        } else if (status === 'error') {
          dom.pvpStatusText.textContent = t('pvpError', { reason: detail || '' });
        }
      },
      onSpectator(ev, count, sendOne) {
        app.pvp.spectatorCount = count;
        dom.pvpSpectatorText.hidden = count <= 0;
        dom.pvpSpectatorText.textContent = t('pvpSpectators', { n: count });
        if (ev === 'joined' && sendOne) {
          const cur = app.history[app.history.length - 1] || app.state;
          sendOne({
            type: 'sync',
            moves: cur.moves,
            hostPlayer: app.pvp.hostPlayer,
            rule2x2: cur.rule2x2,
            startPosition: cur.startPosition,
            assistMode: app.assistMode,
            spectator: true
          });
        }
      },
      onMessage(packet) {
        handleRemotePacket(packet);
      }
    };

    app.pvp.session = role === 'host'
      ? P2P.createRoom('quarto', code, callbacks)
      : P2P.joinRoom('quarto', code, callbacks);
    renderAll();
  }

  function handleRemotePacket(packet) {
    const cur = app.history[app.history.length - 1] || app.state;
    const expectedRemote = app.pvp.spectator ? null : Engine.opponent(app.pvp.myPlayer);
    const res = P2P.validatePacket(cur, packet, { expectedRemotePlayer: expectedRemote }, Engine);
    if (!res.ok) return;

    if (res.kind === 'action') {
      commitAction(packet.action, { fromRemote: true });
    } else if (res.kind === 'sync') {
      app.pvp.hostPlayer = res.hostPlayer;
      app.pvp.spectator = res.spectator;
      app.pvp.myPlayer = res.spectator ? 0 : Engine.opponent(res.hostPlayer);
      app.assistMode = res.assistMode;
      app.rule2x2 = res.rule2x2;
      if (res.resignedWinner === Engine.P1 || res.resignedWinner === Engine.P2) {
        app.pvp.disconnectedBy = 'resign';
        app.pvp.resignedWinner = res.resignedWinner;
      } else {
        app.pvp.disconnectedBy = null;
        app.pvp.resignedWinner = 0;
      }
      rebuildHistoryFromState(res.state);
      dom.pvpActiveAssistSelect.value = app.assistMode;
      renderAll();
    } else if (res.kind === 'newGame') {
      app.pvp.hostPlayer = res.hostPlayer;
      app.rule2x2 = res.rule2x2;
      if (res.assistMode) app.assistMode = res.assistMode;
      app.pvp.disconnectedBy = null;
      app.pvp.resignedWinner = 0;
      app.state = res.state;
      app.history = [res.state];
      app.historyIndex = 0;
      renderAll();
    } else if (res.kind === 'undo') {
      if (app.history.length > 1) {
        app.history.pop();
        app.historyIndex = app.history.length - 1;
        app.state = app.history[app.historyIndex];
        renderAll();
      }
    } else if (res.kind === 'undo_req') {
      app.pvp.pendingUndoReq = { seq: res.seq, reqId: res.reqId };
      app.pvp.pendingAssistReq = null;
      app.localPendingUndo = false;
      dom.pvpConsentText.textContent = t('undoConsentAsk');
      dom.pvpConsentBanner.hidden = false;
    } else if (res.kind === 'undo_res') {
      if (res.accept && app.history.length > 1 && app.history[app.history.length - 1].ply === res.seq) {
        app.history.pop();
        app.historyIndex = app.history.length - 1;
        app.state = app.history[app.historyIndex];
        if (app.pvp.role === 'host') broadcastSpectatorSync();
        renderAll();
      } else if (!res.accept) {
        showToast(t('undoDeclined'));
      }
    } else if (res.kind === 'resign') {
      app.pvp.disconnectedBy = 'resign';
      app.pvp.resignedWinner = res.winner;
      if (app.pvp.role === 'host') broadcastSpectatorSync();
      renderAll();
    } else if (res.kind === 'assist_req') {
      app.pvp.pendingAssistReq = { assistMode: res.assistMode, reqId: res.reqId };
      dom.pvpConsentText.textContent = t('assistConsentAsk', { mode: t('assist_' + res.assistMode) });
      dom.pvpConsentBanner.hidden = false;
    } else if (res.kind === 'assist_res') {
      if (res.accept) {
        app.assistMode = res.assistMode;
        dom.pvpActiveAssistSelect.value = app.assistMode;
        if (dom.pvpDialog.open) dom.pvpDialog.close();
        showToast(t('assistAccepted'));
        renderAll();
      } else {
        showToast(t('assistDeclined'));
      }
    }
  }

  function rebuildHistoryFromState(finalState) {
    const list = [];
    let st = finalState.startPosition
      ? Engine.decodePosition(finalState.startPosition)
      : Engine.createInitialState({ rule2x2: finalState.rule2x2 });
    list.push(st);
    for (const act of finalState.moves) {
      const nx = Engine.applyAction(st, act);
      if (!nx) break;
      st = nx;
      list.push(st);
    }
    app.history = list;
    app.historyIndex = list.length - 1;
    app.state = st;
  }

  // ===== Persistence & URL Init =====
  function saveLocalState() {
    if (app.mode === 'pvp' || app.mode === 'study' || app.mode === 'setup') return;
    const finalSt = app.history[app.history.length - 1] || app.state;
    safeSetStorage(STORAGE_KEY, JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      mode: app.mode,
      aiLevel: app.aiLevel,
      humanPlayer: app.humanPlayer,
      rule2x2: finalSt.rule2x2,
      assistMode: app.assistMode,
      evalStrength: app.evalStrength,
      startPosition: finalSt.startPosition,
      moves: finalSt.moves
    }));
  }

  function restoreInitialState() {
    const params = new URLSearchParams(location.search);
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const room = P2P.sanitizeRoomCode(params.get('room') || hashParams.get('room'));
    if (room && room.length >= 4) {
      app.history = [app.state];
      app.historyIndex = 0;
      dom.pvpDialog.showModal();
      startOnlineRoom('guest', room);
      return;
    }

    const chTok = hashParams.get('challenge');
    if (chTok) {
      const ch = decodeChallenge(chTok);
      if (ch) {
        enterStudyItem({
          id: 'shared-challenge',
          cat: 'tactics',
          title: { en: t('studyChallengeTitle') },
          note: { en: '' },
          startPosition: Engine.encodePosition(ch.state),
          rule2x2: ch.state.rule2x2,
          moves: [ch.action]
        });
        app.studyGuess = true;
        app.challengeHidden = true;
        dom.studyStatus.textContent = t('studyChallengeLoaded');
        renderAll();
        return;
      }
    }

    const pos = params.get('pos') || hashParams.get('pos');
    const movesStr = params.get('moves') || hashParams.get('moves');
    const hasRuleParam = params.has('r') || hashParams.has('r');
    const rule2x2 = hasRuleParam ? ((params.get('r') || hashParams.get('r')) === '1') : undefined;
    if (pos || movesStr) {
      const actions = movesStr ? (Engine.decodeMovesParam(movesStr) || []) : [];
      const st = Engine.replayActions(actions, { startPosition: pos || null, rule2x2 });
      if (st) {
        app.rule2x2 = st.rule2x2;
        rebuildHistoryFromState(st);
        return;
      }
    }

    try {
      const raw = safeGetStorage(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      if (saved && typeof saved === 'object') {
        const ver = saved.schemaVersion === undefined ? 1 : saved.schemaVersion;
        if (ver !== SCHEMA_VERSION) {
          // Unsupported schema version: safely fall back without crashing
          throw new Error('schemaVersion mismatch');
        }
        if (saved.mode === 'ai' || saved.mode === 'local') app.mode = saved.mode;
        if (saved.aiLevel >= 1 && saved.aiLevel <= 6) app.aiLevel = saved.aiLevel;
        if (saved.humanPlayer === Engine.P1 || saved.humanPlayer === Engine.P2) app.humanPlayer = saved.humanPlayer;
        if (typeof saved.rule2x2 === 'boolean') app.rule2x2 = saved.rule2x2;
        if (['off', 'both', 'p1', 'p2'].includes(saved.assistMode)) app.assistMode = saved.assistMode;
        if (['fast', 'deep', 'ultra'].includes(saved.evalStrength)) app.evalStrength = saved.evalStrength;
        const moves = Array.isArray(saved.moves) ? saved.moves : [];
        const st = Engine.replayActions(moves, {
          startPosition: typeof saved.startPosition === 'string' ? saved.startPosition : null,
          rule2x2: app.rule2x2
        });
        if (st) {
          rebuildHistoryFromState(st);
          dom.levelSelect.value = String(app.aiLevel);
          dom.evalStrengthSelect.value = app.evalStrength;
          return;
        }
      }
    } catch {}

    app.state = Engine.createInitialState({ rule2x2: app.rule2x2 });
    app.history = [app.state];
    app.historyIndex = 0;
  }

  // ===== Language Setup =====
  function populateLanguageSelect() {
    dom.language.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t('auto');
    dom.language.appendChild(autoOpt);
    for (const [code, dict] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = dict.name;
      dom.language.appendChild(opt);
    }
  }

  function applyLanguage(pref) {
    const resolved = pref === 'auto'
      ? detectLanguage(navigator.languages || [], navigator.language)
      : (messages[pref] ? pref : detectLanguage(navigator.languages || [], navigator.language));
    app.lang = resolved;
    document.documentElement.lang = resolved;
    document.documentElement.dir = resolved === 'ar' ? 'rtl' : 'ltr';
    document.title = t('title');

    populateLanguageSelect();
    dom.language.value = pref === 'auto' ? 'auto' : resolved;

    for (const el of document.querySelectorAll('[data-text]')) {
      const key = el.dataset.text;
      if (key) el.textContent = t(key);
    }
    dom.quickShareBtn.setAttribute('aria-label', t('shareAction'));
    dom.quickShareBtn.setAttribute('title', t('shareAction'));
    dom.help.setAttribute('aria-label', t('help'));
    dom.language.setAttribute('aria-label', t('language'));
    dom.localAssistTopSelect.setAttribute('aria-label', t('assistLabel'));
    dom.poolGrid.setAttribute('aria-label', t('poolLabel'));
    for (const closeBtn of document.querySelectorAll('.icon-close')) {
      closeBtn.setAttribute('aria-label', t('close'));
    }
    dom.studySearch.placeholder = t('studySearchPlaceholder');
    dom.ioImportInput.placeholder = t('ioImportPlaceholder');
    for (const sw of document.querySelectorAll('.theme-swatch')) {
      const tk = THEME_PRESETS[sw.dataset.theme];
      if (tk) {
        const name = t(tk.labelKey);
        sw.setAttribute('aria-label', name);
        sw.title = name;
      }
    }
    applyTheme(app.themePref);
    renderAll();
  }

  function escapeHtml(s) {
    return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }

  // ===== Event Binding =====
  function bindEvents() {
    dom.language.addEventListener('change', () => {
      const val = dom.language.value;
      safeSetStorage(LANG_KEY, val);
      applyLanguage(val);
    });

    dom.levelSelect.addEventListener('change', () => {
      app.aiLevel = Number(dom.levelSelect.value) || 2;
      saveLocalState();
      renderAll();
    });

    dom.localAssistTopSelect.addEventListener('change', () => {
      app.assistMode = dom.localAssistTopSelect.value;
      saveLocalState();
      renderAll();
    });

    dom.help.addEventListener('click', () => dom.helpDialog.showModal());

    // R163 Theme swatches + custom picker
    for (const sw of document.querySelectorAll('.theme-swatch')) {
      sw.addEventListener('click', () => {
        const k = sw.dataset.theme;
        if (THEME_PRESETS[k]) { safeSetStorage(THEME_KEY, k); applyTheme(k); }
      });
    }
    if (dom.customThemeColor) {
      dom.customThemeColor.addEventListener('input', ev => {
        const val = ev.target.value;
        if (/^#[0-9a-f]{6}$/i.test(val)) {
          const pref = 'custom:' + val.toLowerCase();
          safeSetStorage(THEME_KEY, pref);
          applyTheme(pref);
        }
      });
    }

    // Post-game review buttons
    if (dom.reviewBtn) dom.reviewBtn.addEventListener('click', startPostGameReview);
    if (dom.reviewCloseBtn) {
      dom.reviewCloseBtn.addEventListener('click', () => {
        app.reviewToken++;
        app.reviewRunning = false;
        dom.reviewPanel.hidden = true;
        renderStatusAndControls();
      });
    }

    dom.quickShareBtn.addEventListener('click', () => {
      dom.shareRoomBox.hidden = !(app.mode === 'pvp' && app.pvp.roomCode);
      if (dom.ioImportInput) dom.ioImportInput.value = '';
      dom.shareDialog.showModal();
    });

    dom.menuBtn.addEventListener('click', () => {
      renderStatusAndControls();
      dom.modeDialog.showModal();
    });

    // Two-tap confirmation guard on New Game when mid-match
    let newGameArmed = false;
    let newGameArmTimer = null;
    function clearNewGameArm() {
      newGameArmed = false;
      if (newGameArmTimer) { clearTimeout(newGameArmTimer); newGameArmTimer = null; }
      dom.newGameBtn.classList.remove('is-confirming');
    }
    dom.newGameBtn.addEventListener('click', () => {
      const st = activeState();
      const needsConfirm = app.history.length > 2 && !st.finished && app.pvp.disconnectedBy !== 'resign';
      if (needsConfirm && !newGameArmed) {
        newGameArmed = true;
        dom.newGameBtn.classList.add('is-confirming');
        showToast(t('newGameConfirm'), dom.newGameBtn);
        newGameArmTimer = setTimeout(clearNewGameArm, 3000);
        return;
      }
      clearNewGameArm();
      startNewGame();
    });

    dom.undoBtn.addEventListener('click', () => {
      if (app.historyIndex <= 0) return;
      cancelAi();
      if (app.mode === 'pvp' && app.pvp.session && app.pvp.session.isOpen() && !app.pvp.spectator) {
        const cur = app.history[app.history.length - 1];
        app.pvp.session.send({ type: 'undo_req', seq: cur.ply, reqId: String(Date.now()) });
        showToast(t('undoReqSent'), dom.undoBtn);
        return;
      }
      if (app.mode === 'local') {
        app.localPendingUndo = true;
        app.pvp.pendingAssistReq = null;
        app.pvp.pendingUndoReq = null;
        dom.pvpConsentText.textContent = t('undoConsentAsk');
        dom.pvpConsentBanner.hidden = false;
        return;
      }
      app.historyIndex = Math.max(0, app.historyIndex - 1);
      renderAll();
    });

    dom.redoBtn.addEventListener('click', () => {
      if (app.historyIndex >= app.history.length - 1) return;
      cancelAi();
      app.historyIndex++;
      renderAll();
    });

    dom.swapBtn.addEventListener('click', () => {
      if (app.mode === 'pvp' || app.mode === 'local') return;
      cancelAi();
      app.humanPlayer = Engine.opponent(app.humanPlayer);
      saveLocalState();
      renderAll();
      scheduleAiIfNeeded();
    });

    dom.evalBtn.addEventListener('click', () => {
      if (!canUseEval()) return;
      app.evalOn = !app.evalOn;
      renderAll();
    });

    dom.evalStrengthSelect.addEventListener('change', () => {
      app.evalStrength = dom.evalStrengthSelect.value;
      saveLocalState();
      renderAll();
    });

    dom.resumeAiBtn.addEventListener('click', () => {
      if (app.mode !== 'ai') return;
      app.history = app.history.slice(0, app.historyIndex + 1);
      app.state = app.history[app.historyIndex];
      app.humanPlayer = Engine.opponent(app.state.turn);
      renderAll();
      scheduleAiIfNeeded();
    });

    dom.backToStudyBtn.addEventListener('click', () => {
      if (!app.studyReturnSnap) return;
      const snap = app.studyReturnSnap;
      app.studyReturnSnap = null;
      enterStudyItem(snap.item);
      app.studyIndex = snap.index;
      renderAll();
    });

    // Mode dialog
    dom.rule2x2ToggleBtn.addEventListener('click', () => {
      const toggle = () => {
        app.rule2x2 = !app.rule2x2;
        renderStatusAndControls();
        startNewGame(Engine.createInitialState({ rule2x2: app.rule2x2 }));
        showToast(app.rule2x2 ? t('rule2x2Toast') : t('ruleStandardToast'), dom.rule2x2ToggleBtn);
      };
      const st = activeState();
      if (app.history.length > 2 && !st.finished) armConfirm(dom.rule2x2ToggleBtn, 'confirmRuleReset', toggle);
      else toggle();
    });

    dom.soloAiBtn.addEventListener('click', () => {
      dom.modeDialog.close();
      leavePvpSession(true);
      stopStudyAuto();
      app.mode = 'ai';
      startNewGame();
    });

    dom.pvpModeBtn.addEventListener('click', () => {
      dom.modeDialog.close();
      dom.pvpSetup.hidden = Boolean(app.pvp.session);
      dom.pvpActive.hidden = !app.pvp.session;
      if (isOfflineMode && !app.pvp.session) {
        setPvpTab('local');
      }
      dom.pvpDialog.showModal();
    });

    dom.studyLibraryBtn.addEventListener('click', () => {
      dom.modeDialog.close();
      openStudyLibrary();
    });

    dom.endgameBtn.addEventListener('click', () => {
      dom.modeDialog.close();
      enterSetupMode();
    });

    dom.openShareFromMenuBtn.addEventListener('click', () => {
      dom.modeDialog.close();
      dom.shareRoomBox.hidden = !(app.mode === 'pvp' && app.pvp.roomCode);
      if (dom.ioImportInput) dom.ioImportInput.value = '';
      dom.shareDialog.showModal();
    });

    // Save / Load (integrated inside Share dialog)
    dom.ioCopyPosBtn.addEventListener('click', () => copyText(Engine.encodePosition(currentExportState()), dom.ioCopyPosBtn));
    dom.ioDownloadTxtBtn.addEventListener('click', () => downloadNotationTxt(dom.ioDownloadTxtBtn));
    dom.ioImportBtn.addEventListener('click', () => {
      const parsed = Engine.parseImport(dom.ioImportInput.value);
      if (!parsed) {
        showToast(t('ioImportError'), dom.ioImportBtn);
        return;
      }
      dom.shareDialog.close();
      leavePvpSession(true);
      stopStudyAuto();
      if (app.mode === 'study' || app.mode === 'setup') app.mode = 'ai';
      app.rule2x2 = parsed.rule2x2;
      rebuildHistoryFromState(parsed);
      saveLocalState();
      renderAll();
      showToast(t('ioImportOk'), dom.menuBtn);
    });

    // Share dialog & R053 direct share
    dom.winShareBtn.addEventListener('click', () => shareAppOrPosition(dom.winShareBtn));
    dom.shareNativeUrlBtn.addEventListener('click', () => shareAppOrPosition(dom.shareNativeUrlBtn));
    dom.shareBoardBtn.addEventListener('click', () => shareBoardPng(dom.shareBoardBtn));
    dom.shareQrBtn.addEventListener('click', () => showQrPopup(buildShareUrl(false), 'qrCaption'));
    dom.copyShareUrlBtn.addEventListener('click', () => copyText(buildShareUrl(false), dom.copyShareUrlBtn));
    dom.copyNotationBtn.addEventListener('click', () => copyText(Engine.formatNotation(currentExportState()), dom.copyNotationBtn));
    dom.shareRoomLinkBtn.addEventListener('click', () => copyText(buildShareUrl(true), dom.shareRoomLinkBtn));
    dom.shareRoomQrBtn.addEventListener('click', () => showQrPopup(buildShareUrl(true), 'qrRoomCaption'));

    // Setup pending preview click/keyboard to clear hand piece
    function handleClearSetupPending() {
      if (app.mode !== 'setup' || app.setupPending < 0) return;
      app.setupPending = -1;
      if (app.setupSelectedPiece < 0) app.setupSelectedPiece = findFirstUnusedSetupPiece();
      renderAll();
    }
    dom.pendingPreview.addEventListener('click', handleClearSetupPending);
    dom.pendingPreview.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        handleClearSetupPending();
      }
    });

    // Study controls
    dom.studySearch.addEventListener('input', renderStudyCatalog);
    dom.studyFirstBtn.addEventListener('click', () => { stopStudyAuto(); app.studyIndex = 0; renderAll(); });
    dom.studyPrevBtn.addEventListener('click', () => { stopStudyAuto(); app.studyIndex = Math.max(0, app.studyIndex - 1); renderAll(); });
    dom.studyNextBtn.addEventListener('click', () => { stopStudyAuto(); app.studyIndex = Math.min(app.studyStates.length - 1, app.studyIndex + 1); renderAll(); });
    dom.studyPlayBtn.addEventListener('click', () => {
      if (app.studyTimer) { stopStudyAuto(); return; }
      dom.studyPlayBtn.setAttribute('aria-pressed', 'true');
      dom.studyPlayLabel.textContent = t('studyPause');
      app.studyTimer = setInterval(() => {
        if (app.studyIndex >= app.studyStates.length - 1) { stopStudyAuto(); return; }
        app.studyIndex++;
        renderAll();
      }, 900);
    });
    dom.studyEvalBtn.addEventListener('click', () => { if (app.studyGuess) return; app.evalOn = !app.evalOn; renderAll(); });
    dom.studyGuessBtn.addEventListener('click', () => {
      app.studyGuess = !app.studyGuess;
      if (app.studyGuess) {
        app.evalBeforeGuess = app.evalOn;
        app.guessHintLevel = 0;
        dom.studyStatus.textContent = formatGuessStatus(t('studyGuessPrompt'));
      } else {
        app.evalOn = app.evalBeforeGuess;
        app.challengeHidden = false;
        dom.studyStatus.textContent = '';
      }
      renderAll();
    });
    dom.studyHintBtn.addEventListener('click', () => {
      if (!app.studyItem || app.studyIndex >= app.studyStates.length - 1) return;
      const expected = app.studyItem.moves[app.studyIndex];
      app.guessHintLevel = Math.min(2, app.guessHintLevel + 1);
      if (expected < 16) dom.studyStatus.textContent = t('studyHintPhaseGive');
      else {
        const sq = expected - 16;
        dom.studyStatus.textContent = t('studyHintPhasePlace', { hint: `${Engine.COLS[sq & 3]}${Engine.ROWS[sq >> 2]}` });
      }
    });
    dom.studyRevealBtn.addEventListener('click', () => {
      if (!app.studyItem || app.studyIndex >= app.studyStates.length - 1) return;
      const expected = app.studyItem.moves[app.studyIndex];
      app.challengeHidden = false;
      app.studyIndex++;
      dom.studyStatus.textContent = t('studyChallengeSolved', { move: Engine.formatActionToken(expected) });
      renderAll();
    });
    dom.studyChallengeBtn.addEventListener('click', () => {
      if (!app.studyItem || app.studyIndex >= app.studyStates.length - 1) return;
      const url = buildChallengeUrl(app.studyStates[app.studyIndex], app.studyItem.moves[app.studyIndex]);
      showQrPopup(url, 'qrCaption');
      copyText(url, dom.studyChallengeBtn);
      showToast(t('challengeCopiedToast'), dom.studyChallengeBtn);
    });
    dom.shareChallengeBtn.addEventListener('click', () => {
      if (app.mode !== 'study' || !app.studyItem || app.studyIndex >= app.studyStates.length - 1) return;
      const url = buildChallengeUrl(app.studyStates[app.studyIndex], app.studyItem.moves[app.studyIndex]);
      copyText(url, dom.shareChallengeBtn);
      showToast(t('challengeCopiedToast'), dom.shareChallengeBtn);
    });
    dom.clearMistakesBtn.addEventListener('click', () => {
      armConfirm(dom.clearMistakesBtn, 'confirmClear', () => {
        safeRemoveStorage(MISTAKES_KEY);
        renderStudyCatalog();
      });
    });
    dom.studyTakeoverBtn.addEventListener('click', () => {
      stopStudyAuto();
      const snap = { item: app.studyItem, index: app.studyIndex };
      const st = activeState();
      if (app.studyGuess) app.evalOn = app.evalBeforeGuess;
      app.studyGuess = false;
      app.challengeHidden = false;
      app.mode = 'ai';
      app.studyReturnSnap = snap;
      app.humanPlayer = st.turn;
      app.rule2x2 = st.rule2x2;
      rebuildHistoryFromState(st);
      renderAll();
    });
    dom.studyShareBtn.addEventListener('click', () => {
      dom.shareRoomBox.hidden = true;
      dom.shareDialog.showModal();
    });
    dom.studyListBtn.addEventListener('click', openStudyLibrary);
    dom.studyExitBtn.addEventListener('click', () => {
      stopStudyAuto();
      app.mode = 'ai';
      renderAll();
    });

    // Setup controls
    dom.setupToolBoard.addEventListener('click', () => { app.setupTool = 'board'; renderAll(); });
    dom.setupToolPending.addEventListener('click', () => { app.setupTool = 'pending'; renderAll(); });
    dom.setupToolRemove.addEventListener('click', () => { app.setupTool = 'remove'; renderAll(); });
    dom.setupTurnBtn.addEventListener('click', () => { app.setupTurn = Engine.opponent(app.setupTurn); renderAll(); });
    dom.setupRuleBtn.addEventListener('click', () => { app.setupRule2x2 = !app.setupRule2x2; renderAll(); });
    dom.setupShareBtn.addEventListener('click', () => {
      const st = buildSetupState();
      if (!st) { showToast(t('setupInvalid'), dom.setupShareBtn); return; }
      dom.shareRoomBox.hidden = true;
      dom.shareDialog.showModal();
    });
    dom.setupClearBtn.addEventListener('click', () => {
      const hasAny = app.setupPending >= 0 || app.setupBoard.some(v => v >= 0);
      const doClear = () => {
        app.setupBoard.fill(-1);
        app.setupPending = -1;
        app.setupSelectedPiece = 0;
        renderAll();
      };
      if (hasAny) armConfirm(dom.setupClearBtn, 'confirmClear', doClear);
      else doClear();
    });
    dom.setupCancelBtn.addEventListener('click', () => {
      if (app.setupBeforeSnap) {
        app.mode = app.setupBeforeSnap.mode === 'setup' ? 'ai' : app.setupBeforeSnap.mode;
        app.history = app.setupBeforeSnap.history;
        app.historyIndex = app.setupBeforeSnap.historyIndex;
      } else {
        app.mode = 'ai';
      }
      renderAll();
    });
    dom.setupStartBtn.addEventListener('click', () => {
      const st = buildSetupState();
      if (!st) { showToast(t('setupInvalid'), dom.setupStartBtn); return; }
      app.mode = 'ai';
      app.humanPlayer = st.turn;
      startNewGame(st);
    });

    // P2P & Local 2P dialog tabs
    function setPvpTab(tab) {
      if (isOfflineMode && tab !== 'local') {
        showToast(t('pvpOfflineDisabled'), dom.pvpTabLocal);
        tab = 'local';
      }
      dom.pvpTabCreate.setAttribute('aria-pressed', String(tab === 'create'));
      dom.pvpTabJoin.setAttribute('aria-pressed', String(tab === 'join'));
      dom.pvpTabLocal.setAttribute('aria-pressed', String(tab === 'local'));
      dom.pvpPaneCreate.hidden = tab !== 'create';
      dom.pvpPaneJoin.hidden = tab !== 'join';
      dom.pvpPaneLocal.hidden = tab !== 'local';
    }
    if (isOfflineMode) {
      dom.pvpTabCreate.disabled = true;
      dom.pvpTabJoin.disabled = true;
      dom.createRoomBtn.disabled = true;
      dom.joinRoomBtn.disabled = true;
      setPvpTab('local');
    }
    dom.pvpTabCreate.addEventListener('click', () => setPvpTab('create'));
    dom.pvpTabJoin.addEventListener('click', () => setPvpTab('join'));
    dom.pvpTabLocal.addEventListener('click', () => setPvpTab('local'));

    dom.createRoomBtn.addEventListener('click', () => {
      const code = P2P.generateRoomCode();
      startOnlineRoom('host', code);
    });
    dom.joinRoomBtn.addEventListener('click', () => {
      const code = P2P.sanitizeRoomCode(dom.roomCodeInput.value);
      if (code.length < 4) { showToast(t('pvpInvalidCode'), dom.joinRoomBtn); return; }
      startOnlineRoom('guest', code);
    });
    dom.startLocalBtn.addEventListener('click', () => {
      dom.pvpDialog.close();
      leavePvpSession(true);
      stopStudyAuto();
      app.mode = 'local';
      app.assistMode = dom.localAssistSelect.value || 'off';
      startNewGame();
    });
    dom.pvpRoomBadge.addEventListener('click', () => {
      dom.pvpSetup.hidden = !app.pvp.session ? false : true;
      dom.pvpActive.hidden = !app.pvp.session;
      dom.pvpDialog.showModal();
    });
    dom.copyLinkBtn.addEventListener('click', () => copyText(buildShareUrl(true), dom.copyLinkBtn));
    dom.resignBtn.addEventListener('click', () => {
      if (app.mode !== 'pvp' || app.pvp.spectator || !app.pvp.session) return;
      armConfirm(dom.resignBtn, 'confirmResign', () => {
        app.pvp.session.send({ type: 'resign', player: app.pvp.myPlayer });
        app.pvp.disconnectedBy = 'resign';
        app.pvp.resignedWinner = Engine.opponent(app.pvp.myPlayer);
        if (app.pvp.role === 'host') broadcastSpectatorSync();
        dom.pvpDialog.close();
        renderAll();
      });
    });
    dom.leaveRoomBtn.addEventListener('click', () => {
      dom.pvpDialog.close();
      leavePvpSession(false);
    });
    dom.pvpProposeAssistBtn.addEventListener('click', () => {
      if (!app.pvp.session || !app.pvp.session.isOpen() || app.pvp.spectator) return;
      const mode = dom.pvpActiveAssistSelect.value;
      app.pvp.session.send({ type: 'assist_req', assistMode: mode, reqId: String(Date.now()) });
      showToast(t('assistReqSent'), dom.pvpProposeAssistBtn);
    });
    dom.pvpConsentAcceptBtn.addEventListener('click', () => {
      if (app.localPendingUndo) {
        app.localPendingUndo = false;
        dom.pvpConsentBanner.hidden = true;
        app.historyIndex = Math.max(0, app.historyIndex - 1);
        renderAll();
        return;
      }
      if (app.pvp.pendingUndoReq && app.pvp.session) {
        const req = app.pvp.pendingUndoReq;
        app.pvp.pendingUndoReq = null;
        dom.pvpConsentBanner.hidden = true;
        app.pvp.session.send({ type: 'undo_res', accept: true, seq: req.seq, reqId: req.reqId });
        if (app.history.length > 1 && app.history[app.history.length - 1].ply === req.seq) {
          app.history.pop();
          app.historyIndex = app.history.length - 1;
          app.state = app.history[app.historyIndex];
          if (app.pvp.role === 'host') broadcastSpectatorSync();
          renderAll();
        }
        return;
      }
      if (!app.pvp.pendingAssistReq || !app.pvp.session) return;
      const req = app.pvp.pendingAssistReq;
      app.pvp.pendingAssistReq = null;
      app.assistMode = req.assistMode;
      dom.pvpConsentBanner.hidden = true;
      dom.pvpActiveAssistSelect.value = app.assistMode;
      app.pvp.session.send({ type: 'assist_res', accept: true, assistMode: req.assistMode, reqId: req.reqId });
      if (app.pvp.role === 'host') broadcastSpectatorSync();
      renderAll();
    });
    dom.pvpConsentDeclineBtn.addEventListener('click', () => {
      if (app.localPendingUndo) {
        app.localPendingUndo = false;
        dom.pvpConsentBanner.hidden = true;
        showToast(t('undoDeclined'));
        return;
      }
      if (app.pvp.pendingUndoReq && app.pvp.session) {
        const req = app.pvp.pendingUndoReq;
        app.pvp.pendingUndoReq = null;
        dom.pvpConsentBanner.hidden = true;
        app.pvp.session.send({ type: 'undo_res', accept: false, seq: req.seq, reqId: req.reqId });
        return;
      }
      if (!app.pvp.pendingAssistReq || !app.pvp.session) return;
      const req = app.pvp.pendingAssistReq;
      app.pvp.pendingAssistReq = null;
      dom.pvpConsentBanner.hidden = true;
      app.pvp.session.send({ type: 'assist_res', accept: false, assistMode: req.assistMode, reqId: req.reqId });
    });

    // Global error escape hatch buttons
    if (dom.errorResetBtn) {
      dom.errorResetBtn.addEventListener('click', () => {
        safeRemoveStorage(STORAGE_KEY);
        safeRemoveStorage(LANG_KEY);
        safeRemoveStorage(THEME_KEY);
        safeRemoveStorage(MISTAKES_KEY);
        history.go(0);
      });
    }
    if (dom.errorReloadBtn) {
      dom.errorReloadBtn.addEventListener('click', () => {
        history.go(0);
      });
    }

    // Global keyboard shortcut: '?' opens Help dialog when not typing
    document.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if ((event.key === '?' || (event.key === '/' && event.shiftKey)) && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        dom.helpDialog.showModal();
      }
    });
  }

  // ===== Bootstrap =====
  if (typeof RELEASE === 'string' && dom.version) {
    dom.version.textContent = RELEASE;
  }
  initStaticBoard();
  bindEvents();
  restoreInitialState();

  const savedTheme = safeGetStorage(THEME_KEY);
  if (savedTheme && (THEME_PRESETS[savedTheme] || /^custom:#[0-9a-f]{6}$/i.test(savedTheme))) {
    app.themePref = savedTheme;
  }
  const urlLang = new URLSearchParams(location.search).get('lang');
  const savedLang = safeGetStorage(LANG_KEY) || 'auto';
  applyLanguage(urlLang && messages[urlLang] ? urlLang : savedLang);
  dom.levelSelect.value = String(app.aiLevel);
  scheduleAiIfNeeded();
})();
