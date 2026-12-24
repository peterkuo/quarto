// L1-L6 Monotonic Level Calibration Gate for Quarto AI
// Criteria:
// 1. Adjacent win rate (L2 vs L1, L3 vs L2, L4 vs L3, L5 vs L4, L6 vs L5) in [65%, 92%]
//    (scoring draws as 0.5).
// 2. Tactical floor: L3-L6 immediate win & poison-piece avoidance miss rate = 0%.
// 3. Determinism: L4-L6 repeated 5x on identical positions = 100% identical.
// 4. Latency: L1-L5 P95 <= 400ms, L6 P95 <= 1000ms.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');
const AI = require('../ai.js');

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Generate diverse 4-ply opening states (both Standard and 2x2) so deterministic levels play distinct games
function buildOpenings(count, seed) {
  const rng = makeRng(seed);
  const openings = [];
  for (let i = 0; i < count; i++) {
    const rule2x2 = (i % 4) === 3;
    let st = Engine.createInitialState({ rule2x2 });
    const plies = 4 + (i % 3) * 2; // 4, 6, or 8 plies
    for (let k = 0; k < plies && !st.finished; k++) {
      const legal = Engine.getLegalActions(st);
      // Avoid handing instant mate in opening book
      const safe = st.phase === 'give'
        ? legal.filter(p => !Engine.hasImmediateWinForPiece(st, p))
        : legal.filter(a => !Engine.wouldWin(st.attrBB, st.boardMask, a - 16, st.pendingPiece, st.rule2x2));
      const pool = safe.length ? safe : legal;
      st = Engine.applyAction(st, pool[Math.floor(rng() * pool.length)]);
    }
    if (!st.finished) openings.push(st);
  }
  return openings;
}

const latencyByLevel = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };

function playMatch(startState, p1Level, p2Level, rng) {
  let st = Engine.cloneState(startState);
  while (!st.finished) {
    const lvl = st.turn === Engine.P1 ? p1Level : p2Level;
    const t0 = performance.now();
    const act = AI.chooseAction(st, lvl, rng);
    const dt = performance.now() - t0;
    latencyByLevel[lvl].push(dt);
    st = Engine.applyAction(st, act);
  }
  return st.winner; // 0 draw, 1 P1, 2 P2
}

function p95(arr) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

// 1. Adjacent pairs calibration
const openings = buildOpenings(24, 20260401);
const rng = makeRng(13579246);
const pairs = [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5]];
const pairResults = [];

for (const [hi, lo] of pairs) {
  let hiPts = 0, games = 0, wins = 0, draws = 0, losses = 0;
  for (const op of openings) {
    for (const hiIsP1 of [true, false]) {
      const w = playMatch(op, hiIsP1 ? hi : lo, hiIsP1 ? lo : hi, rng);
      games++;
      if (w === 0) { hiPts += 0.5; draws++; }
      else if ((w === 1 && hiIsP1) || (w === 2 && !hiIsP1)) { hiPts += 1; wins++; }
      else { losses++; }
    }
  }
  const rate = (hiPts / games) * 100;
  pairResults.push({ pair: `L${hi} vs L${lo}`, rate: Number(rate.toFixed(1)), wins, draws, losses, games });
  console.log(`L${hi} vs L${lo}: ${rate.toFixed(1)}% (W:${wins} D:${draws} L:${losses} / ${games})`);
}

// 2. Tactical floor: L3-L6 0% miss on 40 immediate-win & 40 poison-avoidance positions
const tactRng = makeRng(777777);
const winPositions = [];
const poisonPositions = [];
for (let tries = 0; tries < 2000 && (winPositions.length < 40 || poisonPositions.length < 40); tries++) {
  let st = Engine.createInitialState({ rule2x2: (tries & 3) === 0 });
  while (!st.finished) {
    if (st.phase === 'place' && winPositions.length < 40 && Engine.winningSquaresForPiece(st, st.pendingPiece).length > 0) {
      winPositions.push(st);
      break;
    }
    if (st.phase === 'give' && poisonPositions.length < 40) {
      const rem = Engine.getRemainingPieces(st);
      const hasPoison = rem.some(p => Engine.hasImmediateWinForPiece(st, p));
      const hasSafe = rem.some(p => !Engine.hasImmediateWinForPiece(st, p));
      if (hasPoison && hasSafe) {
        poisonPositions.push(st);
        break;
      }
    }
    const legal = Engine.getLegalActions(st);
    st = Engine.applyAction(st, legal[Math.floor(tactRng() * legal.length)]);
  }
}

for (const lvl of [3, 4, 5, 6]) {
  let winMiss = 0, poisonMiss = 0;
  for (const st of winPositions) {
    const a = AI.chooseAction(st, lvl, tactRng);
    const nx = Engine.applyAction(st, a);
    if (!nx || !nx.finished || nx.winner !== st.turn) winMiss++;
  }
  for (const st of poisonPositions) {
    const a = AI.chooseAction(st, lvl, tactRng);
    if (Engine.hasImmediateWinForPiece(st, a)) poisonMiss++;
  }
  console.log(`Tactical L${lvl}: winMiss=${winMiss}/${winPositions.length}, poisonMiss=${poisonMiss}/${poisonPositions.length}`);
  assert.equal(winMiss, 0, `L${lvl} missed immediate win`);
  assert.equal(poisonMiss, 0, `L${lvl} gave poison piece`);
}

// 3. Determinism: L4-L6 repeated 5x on 6 positions = 100% identical
for (const lvl of [4, 5, 6]) {
  for (let i = 0; i < 6; i++) {
    const st = openings[i];
    const first = AI.chooseAction(st, lvl);
    for (let r = 1; r < 5; r++) {
      assert.equal(AI.chooseAction(st, lvl), first, `L${lvl} non-deterministic on opening ${i}`);
    }
  }
}
console.log('Determinism L4-L6 (5x repeat): 100% IDENTICAL');

// 4. Latency check
for (let lvl = 1; lvl <= 6; lvl++) {
  const p = p95(latencyByLevel[lvl]);
  const limit = lvl === 6 ? 1000 : 400;
  console.log(`Latency L${lvl} P95: ${p.toFixed(2)}ms (limit ${limit}ms)`);
  assert.ok(p <= limit, `L${lvl} P95 ${p.toFixed(2)}ms exceeded ${limit}ms`);
}

// 5. Assert adjacent win rates 65%-92%
let allOk = true;
for (const r of pairResults) {
  if (r.rate < 65 || r.rate > 92) {
    console.error(`OUT OF BAND: ${r.pair} = ${r.rate}% (target 65%-92%)`);
    allOk = false;
  }
}
assert.ok(allOk, 'One or more adjacent pairs outside 65%-92% band');
console.log('CALIBRATION GATE: ALL GREEN!');
