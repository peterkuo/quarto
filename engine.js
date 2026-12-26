'use strict';

// Quarto 4x4 four-attribute game engine.
// Pure deterministic state transitions, 8x16-bit attribute bitboards,
// optional 2x2 sub-square win variant, D4 symmetry transforms,
// compact position codes, and full move-list serialization/import.
const QuartoEngine = (() => {
  const SIZE = 4;
  const CELLS = 16;
  const PIECES = 16;
  const P1 = 1;
  const P2 = 2;

  const COLS = ['a', 'b', 'c', 'd'];
  const ROWS = ['4', '3', '2', '1'];

  // Piece bit layout (0..15):
  // bit 0 (1): 0 = Light (L),  1 = Dark (D)
  // bit 1 (2): 0 = Short (S),  1 = Tall (T)
  // bit 2 (4): 0 = Round (R),  1 = Square (Q)
  // bit 3 (8): 0 = Hollow (H), 1 = Solid/Filled (F)
  const ATTR_NAMES = [
    'light', 'dark',
    'short', 'tall',
    'round', 'square',
    'hollow', 'solid'
  ];

  // Build standard 10 winning lines (4 rows, 4 cols, 2 diagonals)
  // and 9 additional 2x2 sub-square lines (total 19).
  const STANDARD_LINES = [];
  const STANDARD_MASKS = [];
  for (let r = 0; r < 4; r++) {
    const cells = [r * 4, r * 4 + 1, r * 4 + 2, r * 4 + 3];
    STANDARD_LINES.push(cells);
    STANDARD_MASKS.push((1 << cells[0]) | (1 << cells[1]) | (1 << cells[2]) | (1 << cells[3]));
  }
  for (let c = 0; c < 4; c++) {
    const cells = [c, 4 + c, 8 + c, 12 + c];
    STANDARD_LINES.push(cells);
    STANDARD_MASKS.push((1 << cells[0]) | (1 << cells[1]) | (1 << cells[2]) | (1 << cells[3]));
  }
  STANDARD_LINES.push([0, 5, 10, 15]);
  STANDARD_MASKS.push((1 << 0) | (1 << 5) | (1 << 10) | (1 << 15));
  STANDARD_LINES.push([3, 6, 9, 12]);
  STANDARD_MASKS.push((1 << 3) | (1 << 6) | (1 << 9) | (1 << 12));

  const BOX_LINES = [];
  const BOX_MASKS = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cells = [r * 4 + c, r * 4 + c + 1, (r + 1) * 4 + c, (r + 1) * 4 + c + 1];
      BOX_LINES.push(cells);
      BOX_MASKS.push((1 << cells[0]) | (1 << cells[1]) | (1 << cells[2]) | (1 << cells[3]));
    }
  }

  const ALL_LINES = STANDARD_LINES.concat(BOX_LINES);
  const ALL_MASKS = STANDARD_MASKS.concat(BOX_MASKS);

  // Precompute lines incident to each square for O(1) incremental win checks.
  const STD_LINES_BY_SQ = Array.from({ length: 16 }, (_, sq) => {
    const out = [];
    for (let i = 0; i < STANDARD_MASKS.length; i++) {
      if (STANDARD_MASKS[i] & (1 << sq)) out.push(i);
    }
    return out;
  });
  const ALL_LINES_BY_SQ = Array.from({ length: 16 }, (_, sq) => {
    const out = [];
    for (let i = 0; i < ALL_MASKS.length; i++) {
      if (ALL_MASKS[i] & (1 << sq)) out.push(i);
    }
    return out;
  });

  // D4 symmetries of 4x4 board (8 transforms).
  const D4_MAP = Array.from({ length: 8 }, (_, sym) => {
    const map = new Int8Array(16);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        let nr = r, nc = c;
        if (sym & 4) nc = 3 - nc; // horizontal flip
        const rot = sym & 3;
        for (let k = 0; k < rot; k++) {
          const tr = nr;
          nr = nc;
          nc = 3 - tr;
        }
        map[r * 4 + c] = nr * 4 + nc;
      }
    }
    return map;
  });

  function opponent(player) {
    return player === P1 ? P2 : P1;
  }

  function sqToCoord(sq) {
    if (!Number.isInteger(sq) || sq < 0 || sq >= CELLS) return '';
    return COLS[sq & 3] + ROWS[sq >> 2];
  }

  function coordToSq(coord) {
    if (typeof coord !== 'string') return -1;
    const s = coord.trim().toLowerCase();
    if (s.length !== 2) return -1;
    const c = COLS.indexOf(s[0]);
    const r = ROWS.indexOf(s[1]);
    if (c < 0 || r < 0) return -1;
    return r * 4 + c;
  }

  function pieceAttrs(p) {
    return {
      dark: Boolean(p & 1),
      tall: Boolean(p & 2),
      square: Boolean(p & 4),
      solid: Boolean(p & 8)
    };
  }

  function pieceCode(p) {
    if (!Number.isInteger(p) || p < 0 || p >= PIECES) return '----';
    return ((p & 1) ? 'D' : 'L') +
           ((p & 2) ? 'T' : 'S') +
           ((p & 4) ? 'Q' : 'R') +
           ((p & 8) ? 'F' : 'H');
  }

  function pieceHex(p) {
    if (!Number.isInteger(p) || p < 0 || p >= PIECES) return '-';
    return p.toString(16).toUpperCase();
  }

  function parsePieceToken(tok) {
    if (typeof tok !== 'string') return -1;
    const s = tok.trim().toUpperCase();
    if (/^[0-9A-F]$/.test(s)) return parseInt(s, 16);
    if (/^[LD][ST][RQ][HF]$/.test(s)) {
      return (s[0] === 'D' ? 1 : 0) |
             (s[1] === 'T' ? 2 : 0) |
             (s[2] === 'Q' ? 4 : 0) |
             (s[3] === 'F' ? 8 : 0);
    }
    return -1;
  }

  function pieceAttrIndices(p) {
    return [
      (p & 1),
      2 + ((p >> 1) & 1),
      4 + ((p >> 2) & 1),
      6 + ((p >> 3) & 1)
    ];
  }

  function computeAttrBB(board) {
    const bb = new Uint16Array(8);
    for (let sq = 0; sq < CELLS; sq++) {
      const p = board[sq];
      if (p < 0) continue;
      const bit = 1 << sq;
      bb[p & 1] |= bit;
      bb[2 + ((p >> 1) & 1)] |= bit;
      bb[4 + ((p >> 2) & 1)] |= bit;
      bb[6 + ((p >> 3) & 1)] |= bit;
    }
    return bb;
  }

  function findWinningLines(attrBB, rule2x2) {
    const masks = rule2x2 ? ALL_MASKS : STANDARD_MASKS;
    const lines = rule2x2 ? ALL_LINES : STANDARD_LINES;
    const wins = [];
    for (let li = 0; li < masks.length; li++) {
      const m = masks[li];
      const matchedAttrs = [];
      for (let a = 0; a < 8; a++) {
        if ((attrBB[a] & m) === m) matchedAttrs.push(a);
      }
      if (matchedAttrs.length) {
        wins.push({ lineIndex: li, cells: lines[li].slice(), attrs: matchedAttrs });
      }
    }
    return wins;
  }

  function checkWinAtSquare(attrBB, sq, piece, rule2x2) {
    const lineIndices = rule2x2 ? ALL_LINES_BY_SQ[sq] : STD_LINES_BY_SQ[sq];
    const masks = rule2x2 ? ALL_MASKS : STANDARD_MASKS;
    const lines = rule2x2 ? ALL_LINES : STANDARD_LINES;
    const attrs = pieceAttrIndices(piece);
    const wins = [];
    for (let i = 0; i < lineIndices.length; i++) {
      const li = lineIndices[i];
      const m = masks[li];
      const matchedAttrs = [];
      for (let k = 0; k < 4; k++) {
        const a = attrs[k];
        if ((attrBB[a] & m) === m) matchedAttrs.push(a);
      }
      if (matchedAttrs.length) {
        wins.push({ lineIndex: li, cells: lines[li].slice(), attrs: matchedAttrs });
      }
    }
    return wins;
  }

  // Fast O(1) check: does placing `piece` on `sq` win?
  function wouldWin(attrBB, boardMask, sq, piece, rule2x2) {
    if (boardMask & (1 << sq)) return false;
    const bit = 1 << sq;
    const lineIndices = rule2x2 ? ALL_LINES_BY_SQ[sq] : STD_LINES_BY_SQ[sq];
    const masks = rule2x2 ? ALL_MASKS : STANDARD_MASKS;
    const a0 = piece & 1;
    const a1 = 2 + ((piece >> 1) & 1);
    const a2 = 4 + ((piece >> 2) & 1);
    const a3 = 6 + ((piece >> 3) & 1);
    const b0 = attrBB[a0] | bit;
    const b1 = attrBB[a1] | bit;
    const b2 = attrBB[a2] | bit;
    const b3 = attrBB[a3] | bit;
    for (let i = 0; i < lineIndices.length; i++) {
      const m = masks[lineIndices[i]];
      if ((b0 & m) === m || (b1 & m) === m || (b2 & m) === m || (b3 & m) === m) return true;
    }
    return false;
  }

  // Return all empty squares where placing `piece` wins immediately.
  function winningSquaresForPiece(state, piece) {
    if (piece < 0 || piece >= PIECES) return [];
    const out = [];
    for (let sq = 0; sq < CELLS; sq++) {
      if ((state.boardMask & (1 << sq)) === 0 && wouldWin(state.attrBB, state.boardMask, sq, piece, state.rule2x2)) {
        out.push(sq);
      }
    }
    return out;
  }

  function hasImmediateWinForPiece(state, piece) {
    if (piece < 0 || piece >= PIECES) return false;
    for (let sq = 0; sq < CELLS; sq++) {
      if ((state.boardMask & (1 << sq)) === 0 && wouldWin(state.attrBB, state.boardMask, sq, piece, state.rule2x2)) {
        return true;
      }
    }
    return false;
  }

  function createInitialState(options = {}) {
    const rule2x2 = Boolean(options.rule2x2);
    return {
      board: new Int8Array(CELLS).fill(-1),
      attrBB: new Uint16Array(8),
      boardMask: 0,
      placedMask: 0,
      placedCount: 0,
      pendingPiece: -1,
      turn: P1,
      phase: 'give', // 'give' | 'place' | 'done'
      rule2x2,
      ply: 0,
      finished: false,
      winner: 0, // 0 none/draw, 1 P1, 2 P2
      winLines: [],
      lastMove: null,
      moves: [], // array of action integers: 0..15 = give(piece), 16..31 = place(sq)
      startPosition: null // null for standard initial board, or position code for custom endgame start
    };
  }

  function cloneState(state) {
    return {
      board: new Int8Array(state.board),
      attrBB: new Uint16Array(state.attrBB),
      boardMask: state.boardMask,
      placedMask: state.placedMask,
      placedCount: state.placedCount,
      pendingPiece: state.pendingPiece,
      turn: state.turn,
      phase: state.phase,
      rule2x2: state.rule2x2,
      ply: state.ply,
      finished: state.finished,
      winner: state.winner,
      winLines: state.winLines.map(w => ({ lineIndex: w.lineIndex, cells: w.cells.slice(), attrs: w.attrs.slice() })),
      lastMove: state.lastMove ? { ...state.lastMove } : null,
      moves: state.moves.slice(),
      startPosition: state.startPosition
    };
  }

  function getRemainingPieces(state) {
    const out = [];
    for (let p = 0; p < PIECES; p++) {
      if (((state.placedMask >> p) & 1) === 0 && p !== state.pendingPiece) {
        out.push(p);
      }
    }
    return out;
  }

  function getEmptySquares(state) {
    const out = [];
    for (let sq = 0; sq < CELLS; sq++) {
      if (((state.boardMask >> sq) & 1) === 0) out.push(sq);
    }
    return out;
  }

  // Legal action integers:
  // If phase === 'give': piece IDs 0..15 not on board and not pending.
  // If phase === 'place': 16 + sq for empty squares 0..15.
  function getLegalActions(state) {
    if (!state || state.finished) return [];
    if (state.phase === 'give') return getRemainingPieces(state);
    if (state.phase === 'place') {
      const out = [];
      for (let sq = 0; sq < CELLS; sq++) {
        if (((state.boardMask >> sq) & 1) === 0) out.push(16 + sq);
      }
      return out;
    }
    return [];
  }

  function isLegalAction(state, action) {
    if (!state || state.finished || !Number.isInteger(action)) return false;
    if (state.phase === 'give') {
      return action >= 0 && action < PIECES &&
             ((state.placedMask >> action) & 1) === 0 &&
             action !== state.pendingPiece;
    }
    if (state.phase === 'place') {
      const sq = action - 16;
      return sq >= 0 && sq < CELLS && ((state.boardMask >> sq) & 1) === 0 && state.pendingPiece >= 0;
    }
    return false;
  }

  function applyAction(state, action) {
    if (!isLegalAction(state, action)) return null;
    const next = cloneState(state);
    const actor = state.turn;

    if (state.phase === 'give') {
      const piece = action;
      next.pendingPiece = piece;
      next.phase = 'place';
      next.turn = opponent(actor);
      next.ply = state.ply + 1;
      next.lastMove = { type: 'give', piece, player: actor, ply: next.ply };
      next.moves.push(action);
      return next;
    }

    // phase === 'place'
    const sq = action - 16;
    const piece = state.pendingPiece;
    const bit = 1 << sq;
    next.board[sq] = piece;
    next.boardMask |= bit;
    next.placedMask |= (1 << piece);
    next.placedCount = state.placedCount + 1;
    next.pendingPiece = -1;
    next.attrBB[piece & 1] |= bit;
    next.attrBB[2 + ((piece >> 1) & 1)] |= bit;
    next.attrBB[4 + ((piece >> 2) & 1)] |= bit;
    next.attrBB[6 + ((piece >> 3) & 1)] |= bit;
    next.ply = state.ply + 1;
    next.lastMove = { type: 'place', sq, piece, player: actor, ply: next.ply };
    next.moves.push(action);

    const wins = checkWinAtSquare(next.attrBB, sq, piece, next.rule2x2);
    if (wins.length) {
      next.finished = true;
      next.winner = actor;
      next.winLines = wins;
      next.phase = 'done';
    } else if (next.placedCount === CELLS) {
      next.finished = true;
      next.winner = 0;
      next.winLines = [];
      next.phase = 'done';
    } else {
      // Same player now chooses the next piece to hand to opponent.
      next.phase = 'give';
      next.turn = actor;
    }
    return next;
  }

  function applyGive(state, piece) {
    return applyAction(state, piece);
  }

  function applyPlace(state, sq) {
    return applyAction(state, 16 + sq);
  }

  function createCustomState({ board, pendingPiece = -1, turn = P1, phase = null, rule2x2 = false }) {
    if (!board || board.length !== CELLS) return null;
    const b = new Int8Array(CELLS);
    let boardMask = 0;
    let placedMask = 0;
    let placedCount = 0;
    for (let sq = 0; sq < CELLS; sq++) {
      const p = board[sq];
      if (p === -1 || p === null || p === undefined) {
        b[sq] = -1;
      } else {
        if (!Number.isInteger(p) || p < 0 || p >= PIECES) return null;
        if ((placedMask >> p) & 1) return null; // duplicate piece
        b[sq] = p;
        boardMask |= (1 << sq);
        placedMask |= (1 << p);
        placedCount++;
      }
    }
    if (pendingPiece !== -1) {
      if (!Number.isInteger(pendingPiece) || pendingPiece < 0 || pendingPiece >= PIECES) return null;
      if ((placedMask >> pendingPiece) & 1) return null; // pending piece already on board
      if (placedCount >= CELLS) return null; // board already full
    }
    if (turn !== P1 && turn !== P2) return null;

    const attrBB = computeAttrBB(b);
    const wins = findWinningLines(attrBB, Boolean(rule2x2));
    let resolvedPhase = phase;
    if (!resolvedPhase) {
      resolvedPhase = pendingPiece >= 0 ? 'place' : 'give';
    }
    if (resolvedPhase === 'place' && pendingPiece < 0) return null;
    if (resolvedPhase === 'give' && pendingPiece >= 0) return null;

    let finished = false;
    let winner = 0;
    if (wins.length) {
      finished = true;
      winner = turn; // existing winning board
      resolvedPhase = 'done';
    } else if (placedCount === CELLS) {
      finished = true;
      winner = 0;
      resolvedPhase = 'done';
    }

    const st = {
      board: b,
      attrBB,
      boardMask,
      placedMask,
      placedCount,
      pendingPiece: finished ? -1 : pendingPiece,
      turn,
      phase: resolvedPhase,
      rule2x2: Boolean(rule2x2),
      ply: 0,
      finished,
      winner,
      winLines: wins,
      lastMove: null,
      moves: [],
      startPosition: null
    };
    st.startPosition = encodePosition(st);
    return st;
  }

  function encodePosition(state) {
    const r = state.rule2x2 ? 'B' : 'S';
    const t = String(state.turn);
    const ph = state.phase === 'place' ? 'P' : (state.phase === 'done' ? 'D' : 'G');
    const pend = pieceHex(state.pendingPiece);
    let cells = '';
    for (let sq = 0; sq < CELLS; sq++) cells += pieceHex(state.board[sq]);
    return `Q1:${r}:${t}:${ph}:${pend}:${cells}`;
  }

  function decodePosition(code) {
    if (typeof code !== 'string') return null;
    const m = /^Q1:([SB]):([12]):([GPD]):([0-9A-F-]):([0-9A-F-]{16})$/i.exec(code.trim());
    if (!m) return null;
    const rule2x2 = m[1].toUpperCase() === 'B';
    const turn = Number(m[2]);
    const phChar = m[3].toUpperCase();
    const pendingPiece = m[4] === '-' ? -1 : parseInt(m[4], 16);
    const board = new Int8Array(CELLS);
    const raw = m[5].toUpperCase();
    for (let sq = 0; sq < CELLS; sq++) {
      board[sq] = raw[sq] === '-' ? -1 : parseInt(raw[sq], 16);
    }
    const phase = phChar === 'P' ? 'place' : (phChar === 'G' ? 'give' : null);
    const st = createCustomState({ board, pendingPiece, turn, phase, rule2x2 });
    if (!st) return null;
    // Standard empty start does not need custom startPosition tag
    if (st.placedCount === 0 && st.pendingPiece === -1 && st.turn === P1 && st.phase === 'give') {
      st.startPosition = null;
    }
    return st;
  }

  function replayActions(actions, options = {}) {
    let st = options.startPosition
      ? decodePosition(options.startPosition)
      : createInitialState({ rule2x2: Boolean(options.rule2x2) });
    if (!st) return null;
    if (options.startPosition && typeof options.rule2x2 === 'boolean') {
      st.rule2x2 = options.rule2x2;
    }
    if (!Array.isArray(actions)) return null;
    for (let i = 0; i < actions.length; i++) {
      st = applyAction(st, actions[i]);
      if (!st) return null;
    }
    return st;
  }

  function undoAction(state) {
    if (!state || state.ply <= 0) return null;
    return replayActions(state.moves.slice(0, -1), {
      rule2x2: state.rule2x2,
      startPosition: state.startPosition
    });
  }

  function formatActionToken(action) {
    if (action >= 0 && action < 16) return `+${pieceCode(action)}`;
    if (action >= 16 && action < 32) return `@${sqToCoord(action - 16)}`;
    return '?';
  }

  function formatActionCompact(action) {
    if (action >= 0 && action < 16) return `G${pieceHex(action)}`;
    if (action >= 16 && action < 32) return `P${sqToCoord(action - 16)}`;
    return '';
  }

  function formatNotation(state) {
    const lines = [];
    lines.push(`[Game "Quarto"]`);
    lines.push(`[Rule "${state.rule2x2 ? '2x2' : 'Standard'}"]`);
    if (state.startPosition) lines.push(`[Start "${state.startPosition}"]`);
    lines.push(`[Position "${encodePosition(state)}"]`);
    if (state.moves.length) {
      const tokens = state.moves.map(formatActionToken);
      const chunks = [];
      for (let i = 0; i < tokens.length; i += 2) {
        const num = Math.floor(i / 2) + 1;
        chunks.push(tokens[i + 1] ? `${num}. ${tokens[i]} ${tokens[i + 1]}` : `${num}. ${tokens[i]}`);
      }
      lines.push('');
      lines.push(chunks.join('  '));
    }
    return lines.join('\n');
  }

  // Parse pasted text: supports full URL, position code Q1:..., or move list (+DTQF @b2 / G0 Pa4).
  function parseImport(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) return null;
    const text = rawText.trim();

    // 1. URL with ?pos=... / ?moves=... / ?r=1 / #...
    if (/^https?:\/\//i.test(text) || text.includes('?moves=') || text.includes('?pos=') || text.includes('#pos=')) {
      try {
        const u = new URL(text.startsWith('http') ? text : 'https://example.org/' + text.replace(/^\/+/, ''));
        const params = new URLSearchParams(u.search);
        const hashParams = new URLSearchParams(u.hash.replace(/^#/, ''));
        const pos = params.get('pos') || hashParams.get('pos');
        const movesStr = params.get('moves') || hashParams.get('moves');
        const hasRuleParam = params.has('r') || hashParams.has('r');
        const rule2x2 = hasRuleParam ? ((params.get('r') || hashParams.get('r')) === '1') : undefined;
        if (movesStr) {
          const actions = decodeMovesParam(movesStr);
          if (actions) {
            const st = replayActions(actions, { startPosition: pos || null, rule2x2 });
            if (st) return st;
          }
        }
        if (pos) {
          const st = decodePosition(pos);
          if (st) {
            if (hasRuleParam) st.rule2x2 = rule2x2;
            return st;
          }
        }
      } catch {}
    }

    // 2. Extract optional [Rule "..."] and [Start "..."] headers
    const ruleMatch = /\[Rule\s+"([^"]+)"\]/i.exec(text);
    const rule2x2 = ruleMatch ? /2x2|box|square/i.test(ruleMatch[1]) : undefined;
    const startMatch = /\[Start\s+"([^"]+)"\]/i.exec(text);
    const startPosition = startMatch ? startMatch[1].trim() : null;

    // 3. Extract move tokens (+DTQF, +A, G:A, GA, @b2, P:b2, Pb2)
    const stripped = text.replace(/\[[^\]]*\]/g, ' ');
    const moveRegex = /(?:\+([LD][ST][RQ][HF]|[0-9A-F])\b|G:?([LD][ST][RQ][HF]|[0-9A-F])\b|@([a-d][1-4])\b|P:?([a-d][1-4])\b)/gi;
    const actions = [];
    let m;
    while ((m = moveRegex.exec(stripped)) !== null) {
      if (m[1] || m[2]) {
        const p = parsePieceToken(m[1] || m[2]);
        if (p < 0) return null;
        actions.push(p);
      } else if (m[3] || m[4]) {
        const sq = coordToSq(m[3] || m[4]);
        if (sq < 0) return null;
        actions.push(16 + sq);
      }
    }
    if (actions.length) {
      const st = replayActions(actions, { startPosition, rule2x2 });
      if (st) return st;
    }

    // 4. Direct Q1:... position code anywhere in text
    const posMatch = /Q1:[SB]:[12]:[GPD]:[0-9A-F-]:[0-9A-F-]{16}/i.exec(text);
    if (posMatch) {
      const st = decodePosition(posMatch[0]);
      if (st) return st;
    }

    return null;
  }

  // Compact URL encoding for actions: 0..31 -> base32 ('0'-'9', 'a'-'v')
  const B32 = '0123456789abcdefghijklmnopqrstuv';
  function encodeMovesParam(moves) {
    let s = '';
    for (let i = 0; i < moves.length; i++) {
      const a = moves[i];
      if (!Number.isInteger(a) || a < 0 || a >= 32) return '';
      s += B32[a];
    }
    return s;
  }

  function decodeMovesParam(str) {
    if (typeof str !== 'string') return null;
    const s = str.trim().toLowerCase();
    if (!s || s.length > 32) return null;
    const out = [];
    for (let i = 0; i < s.length; i++) {
      const idx = B32.indexOf(s[i]);
      if (idx < 0) return null;
      out.push(idx);
    }
    return out;
  }

  // Transform a state by D4 symmetry index (0..7)
  function transformStateD4(state, sym) {
    const map = D4_MAP[sym & 7];
    const newBoard = new Int8Array(CELLS).fill(-1);
    for (let sq = 0; sq < CELLS; sq++) {
      if (state.board[sq] >= 0) newBoard[map[sq]] = state.board[sq];
    }
    return createCustomState({
      board: newBoard,
      pendingPiece: state.pendingPiece,
      turn: state.turn,
      phase: state.phase === 'done' ? null : state.phase,
      rule2x2: state.rule2x2
    });
  }

  function transformActionD4(action, sym) {
    if (action < 16) return action; // give(piece) is board-invariant
    return 16 + D4_MAP[sym & 7][action - 16];
  }

  return {
    SIZE,
    CELLS,
    PIECES,
    P1,
    P2,
    COLS,
    ROWS,
    ATTR_NAMES,
    STANDARD_LINES,
    STANDARD_MASKS,
    BOX_LINES,
    BOX_MASKS,
    ALL_LINES,
    ALL_MASKS,
    STD_LINES_BY_SQ,
    ALL_LINES_BY_SQ,
    D4_MAP,
    opponent,
    sqToCoord,
    coordToSq,
    pieceAttrs,
    pieceCode,
    pieceHex,
    parsePieceToken,
    pieceAttrIndices,
    computeAttrBB,
    findWinningLines,
    checkWinAtSquare,
    wouldWin,
    winningSquaresForPiece,
    hasImmediateWinForPiece,
    createInitialState,
    cloneState,
    getRemainingPieces,
    getEmptySquares,
    getLegalActions,
    isLegalAction,
    applyAction,
    applyGive,
    applyPlace,
    createCustomState,
    encodePosition,
    decodePosition,
    replayActions,
    undoAction,
    formatActionToken,
    formatActionCompact,
    formatNotation,
    parseImport,
    encodeMovesParam,
    decodeMovesParam,
    transformStateD4,
    transformActionD4
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = QuartoEngine;
}
