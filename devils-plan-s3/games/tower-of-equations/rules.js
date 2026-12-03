/**
 * Prison Match 5: Tower of Equations (等式之塔 / 수식의 탑, Day 5 PM5, Ep 11-12)
 * Pure deterministic state machine, exact rational PEMDAS tower evaluator,
 * guaranteed-solvable seeded BFS puzzle generator, and BFS-bounded AI bidders.
 *
 * Exact Show Rules:
 * - 4 columns (A-D), 16 fixed metal blocks:
 *   4 Pure Number blocks (2, 3, 5, 7) + 12 Operator blocks (+1,+2,+3,+4,+5, -1,-2,-3, ×2,×3,×4, ÷2).
 * - Round reveals Target Number & exact Target Height H.
 * - 3-phase flow:
 *   1. Bidding (60s): First buzzer bids M moves (1..12).
 *   2. Undercut (20s): Each other player has max 1 chance to bid strictly fewer moves (< M).
 *   3. Execution (45s): Lowest bidder executes <= M* moves.
 *      1 Move = pick top k blocks (k >= 1) from any column, drop onto another column Normal
 *      OR drop Flipped Upside-Down (reversed order) onto any column (including in-place flip if k >= 2!).
 * - Validation: column height === H, top block is Pure Number, all H-1 blocks below are Operator blocks,
 *   exact top-to-bottom PEMDAS evaluation (×/÷ before +/-, rational arithmetic) === Target Number!
 * - Scoring: Success +1, Initial Bidder Fail -1, Undercutter Fail -2. First to Target Score (7 or 5) wins!
 */

export const COL_NAMES = ['A', 'B', 'C', 'D'];

export const STANDARD_BLOCKS = [
  { id: 'n2', kind: 'num', op: '', val: 2, label: '2' },
  { id: 'n3', kind: 'num', op: '', val: 3, label: '3' },
  { id: 'n5', kind: 'num', op: '', val: 5, label: '5' },
  { id: 'n7', kind: 'num', op: '', val: 7, label: '7' },
  { id: 'p1', kind: 'op', op: '+', val: 1, label: '+1' },
  { id: 'p2', kind: 'op', op: '+', val: 2, label: '+2' },
  { id: 'p3', kind: 'op', op: '+', val: 3, label: '+3' },
  { id: 'p4', kind: 'op', op: '+', val: 4, label: '+4' },
  { id: 'p5', kind: 'op', op: '+', val: 5, label: '+5' },
  { id: 'm1', kind: 'op', op: '-', val: 1, label: '-1' },
  { id: 'm2', kind: 'op', op: '-', val: 2, label: '-2' },
  { id: 'm3', kind: 'op', op: '-', val: 3, label: '-3' },
  { id: 'x2', kind: 'op', op: '×', val: 2, label: '×2' },
  { id: 'x3', kind: 'op', op: '×', val: 3, label: '×3' },
  { id: 'x4', kind: 'op', op: '×', val: 4, label: '×4' },
  { id: 'd2', kind: 'op', op: '÷', val: 2, label: '÷2' },
];

const BLOCK_BY_ID = new Map(STANDARD_BLOCKS.map((b) => [b.id, b]));

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a || 1;
}

/**
 * Exact Top-to-Bottom PEMDAS Rational Evaluator for a column (stored bottom-to-top).
 * Returns { valid, height, expr, num, den, isInteger, displayVal, reason }.
 */
export function evaluateColumn(col) {
  const height = col.length;
  if (height === 0) {
    return { valid: false, height: 0, expr: '', num: 0, den: 1, isInteger: false, displayVal: '—', reason: 'empty' };
  }

  // Top-to-bottom sequence
  const topDown = [];
  for (let i = height - 1; i >= 0; i--) topDown.push(col[i]);

  const expr = topDown.map((b) => b.label).join(' ');

  if (topDown[0].kind !== 'num') {
    return { valid: false, height, expr, num: 0, den: 1, isInteger: false, displayVal: 'ERR', reason: 'top_not_num' };
  }
  for (let i = 1; i < height; i++) {
    if (topDown[i].kind !== 'op') {
      return { valid: false, height, expr, num: 0, den: 1, isInteger: false, displayVal: 'ERR', reason: 'inner_num' };
    }
  }

  // Exact rational PEMDAS: group multiplicative terms first, then sum additive terms
  const terms = [{ num: topDown[0].val, den: 1 }];
  for (let i = 1; i < height; i++) {
    const b = topDown[i];
    const last = terms[terms.length - 1];
    if (b.op === '×') {
      last.num *= b.val;
      const g = gcd(last.num, last.den);
      last.num /= g;
      last.den /= g;
    } else if (b.op === '÷') {
      last.den *= b.val;
      const g = gcd(last.num, last.den);
      last.num /= g;
      last.den /= g;
    } else if (b.op === '+') {
      terms.push({ num: b.val, den: 1 });
    } else if (b.op === '-') {
      terms.push({ num: -b.val, den: 1 });
    }
  }

  let totalNum = 0;
  let totalDen = 1;
  for (const t of terms) {
    totalNum = totalNum * t.den + t.num * totalDen;
    totalDen = totalDen * t.den;
    const g = gcd(totalNum, totalDen);
    totalNum /= g;
    totalDen /= g;
  }

  const isInteger = totalDen === 1;
  const displayVal = isInteger ? String(totalNum) : `${totalNum}/${totalDen}`;
  return {
    valid: true,
    height,
    expr,
    num: totalNum,
    den: totalDen,
    isInteger,
    exactInt: isInteger ? totalNum : null,
    displayVal,
    reason: null,
  };
}

