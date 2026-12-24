// Gate 4: Isolated Targeted Mutation Testing (12 P0/P1 Mutants, target 100% KILLED)
// Runs completely in an isolated temp directory; never modifies production files.
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const projectRoot = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1');

const MUTANTS = [
  {
    id: 'M01',
    file: 'engine.js',
    desc: 'Break anti-diagonal winning line mask',
    target: 'STANDARD_LINES.push([3, 6, 9, 12]);',
    replace: 'STANDARD_LINES.push([3, 6, 9, 11]);'
  },
  {
    id: 'M02',
    file: 'engine.js',
    desc: 'Omit 2x2 sub-square masks from ALL_MASKS',
    target: 'const ALL_MASKS = STANDARD_MASKS.concat(BOX_MASKS);',
    replace: 'const ALL_MASKS = STANDARD_MASKS.slice();'
  },
  {
    id: 'M03',
    file: 'engine.js',
    desc: 'Ignore solid/hollow attribute bit 3 in wouldWin',
    target: 'if ((b0 & m) === m || (b1 & m) === m || (b2 & m) === m || (b3 & m) === m) return true;',
    replace: 'if ((b0 & m) === m || (b1 & m) === m || (b2 & m) === m) return true;'
  },
  {
    id: 'M04',
    file: 'engine.js',
    desc: 'Do not flip turn on give phase',
    target: 'next.turn = opponent(actor);',
    replace: 'next.turn = actor;'
  },
  {
    id: 'M05',
    file: 'engine.js',
    desc: 'Flip turn wrongly after place phase instead of keeping same player',
    target: 'next.phase = \'give\';\n      next.turn = actor;',
    replace: 'next.phase = \'give\';\n      next.turn = opponent(actor);'
  },
  {
    id: 'M06',
    file: 'engine.js',
    desc: 'Allow placing onto already occupied square',
    target: 'return sq >= 0 && sq < CELLS && ((state.boardMask >> sq) & 1) === 0 && state.pendingPiece >= 0;',
    replace: 'return sq >= 0 && sq < CELLS && state.pendingPiece >= 0;'
  },
  {
    id: 'M07',
    file: 'engine.js',
    desc: 'Allow giving already placed piece',
    target: '((state.placedMask >> action) & 1) === 0 &&',
    replace: 'true &&'
  },
  {
    id: 'M08',
    file: 'engine.js',
    desc: 'Do not mark draw when 16th piece placed',
    target: '} else if (next.placedCount === CELLS) {',
    replace: '} else if (next.placedCount === CELLS + 1) {'
  },
  {
    id: 'M09',
    file: 'ai.js',
    desc: 'Disable immediate win capture in chooseAction',
    target: 'if (cfg.deterministic || rng() < cfg.winChance) {\n          return 16 + winSqs[0];',
    replace: 'if (false) {\n          return 16 + winSqs[0];'
  },
  {
    id: 'M10',
    file: 'ai.js',
    desc: 'Invert minimax negation sign on give phase',
    target: 'if (i === 0) {\n          sc = -search(ctx, depth - 1, -beta, -alpha, ply + 1);',
    replace: 'if (i === 0) {\n          sc = search(ctx, depth - 1, -beta, -alpha, ply + 1);'
  },
  {
    id: 'M11',
    file: 'pvp.js',
    desc: 'Allow spectators to send game actions',
    target: "if (ctx && ctx.fromSpectator) {\n      return { ok: false, reason: 'spectatorReadOnly' };",
    replace: "if (false) {\n      return { ok: false, reason: 'spectatorReadOnly' };"
  },
  {
    id: 'M12',
    file: 'pvp.js',
    desc: 'Bypass sequence number check on P2P action',
    target: "if (!Number.isInteger(packet.seq) || packet.seq !== state.ply) {",
    replace: "if (false) {"
  }
];

const workDir = mkdtempSync(join(tmpdir(), 'quarto-mut-'));
let killed = 0;

try {
  cpSync(join(projectRoot, 'engine.js'), join(workDir, 'engine.js'));
  cpSync(join(projectRoot, 'ai.js'), join(workDir, 'ai.js'));
  cpSync(join(projectRoot, 'classics.js'), join(workDir, 'classics.js'));
  cpSync(join(projectRoot, 'pvp.js'), join(workDir, 'pvp.js'));
  cpSync(join(projectRoot, 'tools', 'audit-quarto.mjs'), join(workDir, 'tools', 'audit-quarto.mjs'), { recursive: true });

  for (const m of MUTANTS) {
    const filePath = join(workDir, m.file);
    const original = readFileSync(filePath, 'utf8').replaceAll('\r\n', '\n');
    assert.ok(original.includes(m.target), `Mutant ${m.id} target not found in ${m.file}`);
    writeFileSync(filePath, original.replace(m.target, m.replace));

    const res = spawnSync(process.execPath, [join(workDir, 'tools', 'audit-quarto.mjs')], {
      encoding: 'utf8',
      timeout: 20000
    });
    writeFileSync(filePath, original); // restore immediately

    if (res.status !== 0) {
      killed++;
      console.log(`KILLED ${m.id}: ${m.desc}`);
    } else {
      console.error(`SURVIVED ${m.id}: ${m.desc}`);
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

console.log(`GATE 4 SUMMARY: ${killed}/${MUTANTS.length} mutants KILLED (${Math.round((killed / MUTANTS.length) * 100)}%)`);
assert.equal(killed, MUTANTS.length, 'Mutation score must be 100%');
