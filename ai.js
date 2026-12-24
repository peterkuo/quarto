'use strict';

// Quarto Bitboard + Zobrist TT + PVS + Exact Endgame Solver AI.
// Supports both Standard (10 lines) and 2x2 Box (19 lines) rules,
// 6 calibrated levels (L4-L6 100% deterministic), and opponentLevel-aware evaluation.
const QuartoAI = (() => {
  const Engine = typeof QuartoEngine !== 'undefined' ? QuartoEngine : require('./engine.js');

  const WIN_SCORE = 100000;
  const MATE_THRESHOLD = 90000;
  const INF = 200000;

  // Deterministic PRNG for Zobrist tables (Mulberry32)
  function createRng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0);
    };
  }

  const zRng = createRng(0x51554152); // 'QUAR'
  // Zobrist keys: [sq * 16 + piece]
  const Z_BOARD_LO = new Uint32Array(256);
  const Z_BOARD_HI = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    Z_BOARD_LO[i] = zRng();
    Z_BOARD_HI[i] = zRng();
  }
  // Pending piece: 0..15, plus 16 for none
  const Z_PEND_LO = new Uint32Array(17);
  const Z_PEND_HI = new Uint32Array(17);
  for (let i = 0; i < 17; i++) {
    Z_PEND_LO[i] = zRng();
    Z_PEND_HI[i] = zRng();
  }
  const Z_PHASE_LO = zRng();
  const Z_PHASE_HI = zRng();
  const Z_RULE_LO = zRng();
  const Z_RULE_HI = zRng();

  // Transposition table (2^18 entries = 262,144)
  const TT_BITS = 18;
  const TT_SIZE = 1 << TT_BITS;
  const TT_MASK = TT_SIZE - 1;
  const TT_EXACT = 1;
  const TT_LOWER = 2;
  const TT_UPPER = 3;

  const ttKeyLo = new Uint32Array(TT_SIZE);
  const ttKeyHi = new Uint32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE);
  const ttFlag = new Uint8Array(TT_SIZE);
  const ttScore = new Int32Array(TT_SIZE);
  const ttMove = new Int8Array(TT_SIZE);
  const ttGen = new Uint16Array(TT_SIZE);
  let searchGen = 1;

  function clearTT() {
    searchGen = (searchGen + 1) & 0xFFFF;
    if (searchGen === 0) {
      ttGen.fill(0);
      searchGen = 1;
    }
  }

  // Mutable fast search state (zero allocation inside recursion)
  function makeSearchCtx(state, maxNodes, exactOnlyDepth) {
    const attrBB = new Uint16Array(state.attrBB);
    let hLo = state.rule2x2 ? Z_RULE_LO : 0;
    let hHi = state.rule2x2 ? Z_RULE_HI : 0;
    for (let sq = 0; sq < 16; sq++) {
      const p = state.board[sq];
      if (p >= 0) {
        const idx = (sq << 4) | p;
        hLo ^= Z_BOARD_LO[idx];
        hHi ^= Z_BOARD_HI[idx];
      }
    }
    const pi = state.pendingPiece >= 0 ? state.pendingPiece : 16;
    hLo ^= Z_PEND_LO[pi];
    hHi ^= Z_PEND_HI[pi];
    if (state.phase === 'place') {
      hLo ^= Z_PHASE_LO;
      hHi ^= Z_PHASE_HI;
    }

    return {
      attrBB,
      boardMask: state.boardMask,
      placedMask: state.placedMask,
      placedCount: state.placedCount,
      pendingPiece: state.pendingPiece,
      phasePlace: state.phase === 'place',
      rule2x2: state.rule2x2,
      masks: state.rule2x2 ? Engine.ALL_MASKS : Engine.STANDARD_MASKS,
      linesBySq: state.rule2x2 ? Engine.ALL_LINES_BY_SQ : Engine.STD_LINES_BY_SQ,
      hLo: hLo >>> 0,
      hHi: hHi >>> 0,
      nodes: 0,
      maxNodes,
      aborted: false,
      exactOnlyDepth: exactOnlyDepth || 0
    };
  }

  function wouldWinFast(ctx, sq, piece) {
    const bit = 1 << sq;
    const lineIndices = ctx.linesBySq[sq];
    const masks = ctx.masks;
    const bb = ctx.attrBB;
    const b0 = bb[piece & 1] | bit;
    const b1 = bb[2 + ((piece >> 1) & 1)] | bit;
    const b2 = bb[4 + ((piece >> 2) & 1)] | bit;
    const b3 = bb[6 + ((piece >> 3) & 1)] | bit;
    for (let i = 0; i < lineIndices.length; i++) {
      const m = masks[lineIndices[i]];
      if ((b0 & m) === m || (b1 & m) === m || (b2 & m) === m || (b3 & m) === m) return true;
    }
    return false;
  }

  function pieceCanWinNow(ctx, piece) {
    const bm = ctx.boardMask;
    for (let sq = 0; sq < 16; sq++) {
      if ((bm & (1 << sq)) === 0 && wouldWinFast(ctx, sq, piece)) return true;
    }
    return false;
  }

  // Popcount for 16-bit integer
  const POP16 = new Uint8Array(65536);
  for (let i = 1; i < 65536; i++) POP16[i] = POP16[i >> 1] + (i & 1);

  // Fast static heuristic evaluation from perspective of current side to move.
  function evaluateLeaf(ctx, ply) {
    const bb = ctx.attrBB;
    const masks = ctx.masks;
    const bm = ctx.boardMask;
    const used = ctx.placedMask | (ctx.pendingPiece >= 0 ? (1 << ctx.pendingPiece) : 0);

    if (ctx.phasePlace) {
      // Can we win immediately with pendingPiece?
      if (pieceCanWinNow(ctx, ctx.pendingPiece)) {
        return WIN_SCORE - ply;
      }
    }

    // Count remaining safe pieces vs poison pieces and 3-in-a-row threats.
    let safeCount = 0;
    let totalRem = 0;
    let poisonCount = 0;
    for (let p = 0; p < 16; p++) {
      if ((used >> p) & 1) continue;
      totalRem++;
      if (pieceCanWinNow(ctx, p)) poisonCount++;
      else safeCount++;
    }

    if (!ctx.phasePlace) {
      // Current player must give a piece
      if (totalRem > 0 && safeCount === 0) {
        return -(WIN_SCORE - (ply + 1));
      }
    }

    // Count live 3-in-a-row and 2-in-a-row attribute lines
    let threats3 = 0;
    let threats2 = 0;
    // Track which attribute bits still exist among remaining pieces
    let remAttrMask = 0;
    for (let p = 0; p < 16; p++) {
      if ((used >> p) & 1) continue;
      remAttrMask |= (1 << (p & 1)) |
                     (1 << (2 + ((p >> 1) & 1))) |
                     (1 << (4 + ((p >> 2) & 1))) |
                     (1 << (6 + ((p >> 3) & 1)));
    }

    for (let i = 0; i < masks.length; i++) {
      const m = masks[i];
      const occ = POP16[bm & m];
      if (occ < 2 || occ === 4) continue;
      for (let a = 0; a < 8; a++) {
        if (((remAttrMask >> a) & 1) === 0) continue;
        const cnt = POP16[bb[a] & m];
        if (cnt === occ) {
          if (occ === 3) threats3++;
          else threats2++;
        }
      }
    }

    // Zero-centered strategic evaluation:
    // On an empty or symmetric quiet board, score is 0 (~50% vs L6).
    let score = 0;
    const poisonRatio = totalRem > 0 ? (poisonCount / totalRem) : 0;
    if (!ctx.phasePlace) {
      score -= Math.round(poisonRatio * 120);
      if (safeCount === 1) score -= 55;
      else if (safeCount === 2) score += 12;
      score -= threats3 * 22;
      score += threats2 * 2;
      if (safeCount <= 5 && (safeCount & 1) === 1) score += 26;
    } else {
      score += Math.round(poisonRatio * 55);
      score += threats3 * 18 + threats2 * 3;
      if (totalRem > 0 && safeCount === 0) score -= 110;
    }
    return score;
  }

  // Center squares preferred for move ordering (more incident lines, especially in 2x2)
  const SQ_ORDER_STD = [0, 5, 10, 15, 3, 6, 9, 12, 1, 2, 4, 7, 8, 11, 13, 14];
  const SQ_ORDER_BOX = [5, 6, 9, 10, 1, 2, 4, 7, 8, 11, 13, 14, 0, 3, 12, 15];

  function search(ctx, depth, alpha, beta, ply) {
    if (ctx.aborted) return 0;
    ctx.nodes++;
    if ((ctx.nodes & 1023) === 0 && ctx.nodes >= ctx.maxNodes) {
      ctx.aborted = true;
      return 0;
    }

    // Terminal draw check (board full)
    if (ctx.placedCount === 16) return 0;

    // Transposition Table lookup
    const ttIdx = ctx.hLo & TT_MASK;
    let ttBest = -1;
    if (ttGen[ttIdx] === searchGen && ttKeyLo[ttIdx] === ctx.hLo && ttKeyHi[ttIdx] === ctx.hHi) {
      ttBest = ttMove[ttIdx];
      if (ttDepth[ttIdx] >= depth) {
        let s = ttScore[ttIdx];
        if (s > MATE_THRESHOLD) s -= ply;
        else if (s < -MATE_THRESHOLD) s += ply;
        const fl = ttFlag[ttIdx];
        if (fl === TT_EXACT) return s;
        if (fl === TT_LOWER && s >= beta) return s;
        if (fl === TT_UPPER && s <= alpha) return s;
      }
    }

    if (depth <= 0) {
      return evaluateLeaf(ctx, ply);
    }

    const origAlpha = alpha;
    let bestScore = -INF;
    let bestMove = -1;

    if (ctx.phasePlace) {
      // Phase: PLACE pendingPiece onto an empty square.
      const piece = ctx.pendingPiece;
      const bm = ctx.boardMask;

      // 1. Immediate win check first (O(1) per empty square)
      for (let sq = 0; sq < 16; sq++) {
        if ((bm & (1 << sq)) === 0 && wouldWinFast(ctx, sq, piece)) {
          const winVal = WIN_SCORE - ply;
          ttKeyLo[ttIdx] = ctx.hLo;
          ttKeyHi[ttIdx] = ctx.hHi;
          ttDepth[ttIdx] = depth;
          ttFlag[ttIdx] = TT_EXACT;
          ttScore[ttIdx] = WIN_SCORE;
          ttMove[ttIdx] = 16 + sq;
          ttGen[ttIdx] = searchGen;
          return winVal;
        }
      }

      // If this is the 16th piece and didn't win, it's an immediate draw!
      if (ctx.placedCount === 15) {
        return 0;
      }

      // Order empty squares: TT best first, then positional order
      const order = ctx.rule2x2 ? SQ_ORDER_BOX : SQ_ORDER_STD;
      const a0 = piece & 1;
      const a1 = 2 + ((piece >> 1) & 1);
      const a2 = 4 + ((piece >> 2) & 1);
      const a3 = 6 + ((piece >> 3) & 1);
      const prevHLo = ctx.hLo;
      const prevHHi = ctx.hHi;

      // Prepare hash delta for removing pendingPiece & flipping phase to 'give'
      const baseHLo = (prevHLo ^ Z_PEND_LO[piece] ^ Z_PEND_LO[16] ^ Z_PHASE_LO) >>> 0;
      const baseHHi = (prevHHi ^ Z_PEND_HI[piece] ^ Z_PEND_HI[16] ^ Z_PHASE_HI) >>> 0;

      const trySquare = (sq) => {
        const bit = 1 << sq;
        const bIdx = (sq << 4) | piece;
        // Apply place
        ctx.boardMask |= bit;
        ctx.placedMask |= (1 << piece);
        ctx.placedCount++;
        ctx.pendingPiece = -1;
        ctx.phasePlace = false;
        ctx.attrBB[a0] |= bit;
        ctx.attrBB[a1] |= bit;
        ctx.attrBB[a2] |= bit;
        ctx.attrBB[a3] |= bit;
        ctx.hLo = (baseHLo ^ Z_BOARD_LO[bIdx]) >>> 0;
        ctx.hHi = (baseHHi ^ Z_BOARD_HI[bIdx]) >>> 0;

        // Same player continues to 'give' phase -> NO negation!
        const score = search(ctx, depth - 1, alpha, beta, ply + 1);

        // Unapply place
        ctx.boardMask ^= bit;
        ctx.placedMask ^= (1 << piece);
        ctx.placedCount--;
        ctx.pendingPiece = piece;
        ctx.phasePlace = true;
        ctx.attrBB[a0] ^= bit;
        ctx.attrBB[a1] ^= bit;
        ctx.attrBB[a2] ^= bit;
        ctx.attrBB[a3] ^= bit;
        ctx.hLo = prevHLo;
        ctx.hHi = prevHHi;

        return score;
      };

      let triedTT = -1;
      if (ttBest >= 16 && ttBest < 32) {
        const sq = ttBest - 16;
        if ((bm & (1 << sq)) === 0) {
          triedTT = sq;
          const sc = trySquare(sq);
          if (ctx.aborted) return 0;
          bestScore = sc;
          bestMove = 16 + sq;
          if (sc > alpha) alpha = sc;
          if (alpha >= beta) {
            storeTT(ttIdx, ctx, depth, bestScore, bestMove, origAlpha, beta, ply);
            return bestScore;
          }
        }
      }

      for (let i = 0; i < 16; i++) {
        const sq = order[i];
        if (sq === triedTT || (bm & (1 << sq)) !== 0) continue;
        const sc = trySquare(sq);
        if (ctx.aborted) return 0;
        if (sc > bestScore) {
          bestScore = sc;
          bestMove = 16 + sq;
        }
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) break;
      }

      storeTT(ttIdx, ctx, depth, bestScore, bestMove, origAlpha, beta, ply);
      return bestScore;
    } else {
      // Phase: GIVE a remaining piece to the opponent.
      const used = ctx.placedMask;
      const safe = [];
      let firstPoison = -1;

      for (let p = 0; p < 16; p++) {
        if ((used >> p) & 1) continue;
        if (pieceCanWinNow(ctx, p)) {
          if (firstPoison < 0) firstPoison = p;
        } else {
          safe.push(p);
        }
      }

      // If NO safe piece exists, we are forced to give a winning piece -> immediate loss!
      if (safe.length === 0) {
        const loseVal = -(WIN_SCORE - (ply + 1));
        ttKeyLo[ttIdx] = ctx.hLo;
        ttKeyHi[ttIdx] = ctx.hHi;
        ttDepth[ttIdx] = depth;
        ttFlag[ttIdx] = TT_EXACT;
        ttScore[ttIdx] = -(WIN_SCORE - 1);
        ttMove[ttIdx] = firstPoison;
        ttGen[ttIdx] = searchGen;
        return loseVal;
      }

      // Move TT best to front of safe list
      if (ttBest >= 0 && ttBest < 16) {
        const idx = safe.indexOf(ttBest);
        if (idx > 0) {
          safe[idx] = safe[0];
          safe[0] = ttBest;
        }
      }

      const prevHLo = ctx.hLo;
      const prevHHi = ctx.hHi;
      const baseHLo = (prevHLo ^ Z_PEND_LO[16] ^ Z_PHASE_LO) >>> 0;
      const baseHHi = (prevHHi ^ Z_PEND_HI[16] ^ Z_PHASE_HI) >>> 0;

      for (let i = 0; i < safe.length; i++) {
        const p = safe[i];
        ctx.pendingPiece = p;
        ctx.phasePlace = true;
        ctx.hLo = (baseHLo ^ Z_PEND_LO[p]) >>> 0;
        ctx.hHi = (baseHHi ^ Z_PEND_HI[p]) >>> 0;

        // Opponent now moves -> NEGATE with PVS!
        let sc;
        if (i === 0) {
          sc = -search(ctx, depth - 1, -beta, -alpha, ply + 1);
        } else {
          sc = -search(ctx, depth - 1, -alpha - 1, -alpha, ply + 1);
          if (!ctx.aborted && sc > alpha && sc < beta) {
            sc = -search(ctx, depth - 1, -beta, -alpha, ply + 1);
          }
        }

        ctx.pendingPiece = -1;
        ctx.phasePlace = false;
        ctx.hLo = prevHLo;
        ctx.hHi = prevHHi;

        if (ctx.aborted) return 0;
        if (sc > bestScore) {
          bestScore = sc;
          bestMove = p;
        }
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) break;
      }

      storeTT(ttIdx, ctx, depth, bestScore, bestMove, origAlpha, beta, ply);
      return bestScore;
    }
  }

  function storeTT(ttIdx, ctx, depth, score, move, origAlpha, beta, ply) {
    let flag = TT_EXACT;
    if (score <= origAlpha) flag = TT_UPPER;
    else if (score >= beta) flag = TT_LOWER;
    let stored = score;
    if (stored > MATE_THRESHOLD) stored += ply;
    else if (stored < -MATE_THRESHOLD) stored -= ply;
    ttKeyLo[ttIdx] = ctx.hLo;
    ttKeyHi[ttIdx] = ctx.hHi;
    ttDepth[ttIdx] = depth;
    ttFlag[ttIdx] = flag;
    ttScore[ttIdx] = stored;
    ttMove[ttIdx] = move;
    ttGen[ttIdx] = searchGen;
  }

  // Root search returning scored legal moves
  function searchRoot(state, opts = {}) {
    const legal = Engine.getLegalActions(state);
    if (!legal.length) return { bestAction: -1, score: 0, depth: 0, nodes: 0, exact: false, candidates: [] };

    const remPlies = (16 - state.placedCount) * 2 - (state.phase === 'place' ? 1 : 0);
    const maxDepth = Math.min(opts.maxDepth || 6, Math.max(1, remPlies));
    const maxNodes = opts.maxNodes || 120000;

    // Opening symmetry shortcut for ply 0 (empty board, give phase):
    // All 16 pieces are mathematically isomorphic by attribute-bit relabeling!
    if (state.placedCount === 0 && state.phase === 'give' && !opts.allCandidates) {
      return {
        bestAction: 0,
        score: 0,
        depth: maxDepth,
        nodes: 1,
        exact: false,
        candidates: legal.map(a => ({ action: a, score: 0, exact: false }))
      };
    }

    // Immediate win check in place phase
    if (state.phase === 'place') {
      const winSqs = Engine.winningSquaresForPiece(state, state.pendingPiece);
      if (winSqs.length && !opts.allCandidates) {
        const bestAction = 16 + winSqs[0];
        return {
          bestAction,
          score: WIN_SCORE,
          depth: 1,
          nodes: 1,
          exact: true,
          candidates: legal.map(a => ({
            action: a,
            score: winSqs.includes(a - 16) ? WIN_SCORE : -100,
            exact: winSqs.includes(a - 16)
          }))
        };
      }
    }

    clearTT();
    const ctx = makeSearchCtx(state, maxNodes);

    // Filter safe actions for give phase (keep poison pieces scored at -(WIN_SCORE-1))
    let searchActions = legal.slice();
    const poisonSet = new Set();
    if (state.phase === 'give') {
      const safe = [];
      for (const p of legal) {
        if (Engine.hasImmediateWinForPiece(state, p)) poisonSet.add(p);
        else safe.push(p);
      }
      if (safe.length === 0) {
        // Every piece loses immediately
        return {
          bestAction: legal[0],
          score: -(WIN_SCORE - 1),
          depth: 1,
          nodes: legal.length,
          exact: true,
          candidates: legal.map(a => ({ action: a, score: -(WIN_SCORE - 1), exact: true }))
        };
      }
      searchActions = safe;
    }

    let bestAction = searchActions[0];
    let bestScore = -INF;
    let completedDepth = 0;
    let lastScores = new Map();

    // Iterative deepening
    for (let d = 1; d <= maxDepth; d++) {
      let curBest = searchActions[0];
      let curBestScore = -INF;
      const iterScores = new Map();
      let alpha = opts.allCandidates ? -INF : -INF;
      const beta = INF;

      // Order root actions: previous best first
      if (d > 1) {
        searchActions.sort((a, b) => (lastScores.get(b) ?? -INF) - (lastScores.get(a) ?? -INF));
      }

      for (let i = 0; i < searchActions.length; i++) {
        const act = searchActions[i];
        let sc;

        if (state.phase === 'place') {
          const sq = act - 16;
          const piece = state.pendingPiece;
          if (wouldWinFast(ctx, sq, piece)) {
            sc = WIN_SCORE;
          } else if (state.placedCount === 15) {
            sc = 0;
          } else {
            const bit = 1 << sq;
            const a0 = piece & 1;
            const a1 = 2 + ((piece >> 1) & 1);
            const a2 = 4 + ((piece >> 2) & 1);
            const a3 = 6 + ((piece >> 3) & 1);
            const bIdx = (sq << 4) | piece;
            const prevHLo = ctx.hLo;
            const prevHHi = ctx.hHi;

            ctx.boardMask |= bit;
            ctx.placedMask |= (1 << piece);
            ctx.placedCount++;
            ctx.pendingPiece = -1;
            ctx.phasePlace = false;
            ctx.attrBB[a0] |= bit;
            ctx.attrBB[a1] |= bit;
            ctx.attrBB[a2] |= bit;
            ctx.attrBB[a3] |= bit;
            ctx.hLo = (prevHLo ^ Z_PEND_LO[piece] ^ Z_PEND_LO[16] ^ Z_PHASE_LO ^ Z_BOARD_LO[bIdx]) >>> 0;
            ctx.hHi = (prevHHi ^ Z_PEND_HI[piece] ^ Z_PEND_HI[16] ^ Z_PHASE_HI ^ Z_BOARD_HI[bIdx]) >>> 0;

            sc = search(ctx, d - 1, opts.allCandidates ? -INF : alpha, beta, 1);

            ctx.boardMask ^= bit;
            ctx.placedMask ^= (1 << piece);
            ctx.placedCount--;
            ctx.pendingPiece = piece;
            ctx.phasePlace = true;
            ctx.attrBB[a0] ^= bit;
            ctx.attrBB[a1] ^= bit;
            ctx.attrBB[a2] ^= bit;
            ctx.attrBB[a3] ^= bit;
            ctx.hLo = prevHLo;
            ctx.hHi = prevHHi;
          }
        } else {
          // phase === 'give'
          const p = act;
          const prevHLo = ctx.hLo;
          const prevHHi = ctx.hHi;

          ctx.pendingPiece = p;
          ctx.phasePlace = true;
          ctx.hLo = (prevHLo ^ Z_PEND_LO[16] ^ Z_PEND_LO[p] ^ Z_PHASE_LO) >>> 0;
          ctx.hHi = (prevHHi ^ Z_PEND_HI[16] ^ Z_PEND_HI[p] ^ Z_PHASE_HI) >>> 0;

          if (opts.allCandidates || i === 0) {
            sc = -search(ctx, d - 1, -beta, opts.allCandidates ? INF : -alpha, 1);
          } else {
            sc = -search(ctx, d - 1, -alpha - 1, -alpha, 1);
            if (!ctx.aborted && sc > alpha && sc < beta) {
              sc = -search(ctx, d - 1, -beta, -alpha, 1);
            }
          }

          ctx.pendingPiece = -1;
          ctx.phasePlace = false;
          ctx.hLo = prevHLo;
          ctx.hHi = prevHHi;
        }

        if (ctx.aborted) break;
        iterScores.set(act, sc);
        if (sc > curBestScore) {
          curBestScore = sc;
          curBest = act;
        }
        if (!opts.allCandidates && sc > alpha) alpha = sc;
      }

      if (ctx.aborted) break;
      bestAction = curBest;
      bestScore = curBestScore;
      completedDepth = d;
      lastScores = iterScores;

      // Early exit if forced win/loss found (unless evaluating all candidates)
      if (!opts.allCandidates && Math.abs(bestScore) >= MATE_THRESHOLD) break;
      // Early exit if full game tree solved to terminal leaves
      if (d >= remPlies) break;
    }

    const isExact = (completedDepth >= remPlies) || Math.abs(bestScore) >= MATE_THRESHOLD;

    // Build full candidate list
    const candidates = [];
    for (const a of legal) {
      if (poisonSet.has(a)) {
        candidates.push({ action: a, score: -(WIN_SCORE - 1), exact: true });
      } else {
        const sc = lastScores.has(a) ? lastScores.get(a) : bestScore - 100;
        candidates.push({
          action: a,
          score: sc,
          exact: (completedDepth >= remPlies) || Math.abs(sc) >= MATE_THRESHOLD
        });
      }
    }
    candidates.sort((a, b) => b.score - a.score);

    return {
      bestAction,
      score: bestScore,
      depth: completedDepth,
      nodes: ctx.nodes,
      exact: isExact,
      candidates
    };
  }

  // Calibrated 6-level configuration (L4-L6 100% deterministic, zero random jitter).
  const LEVEL_CONFIG = {
    1: { maxDepth: 1, maxNodes: 800, winChance: 0.45, safeChance: 0.50, noise: 260, deterministic: false },
    2: { maxDepth: 2, maxNodes: 3500, winChance: 0.80, safeChance: 0.78, noise: 120, deterministic: false },
    3: { maxDepth: 2, maxNodes: 8000, winChance: 1.0, safeChance: 1.0, noise: 68, deterministic: false },
    4: { maxDepth: 4, maxNodes: 25000, winChance: 1.0, safeChance: 1.0, noise: 0, deterministic: true },
    5: { maxDepth: 6, maxNodes: 80000, winChance: 1.0, safeChance: 1.0, noise: 0, deterministic: true },
    6: { maxDepth: 16, maxNodes: 280000, winChance: 1.0, safeChance: 1.0, noise: 0, deterministic: true }
  };

  // Opponent-level Elo offset model for vs-AI win probability display.
  // Preserves strongest engine move ranking & never masks forced blunders.
  const OPP_MODEL = {
    1: { offset: 260, scale: 160 },
    2: { offset: 175, scale: 155 },
    3: { offset: 105, scale: 150 },
    4: { offset: 55, scale: 145 },
    5: { offset: 20, scale: 145 },
    6: { offset: 0, scale: 140 }
  };

  function chooseAction(state, level = 4, rng = Math.random) {
    const lvl = Math.max(1, Math.min(6, Number(level) || 4));
    const cfg = LEVEL_CONFIG[lvl];
    const legal = Engine.getLegalActions(state);
    if (!legal.length) return -1;
    if (legal.length === 1) return legal[0];

    // Controlled tactical miss for L1 & L2 ONLY; L3-L6 are 100% tactically sound!
    if (state.phase === 'place') {
      const winSqs = Engine.winningSquaresForPiece(state, state.pendingPiece);
      if (winSqs.length) {
        if (cfg.deterministic || rng() < cfg.winChance) {
          return 16 + winSqs[0];
        }
        // Intentionally miss immediate win (L1/L2 only)
        const nonWin = legal.filter(a => !winSqs.includes(a - 16));
        if (nonWin.length) return nonWin[Math.floor(rng() * nonWin.length)];
      }
    } else if (state.phase === 'give') {
      const safe = [];
      const poison = [];
      for (const p of legal) {
        if (Engine.hasImmediateWinForPiece(state, p)) poison.push(p);
        else safe.push(p);
      }
      if (safe.length === 0) return legal[0];
      if (!cfg.deterministic && poison.length > 0 && rng() >= cfg.safeChance) {
        // Controlled poison-piece blunder (L1/L2 only)
        return poison[Math.floor(rng() * poison.length)];
      }
    }

    // Opening variety for L1-L3 on empty board
    if (state.placedCount === 0 && state.phase === 'give' && !cfg.deterministic) {
      return legal[Math.floor(rng() * legal.length)];
    }

    // Exact endgame boost for L5/L6
    let depth = cfg.maxDepth;
    if (lvl >= 5 && state.placedCount >= 9) {
      depth = Math.max(depth, (16 - state.placedCount) * 2);
    }

    const res = searchRoot(state, {
      maxDepth: depth,
      maxNodes: cfg.maxNodes,
      allCandidates: !cfg.deterministic
    });

    if (cfg.deterministic || cfg.noise <= 0) {
      return res.bestAction;
    }

    // For L1-L3, filter to safe actions if give phase and cfg.safeChance === 1.0
    let pool = res.candidates;
    if (state.phase === 'give' && cfg.safeChance >= 1.0) {
      const safePool = pool.filter(c => c.score > -(MATE_THRESHOLD));
      if (safePool.length) pool = safePool;
    }

    // Add bounded noise to candidate scores
    let bestAct = pool[0].action;
    let bestVal = -INF;
    for (let i = 0; i < pool.length; i++) {
      const jitter = (rng() - 0.5) * 2 * cfg.noise;
      const val = pool[i].score + jitter;
      if (val > bestVal) {
        bestVal = val;
        bestAct = pool[i].action;
      }
    }
    return bestAct;
  }

  function scoreToWinProb(score, exact, opponentLevel) {
    // Forced win / loss always overrides opponentLevel offset (never mask blunders!)
    if (score >= MATE_THRESHOLD) return 99.5;
    if (score <= -MATE_THRESHOLD) return 0.5;
    if (exact && score === 0) {
      // Exact theoretical draw; against weaker opponents player still has practical edge
      const m = OPP_MODEL[opponentLevel] || OPP_MODEL[6];
      if (!opponentLevel || opponentLevel >= 6) return 50;
      const z = m.offset / m.scale;
      return Math.round((100 / (1 + Math.exp(-z))) * 10) / 10;
    }
    const m = OPP_MODEL[opponentLevel] || OPP_MODEL[6];
    const adj = score + (opponentLevel && opponentLevel < 6 ? m.offset : 0);
    const prob = 100 / (1 + Math.exp(-adj / m.scale));
    return Math.max(1, Math.min(99, Math.round(prob * 10) / 10));
  }

  const EVAL_STRENGTH = {
    fast: { maxDepth: 6, maxNodes: 60000 },
    deep: { maxDepth: 12, maxNodes: 200000 },
    ultra: { maxDepth: 16, maxNodes: 450000 }
  };

  function evaluatePosition(state, options = {}) {
    if (!state || state.finished) {
      return {
        bestAction: -1,
        score: 0,
        winProb: state?.winner ? 100 : 50,
        depth: 0,
        nodes: 0,
        exact: true,
        exactOutcome: state?.winner ? 'win' : 'draw',
        pliesToEnd: 0,
        candidates: []
      };
    }

    const strength = EVAL_STRENGTH[options.strength] || EVAL_STRENGTH.deep;
    const oppLevel = Number(options.opponentLevel) || 6;

    const res = searchRoot(state, {
      maxDepth: strength.maxDepth,
      maxNodes: strength.maxNodes,
      allCandidates: true
    });

    let exactOutcome = null;
    let pliesToEnd = null;
    if (res.score >= MATE_THRESHOLD) {
      exactOutcome = 'win';
      pliesToEnd = Math.max(1, WIN_SCORE - res.score);
    } else if (res.score <= -MATE_THRESHOLD) {
      exactOutcome = 'loss';
      pliesToEnd = Math.max(1, WIN_SCORE + res.score);
    } else if (res.exact) {
      exactOutcome = 'draw';
      pliesToEnd = (16 - state.placedCount) * 2 - (state.phase === 'place' ? 1 : 0);
    }

    const winProb = scoreToWinProb(res.score, res.exact, oppLevel);

    return {
      bestAction: res.bestAction,
      score: res.score,
      winProb,
      depth: res.depth,
      nodes: res.nodes,
      exact: res.exact,
      exactOutcome,
      pliesToEnd,
      candidates: res.candidates.map(c => ({
        action: c.action,
        score: c.score,
        exact: c.exact,
        winProb: scoreToWinProb(c.score, c.exact, oppLevel)
      }))
    };
  }

  return {
    WIN_SCORE,
    MATE_THRESHOLD,
    LEVEL_CONFIG,
    OPP_MODEL,
    chooseAction,
    evaluatePosition,
    searchRoot,
    clearTT
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = QuartoAI;
}