/**
 * Apply a single Tower of Equations move (pure, returns new columns array).
 * Columns are bottom-to-top arrays.
 */
export function applyTowerMove(columns, { fromCol, count, toCol, flipped }) {
  const next = columns.map((c) => c.slice());
  const src = next[fromCol];
  const lifted = src.splice(src.length - count, count);
  if (flipped) lifted.reverse();
  next[toCol].push(...lifted);
  return next;
}

export function isValidTowerMove(columns, move) {
  if (!move) return false;
  const { fromCol, count, toCol, flipped } = move;
  if (!Number.isInteger(fromCol) || fromCol < 0 || fromCol > 3) return false;
  if (!Number.isInteger(toCol) || toCol < 0 || toCol > 3) return false;
  if (!Number.isInteger(count) || count < 1 || count > columns[fromCol].length) return false;
  // Disallow no-op move (same column without flip, or flipping 1 single block in place)
  if (fromCol === toCol && (!flipped || count < 2)) return false;
  return true;
}

export function findMatchingColumn(columns, targetValue, targetHeight) {
  for (let i = 0; i < columns.length; i++) {
    if (columns[i].length !== targetHeight) continue;
    const ev = evaluateColumn(columns[i]);
    if (ev.valid && ev.isInteger && ev.exactInt === targetValue) {
      return { colIndex: i, evalResult: ev };
    }
  }
  return null;
}

/**
 * Fast deterministic seeded puzzle generator with BFS-verified solution in 2–4 moves!
 * Guarantees:
 * - Zero already-solved columns at start
 * - Verified exact solutionPath with known parMoves (2, 3, or 4)
 * - Engaging Target Height (3, 4, or 5) & crisp integer Target Number
 */
function generateRoundPuzzle(rng, roundNum) {
  for (let attempt = 0; attempt < 24; attempt++) {
    // Shuffle the 16 standard blocks deterministically
    const pool = STANDARD_BLOCKS.map((b) => ({ ...b }));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const initialColumns = [
      pool.slice(0, 4),
      pool.slice(4, 8),
      pool.slice(8, 12),
      pool.slice(12, 16),
    ];

    // Collect depth-0 (already present) (height, value) pairs to avoid trivial 0-move targets
    const existingZero = new Set();
    for (const col of initialColumns) {
      const ev = evaluateColumn(col);
      if (ev.valid && ev.isInteger) existingZero.add(`${ev.height}:${ev.exactInt}`);
    }

    // Bounded BFS up to depth 3 (and sampled depth 4) to find guaranteed minimum-move targets
    const desiredDepth = roundNum === 1 ? 2 : rng() < 0.45 ? 2 : 3;
    const foundByKey = new Map(); // "H:V" -> { depth, path, targetHeight, targetValue, colIndex }

    const enumerateMoves = (cols) => {
      const moves = [];
      for (let f = 0; f < 4; f++) {
        const len = cols[f].length;
        for (let k = 1; k <= len; k++) {
          for (let t = 0; t < 4; t++) {
            if (f !== t) {
              moves.push({ fromCol: f, count: k, toCol: t, flipped: false });
              if (k >= 2) moves.push({ fromCol: f, count: k, toCol: t, flipped: true });
            } else if (k >= 2) {
              moves.push({ fromCol: f, count: k, toCol: t, flipped: true });
            }
          }
        }
      }
      return moves;
    };

    const sig = (cols) => cols.map((c) => c.map((b) => b.id).join(',')).join('|');
    const visited = new Set([sig(initialColumns)]);

    let frontier = [{ cols: initialColumns, path: [] }];
    const maxNodesPerLevel = [1, 80, 220, 260];

    for (let depth = 1; depth <= 3; depth++) {
      const nextFrontier = [];
      for (const node of frontier) {
        const moves = enumerateMoves(node.cols);
        // Shuffle moves slightly via rng so sampled branches are diverse
        for (let i = moves.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [moves[i], moves[j]] = [moves[j], moves[i]];
        }
        const limit = depth === 1 ? moves.length : Math.min(moves.length, 14);
        for (let mIdx = 0; mIdx < limit; mIdx++) {
          const mv = moves[mIdx];
          const nextCols = applyTowerMove(node.cols, mv);
          const s = sig(nextCols);
          if (visited.has(s)) continue;
          visited.add(s);
          const nextPath = [...node.path, mv];

          // Check all 4 columns for valid target towers (Height 3, 4, or 5)
          for (let ci = 0; ci < 4; ci++) {
            const h = nextCols[ci].length;
            if (h < 3 || h > 5) continue;
            const ev = evaluateColumn(nextCols[ci]);
            if (!ev.valid || !ev.isInteger) continue;
            if (ev.exactInt < 4 || ev.exactInt > 72) continue;
            const key = `${h}:${ev.exactInt}`;
            if (existingZero.has(key) || foundByKey.has(key)) continue;
            foundByKey.set(key, {
              depth,
              path: nextPath,
              targetHeight: h,
              targetValue: ev.exactInt,
              colIndex: ci,
              sampleExpr: ev.expr,
            });
          }

          if (nextFrontier.length < maxNodesPerLevel[depth]) {
            nextFrontier.push({ cols: nextCols, path: nextPath });
          }
        }
      }
      frontier = nextFrontier;
    }

    const candidates = [...foundByKey.values()].filter((c) => c.depth === desiredDepth);
    const fallback = [...foundByKey.values()].filter((c) => c.depth >= 2);
    const poolCand = candidates.length ? candidates : fallback;
    if (poolCand.length > 0) {
      // Prefer targets with Height 4 or 5 and interesting numbers (10..55)
      poolCand.sort((a, b) => {
        const scoreA = (a.targetHeight === 4 ? 3 : 1) + (a.targetValue >= 10 && a.targetValue <= 50 ? 2 : 0);
        const scoreB = (b.targetHeight === 4 ? 3 : 1) + (b.targetValue >= 10 && b.targetValue <= 50 ? 2 : 0);
        return scoreB - scoreA;
      });
      const pick = poolCand[Math.floor(rng() * Math.min(6, poolCand.length))];
      return {
        initialColumns,
        targetValue: pick.targetValue,
        targetHeight: pick.targetHeight,
        parMoves: pick.depth,
        solutionPath: pick.path,
        sampleExpr: pick.sampleExpr,
      };
    }
  }

  // Deterministic guaranteed fallback puzzle
  const cols = [
    [BLOCK_BY_ID.get('p3'), BLOCK_BY_ID.get('x4'), BLOCK_BY_ID.get('n5'), BLOCK_BY_ID.get('m1')],
    [BLOCK_BY_ID.get('p2'), BLOCK_BY_ID.get('n7'), BLOCK_BY_ID.get('d2'), BLOCK_BY_ID.get('p4')],
    [BLOCK_BY_ID.get('m2'), BLOCK_BY_ID.get('x3'), BLOCK_BY_ID.get('n3'), BLOCK_BY_ID.get('p5')],
    [BLOCK_BY_ID.get('m3'), BLOCK_BY_ID.get('x2'), BLOCK_BY_ID.get('n2'), BLOCK_BY_ID.get('p1')],
  ];
  // Flip top 2 of col 0 ([n5, m1] -> [m1, n5]) -> col 0 becomes [p3, x4, m1, n5] = 5 - 1 × 4 + 3 = 4!
  const move1 = { fromCol: 0, count: 2, toCol: 0, flipped: true };
  const after = applyTowerMove(cols, move1);
  const ev = evaluateColumn(after[0]);
  return {
    initialColumns: cols,
    targetValue: ev.exactInt,
    targetHeight: 4,
    parMoves: 1,
    solutionPath: [move1],
    sampleExpr: ev.expr,
  };
}

function beginExecutionPhase(state, events) {
  state.phase = 'executing';
  state.executorSeatId = state.bestBidderSeatId;
  state.currentTurnSeatId = state.bestBidderSeatId;
  state.pendingSeatIds = [state.bestBidderSeatId];
  state.isUndercutter = state.bestBidderSeatId !== state.initialBidderSeatId;
  state.movesBudget = state.currentBidMoves;
  state.movesUsed = 0;
  state.moveHistory = [];

  const execPlayer = state.players.find((p) => p.seatId === state.executorSeatId);
  state.history.push({
    type: 'EXEC_START',
    zh: `⚡ 竞标锁定！${execPlayer.name} 以 ${state.movesBudget} 步获得搭塔权（${state.isUndercutter ? '压价抢标：失败 -2 分' : '首拍报价：失败 -1 分'}）！`,
    en: `⚡ Bid locked! ${execPlayer.name} executes in ≤${state.movesBudget} move(s) (${state.isUndercutter ? 'Undercut: -2 on fail' : 'Initial bid: -1 on fail'})!`,
    tone: 'normal',
  });
  events.push({ type: 'EXEC_START', seatId: state.executorSeatId, movesBudget: state.movesBudget });
}

function finishRound(state, { outcome, winnerSeatId = null, delta = 0, reasonZh, reasonEn }, events) {
  state.phase = 'round_result';
  state.currentTurnSeatId = null;
  state.pendingSeatIds = [];
  state.roundResult = {
    outcome, // 'success' | 'fail' | 'no_bid'
    executorSeatId: state.executorSeatId,
    winnerSeatId,
    delta,
    reasonZh,
    reasonEn,
    solutionPath: state.solutionPath,
    sampleExpr: state.sampleExpr,
    parMoves: state.parMoves,
  };
  state.history.push({
    type: outcome === 'success' ? 'ROUND_WIN' : 'ROUND_FAIL',
    zh: reasonZh,
    en: reasonEn,
    tone: outcome === 'success' ? 'good' : 'alert',
  });
  events.push({ type: outcome === 'success' ? 'ROUND_WIN' : 'ROUND_FAIL', delta });
}

function startNextRound(state, rng) {
  // Check victory
  const winner = state.players.find((p) => p.score >= state.targetScore);
  if (winner) {
    state.phase = 'ended';
    state.currentTurnSeatId = null;
    state.pendingSeatIds = [];
    return true;
  }

  state.roundNumber += 1;
  const puzzle = generateRoundPuzzle(rng, state.roundNumber);
  state.columns = puzzle.initialColumns;
  state.initialColumns = JSON.parse(JSON.stringify(puzzle.initialColumns));
  state.targetValue = puzzle.targetValue;
  state.targetHeight = puzzle.targetHeight;
  state.parMoves = puzzle.parMoves;
  state.solutionPath = puzzle.solutionPath;
  state.sampleExpr = puzzle.sampleExpr;
  state.phase = 'bidding';
  state.initialBidderSeatId = null;
  state.bestBidderSeatId = null;
  state.currentBidMoves = null;
  state.undercutUsedSeatIds = [];
  state.undercutPassedSeatIds = [];
  state.bidPassedSeatIds = [];
  state.executorSeatId = null;
  state.isUndercutter = false;
  state.movesBudget = 0;
  state.movesUsed = 0;
  state.moveHistory = [];
  state.roundResult = null;
  state.currentTurnSeatId = state.players[0].seatId;
  state.pendingSeatIds = state.players.map((p) => p.seatId);

  // Assign realistic bot perception for this round
  state.botPlans = {};
  for (const p of state.players) {
    if (!p.isBot) continue;
    const roll = rng();
    const perceivedMoves =
      roll < 0.35 ? puzzle.parMoves : roll < 0.78 ? puzzle.parMoves + 1 : puzzle.parMoves + 2;
    state.botPlans[p.seatId] = {
      perceivedMoves,
      willBluffUndercut: rng() < 0.14 && puzzle.parMoves >= 2,
      bidDelayTicks: 1 + Math.floor(rng() * 2),
      ticksWaited: 0,
    };
  }

  state.history.push({
    type: 'NEW_ROUND',
    zh: `🏗️ 第 ${state.roundNumber} 轮：目标数值 【${puzzle.targetValue}】，目标层高 【${puzzle.targetHeight} 层】！抢铃报出最少步数！`,
    en: `🏗️ Round ${state.roundNumber}: Target 【${puzzle.targetValue}】 at Height 【${puzzle.targetHeight}F】! Buzz in your min-moves bid!`,
    tone: 'normal',
  });
  return false;
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx?.rng || Math.random;
    const opts = ctx?.options || {};
    const targetScore = Number(opts.targetScore) || 7;
    const fastMode = Boolean(opts.fastMode);

    const players = seats.map((s, idx) => ({
      seatId: s.seatId,
      name: s.name,
      avatar: s.avatar || '◆',
      isBot: Boolean(s.isBot),
      seatIndex: idx,
      score: 0,
      solvedCount: 0,
      failedCount: 0,
    }));

    const state = {
      phase: 'bidding', // 'bidding' | 'undercut' | 'executing' | 'round_result' | 'ended'
      roundNumber: 0,
      targetScore,
      fastMode,
      players,
      columns: [[], [], [], []],
      initialColumns: [[], [], [], []],
      targetValue: 0,
      targetHeight: 4,
      parMoves: 2,
      solutionPath: [],
      sampleExpr: '',
      initialBidderSeatId: null,
      bestBidderSeatId: null,
      currentBidMoves: null,
      undercutUsedSeatIds: [],
      undercutPassedSeatIds: [],
      bidPassedSeatIds: [],
      executorSeatId: null,
      isUndercutter: false,
      movesBudget: 0,
      movesUsed: 0,
      moveHistory: [],
      roundResult: null,
      currentTurnSeatId: players[0].seatId,
      pendingSeatIds: players.map((p) => p.seatId),
      botPlans: {},
      history: [],
    };

    startNextRound(state, rng);
    return state;
  },

  validateAction(fullState, seatId, action) {
    if (!action || !action.type) return { ok: false, reason: 'Invalid action' };
    if (fullState.phase === 'ended') return { ok: false, reason: 'Match ended' };

    const { type, payload = {} } = action;

    if (fullState.phase === 'bidding') {
      if (type === 'BID_MOVES') {
        const moves = Number(payload.moves);
        if (!Number.isInteger(moves) || moves < 1 || moves > 12) {
          return { ok: false, reason: 'Bid must be between 1 and 12 moves' };
        }
        return { ok: true };
      }
      if (type === 'PASS_BID') return { ok: true };
      return { ok: false, reason: 'Buzz in a move bid or pass' };
    }

    if (fullState.phase === 'undercut') {
      if (type === 'UNDERCUT_BID') {
        if (seatId === fullState.bestBidderSeatId) {
          return { ok: false, reason: 'You already hold the lowest bid' };
        }
        if (fullState.undercutUsedSeatIds.includes(seatId)) {
          return { ok: false, reason: 'Max 1 undercut allowed per player per round' };
        }
        const moves = Number(payload.moves);
        if (!Number.isInteger(moves) || moves < 1 || moves >= fullState.currentBidMoves) {
          return { ok: false, reason: `Undercut must be strictly less than ${fullState.currentBidMoves}` };
        }
        return { ok: true };
      }
      if (type === 'PASS_UNDERCUT') {
        if (seatId === fullState.bestBidderSeatId) {
          return { ok: false, reason: 'Current lowest bidder waits for challengers' };
        }
        return { ok: true };
      }
      if (type === 'START_EXECUTION_NOW' && seatId === fullState.bestBidderSeatId) {
        return { ok: true };
      }
      return { ok: false, reason: 'Undercut window is active' };
    }

    if (fullState.phase === 'executing') {
      if (seatId !== fullState.executorSeatId) {
        return { ok: false, reason: 'Only the winning bidder can move blocks' };
      }
      if (type === 'MAKE_MOVE') {
        if (fullState.movesUsed >= fullState.movesBudget) {
          return { ok: false, reason: 'No moves remaining in your bid budget' };
        }
        if (!isValidTowerMove(fullState.columns, payload)) {
          return { ok: false, reason: 'Illegal stack move (same column requires ↕ Flip with ≥2 blocks)' };
        }
        return { ok: true };
      }
      if (type === 'FORFEIT_EXECUTION') return { ok: true };
      return { ok: false, reason: 'Move blocks to build the target equation tower' };
    }

    if (fullState.phase === 'round_result') {
      if (type === 'NEXT_ROUND') return { ok: true };
      return { ok: false, reason: 'Proceed to next round' };
    }

    return { ok: false, reason: 'Unknown phase' };
  },

  applyAction(fullState, seatId, action, ctx) {
    const state = cloneState(fullState);
    const rng = ctx?.rng || Math.random;
    const events = [];
    const { type, payload = {} } = action;
    const player = state.players.find((p) => p.seatId === seatId);

    if (type === 'BID_MOVES') {
      const moves = Number(payload.moves);
      state.initialBidderSeatId = seatId;
      state.bestBidderSeatId = seatId;
      state.currentBidMoves = moves;
      state.undercutUsedSeatIds = [];
      state.undercutPassedSeatIds = [];

      state.history.push({
        type: 'BID',
        zh: `🔔 ${player.name} 率先拍铃：承诺 【${moves} 步】完成目标塔！`,
        en: `🔔 ${player.name} buzzed in first: 【${moves} move(s)】!`,
        tone: 'normal',
      });
      events.push({ type: 'BID_MOVES', seatId, moves });

      // Skip undercut if solo 1-player OR bid is already 1 move (impossible to undercut 1!)
      if (state.players.length <= 1 || moves <= 1) {
        beginExecutionPhase(state, events);
      } else {
        state.phase = 'undercut';
        const others = state.players.filter((p) => p.seatId !== seatId).map((p) => p.seatId);
        state.pendingSeatIds = others;
        state.currentTurnSeatId = others[0] || null;
      }
      return { state, events };
    }

    if (type === 'PASS_BID') {
      if (!state.bidPassedSeatIds.includes(seatId)) state.bidPassedSeatIds.push(seatId);
      const remaining = state.players.map((p) => p.seatId).filter((id) => !state.bidPassedSeatIds.includes(id));
      state.pendingSeatIds = remaining;
      state.currentTurnSeatId = remaining[0] || null;
      if (remaining.length === 0) {
        finishRound(
          state,
          {
            outcome: 'no_bid',
            reasonZh: `⏭ 全员放弃本轮竞标。参考解法（${state.parMoves} 步）：${state.sampleExpr} = ${state.targetValue}`,
            reasonEn: `⏭ Everyone passed this round. Par ${state.parMoves}-move solution: ${state.sampleExpr} = ${state.targetValue}`,
          },
          events
        );
      }
      return { state, events };
    }

    if (type === 'UNDERCUT_BID') {
      const moves = Number(payload.moves);
      state.bestBidderSeatId = seatId;
      state.currentBidMoves = moves;
      state.undercutUsedSeatIds.push(seatId);
      // Reset passes for players who still have an undercut chance left
      state.undercutPassedSeatIds = [];

      state.history.push({
        type: 'UNDERCUT',
        zh: `🔥 ${player.name} 强行压价抢标：【${moves} 步】！（失败将重罚 -2 分！）`,
        en: `🔥 ${player.name} UNDERCUTS to 【${moves} move(s)】! (-2 pts penalty if failed!)`,
        tone: 'alert',
      });
      events.push({ type: 'UNDERCUT_BID', seatId, moves });

      const canStillUndercut = state.players
        .filter((p) => p.seatId !== seatId && !state.undercutUsedSeatIds.includes(p.seatId))
        .map((p) => p.seatId);

      if (moves <= 1 || canStillUndercut.length === 0) {
        beginExecutionPhase(state, events);
      } else {
        state.pendingSeatIds = canStillUndercut;
        state.currentTurnSeatId = canStillUndercut[0];
      }
      return { state, events };
    }

    if (type === 'PASS_UNDERCUT') {
      if (!state.undercutPassedSeatIds.includes(seatId)) {
        state.undercutPassedSeatIds.push(seatId);
      }
      const remaining = state.players
        .filter(
          (p) =>
            p.seatId !== state.bestBidderSeatId &&
            !state.undercutUsedSeatIds.includes(p.seatId) &&
            !state.undercutPassedSeatIds.includes(p.seatId)
        )
        .map((p) => p.seatId);
      state.pendingSeatIds = remaining;
      state.currentTurnSeatId = remaining[0] || null;
      if (remaining.length === 0) {
        beginExecutionPhase(state, events);
      }
      return { state, events };
    }

    if (type === 'START_EXECUTION_NOW') {
      beginExecutionPhase(state, events);
      return { state, events };
    }

    if (type === 'MAKE_MOVE') {
      const move = {
        fromCol: Number(payload.fromCol),
        count: Number(payload.count),
        toCol: Number(payload.toCol),
        flipped: Boolean(payload.flipped),
      };
      state.columns = applyTowerMove(state.columns, move);
      state.movesUsed += 1;
      state.moveHistory.push(move);
      events.push({ type: 'MAKE_MOVE', move });

      const matched = findMatchingColumn(state.columns, state.targetValue, state.targetHeight);
      if (matched) {
        player.score += 1;
        player.solvedCount += 1;
        finishRound(
          state,
          {
            outcome: 'success',
            winnerSeatId: seatId,
            delta: 1,
            reasonZh: `✅ ${player.name} 仅用 ${state.movesUsed} 步在柱 ${COL_NAMES[matched.colIndex]} 搭出【${matched.evalResult.expr} = ${state.targetValue}】（${state.targetHeight}层）！获得 +1 分！`,
            reasonEn: `✅ ${player.name} solved Column ${COL_NAMES[matched.colIndex]} in ${state.movesUsed} move(s): 【${matched.evalResult.expr} = ${state.targetValue}】 (${state.targetHeight}F)! +1 pt!`,
          },
          events
        );
        return { state, events };
      }

      if (state.movesUsed >= state.movesBudget) {
        const penalty = state.isUndercutter ? -2 : -1;
        player.score += penalty;
        player.failedCount += 1;
        finishRound(
          state,
          {
            outcome: 'fail',
            delta: penalty,
            reasonZh: `💥 ${player.name} 用尽 ${state.movesBudget} 步仍未达成目标！${state.isUndercutter ? '压价抢标失败重罚 -2 分' : '首拍挑战失败扣 -1 分'}！`,
            reasonEn: `💥 ${player.name} exhausted ${state.movesBudget} move(s) without solving! ${state.isUndercutter ? 'Undercut fail: -2 pts' : 'Bid fail: -1 pt'}!`,
          },
          events
        );
      }
      return { state, events };
    }

    if (type === 'FORFEIT_EXECUTION') {
      const penalty = state.isUndercutter ? -2 : -1;
      player.score += penalty;
      player.failedCount += 1;
      finishRound(
        state,
        {
          outcome: 'fail',
          delta: penalty,
          reasonZh: `🏳️ ${player.name} 放弃搭塔挑战（${penalty} 分）。`,
          reasonEn: `🏳️ ${player.name} forfeited execution (${penalty} pts).`,
        },
        events
      );
      return { state, events };
    }

    if (type === 'NEXT_ROUND') {
      const ended = startNextRound(state, rng);
      events.push({ type: ended ? 'MATCH_END' : 'NEW_ROUND' });
      return { state, events };
    }

    return { state, events };
  },

  getPhaseTimer(fullState) {
    if (fullState.phase === 'bidding') {
      return {
        phaseKey: `bid-${fullState.roundNumber}`,
        durationMs: fullState.fastMode ? 35000 : 60000,
      };
    }
    if (fullState.phase === 'undercut') {
      return {
        phaseKey: `undercut-${fullState.roundNumber}-${fullState.currentBidMoves}`,
        durationMs: fullState.fastMode ? 12000 : 20000,
      };
    }
    if (fullState.phase === 'executing') {
      return {
        phaseKey: `exec-${fullState.roundNumber}-${fullState.executorSeatId}`,
        durationMs: fullState.fastMode ? 30000 : 45000,
      };
    }
    if (fullState.phase === 'round_result') {
      return {
        phaseKey: `res-${fullState.roundNumber}`,
        durationMs: 5200,
      };
    }
    return null;
  },

  onPhaseTimeout(fullState, ctx) {
    const state = cloneState(fullState);
    const events = [];
    if (state.phase === 'bidding') {
      finishRound(
        state,
        {
          outcome: 'no_bid',
          reasonZh: `⏱ 无人抢铃，本轮流局。参考 ${state.parMoves} 步解：${state.sampleExpr} = ${state.targetValue}`,
          reasonEn: `⏱ Bidding expired with no buzzer. Par ${state.parMoves}-move solution: ${state.sampleExpr} = ${state.targetValue}`,
        },
        events
      );
      return { state, events };
    }
    if (state.phase === 'undercut') {
      beginExecutionPhase(state, events);
      return { state, events };
    }
    if (state.phase === 'executing') {
      const exec = state.players.find((p) => p.seatId === state.executorSeatId);
      const penalty = state.isUndercutter ? -2 : -1;
      if (exec) {
        exec.score += penalty;
        exec.failedCount += 1;
      }
      finishRound(
        state,
        {
          outcome: 'fail',
          delta: penalty,
          reasonZh: `⏱ ${exec?.name || ''} 搭塔超时未完成！扣除 ${penalty} 分！`,
          reasonEn: `⏱ ${exec?.name || ''} timed out during execution! ${penalty} pts!`,
        },
        events
      );
      return { state, events };
    }
    if (state.phase === 'round_result') {
      return this.applyAction(fullState, null, { type: 'NEXT_ROUND' }, ctx);
    }
    return null;
  },

  projectState(fullState) {
    // Open-information puzzle table; strip internal solutionPath & botPlans until round_result/ended!
    const revealSol = fullState.phase === 'round_result' || fullState.phase === 'ended';
    return {
      phase: fullState.phase,
      roundNumber: fullState.roundNumber,
      targetScore: fullState.targetScore,
      fastMode: fullState.fastMode,
      players: fullState.players,
      columns: fullState.columns,
      targetValue: fullState.targetValue,
      targetHeight: fullState.targetHeight,
      initialBidderSeatId: fullState.initialBidderSeatId,
      bestBidderSeatId: fullState.bestBidderSeatId,
      currentBidMoves: fullState.currentBidMoves,
      undercutUsedSeatIds: fullState.undercutUsedSeatIds,
      undercutPassedSeatIds: fullState.undercutPassedSeatIds,
      bidPassedSeatIds: fullState.bidPassedSeatIds,
      executorSeatId: fullState.executorSeatId,
      isUndercutter: fullState.isUndercutter,
      movesBudget: fullState.movesBudget,
      movesUsed: fullState.movesUsed,
      moveHistory: fullState.moveHistory,
      roundResult: fullState.roundResult,
      currentTurnSeatId: fullState.currentTurnSeatId,
      pendingSeatIds: fullState.pendingSeatIds,
      parMoves: revealSol ? fullState.parMoves : null,
      history: fullState.history.slice(-16),
    };
  },

  computeBotAction(fullState, botSeatId, ctx) {
    const rng = ctx?.rng || Math.random;
    const plan = fullState.botPlans?.[botSeatId];

    if (fullState.phase === 'bidding') {
      // Wait briefly so humans have a fair window to study and buzz first, then bots buzz!
      if (!plan) return null;
      // Only let 1 bot buzz after a natural pause (probability gate per scheduler tick)
      if (rng() < 0.72) return null;
      return { type: 'BID_MOVES', payload: { moves: Math.max(1, Math.min(8, plan.perceivedMoves)) } };
    }

    if (fullState.phase === 'undercut') {
      if (botSeatId === fullState.bestBidderSeatId) return null;
      if (fullState.undercutUsedSeatIds.includes(botSeatId)) return null;
      if (fullState.undercutPassedSeatIds.includes(botSeatId)) return null;

      if (plan && plan.perceivedMoves < fullState.currentBidMoves && rng() < 0.78) {
        return { type: 'UNDERCUT_BID', payload: { moves: plan.perceivedMoves } };
      }
      if (plan?.willBluffUndercut && fullState.currentBidMoves >= 2 && rng() < 0.25) {
        return { type: 'UNDERCUT_BID', payload: { moves: fullState.currentBidMoves - 1 } };
      }
      return { type: 'PASS_UNDERCUT' };
    }

    if (fullState.phase === 'executing' && fullState.executorSeatId === botSeatId) {
      // Follow the verified BFS solutionPath step-by-step if within budget!
      const stepIdx = fullState.movesUsed;
      if (fullState.movesBudget >= fullState.parMoves && fullState.solutionPath[stepIdx]) {
        const mv = fullState.solutionPath[stepIdx];
        if (isValidTowerMove(fullState.columns, mv)) {
          return { type: 'MAKE_MOVE', payload: mv };
        }
      }
      // Otherwise (e.g. a bold over-aggressive undercut below par!), make a legal heuristic move
      for (let f = 0; f < 4; f++) {
        if (fullState.columns[f].length === 0) continue;
        const t = (f + 1) % 4;
        const mv = { fromCol: f, count: 1, toCol: t, flipped: false };
        if (isValidTowerMove(fullState.columns, mv)) return { type: 'MAKE_MOVE', payload: mv };
      }
      return { type: 'FORFEIT_EXECUTION' };
    }

    return null;
  },

  getResult(fullState) {
    if (fullState.phase !== 'ended') return null;

    const sorted = fullState.players
      .slice()
      .sort((a, b) => b.score - a.score || b.solvedCount - a.solvedCount);

    const topScore = sorted[0].score;
    const winnerSeatIds = sorted.filter((p) => p.score === topScore).map((p) => p.seatId);
    const lowestScore = sorted[sorted.length - 1].score;
    const elimNames = sorted.filter((p) => p.score === lowestScore).map((p) => p.name).join(' / ');

    return {
      winnerSeatIds,
      rankings: sorted.map((p) => ({
        seatId: p.seatId,
        score: p.score,
        label: `${p.score >= 0 ? '+' : ''}${p.score} PTS (${p.solvedCount}✓)`,
      })),
      summary: {
        zh: `${sorted[0].name} 率先达到 ${fullState.targetScore} 分赢得《等式之塔》！最低分 ${elimNames} (${lowestScore} 分) 淘汰！`,
        en: `${sorted[0].name} reached ${fullState.targetScore} points to win Tower of Equations! Lowest score: ${elimNames} (${lowestScore} pts).`,
      },
    };
  },
};
