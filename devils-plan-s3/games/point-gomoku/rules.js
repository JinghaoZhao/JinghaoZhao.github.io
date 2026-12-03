/**
 * The Devil's Plan Season 3: Dead Again — Ep 12 Exile Finale (EM6)
 * 点数五子棋 (Point Gomoku / 포인트 오목) — Pure Deterministic Rules Engine
 *
 * Authentic Rules (Ep 12 — Jung Won-young vs Xitsuh):
 *  - 1v1 on 19×19 Goban (plus 13×13 Quick Mode option).
 *  - Alternating Lead player every round.
 *  - Points per round:
 *      • Round 1: both players start with 10 points.
 *      • Round t >= 2: points = 10 + floor(prevLeftover / 2).
 *  - Phase 1 (SELECT_LINE): Lead selects 3 strictly consecutive EMPTY cells in a straight line
 *    (horizontal, vertical, or 45° diagonal — no gaps, no stones in between).
 *  - Phase 2 (ALLOCATE_POINTS): Both players simultaneously & secretly allocate non-negative
 *    integer points across slots ①, ②, ③ (sum <= available points; unspent = leftover).
 *  - Phase 3 (ROUND_REVEAL): Simultaneous bid reveal on ①, ②, ③:
 *      • Strictly higher bid claims each cell with their stone.
 *      • Exact ties (including 0 vs 0!) ALWAYS go to the NON-LEAD player!
 *  - Victory: First to connect 5+ contiguous stones in any of the 4 axes wins!
 *    If BOTH connect 5-in-a-row on the same round: more winning lines wins -> more winning stones -> more leftover points.
 */

export const LINE_DIRS = [
  { key: 'H', dr: 0, dc: 1, label: '→' },
  { key: 'V', dr: 1, dc: 0, label: '↓' },
  { key: 'D1', dr: 1, dc: 1, label: '↘' },
  { key: 'D2', dr: 1, dc: -1, label: '↙' },
];

export const BASE_POINTS = 10;

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function makeEmptyBoard(size) {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function inBounds(size, r, c) {
  return r >= 0 && r < size && c >= 0 && c < size;
}

/**
 * Validate whether `cells` is an array of 3 strictly consecutive empty cells in a straight line.
 */
export function validateThreeCellLine(board, cells) {
  if (!Array.isArray(cells) || cells.length !== 3) {
    return { ok: false, reason: 'Must select exactly 3 cells' };
  }
  const size = board.length;
  const parsed = cells.map((p) => ({ r: Number(p?.r), c: Number(p?.c) }));
  for (const p of parsed) {
    if (!Number.isInteger(p.r) || !Number.isInteger(p.c) || !inBounds(size, p.r, p.c)) {
      return { ok: false, reason: 'Cell out of bounds' };
    }
    if (board[p.r][p.c] !== null) {
      return { ok: false, reason: 'All 3 cells must be empty' };
    }
  }
  // Check strict collinear consecutiveness
  const dr1 = parsed[1].r - parsed[0].r;
  const dc1 = parsed[1].c - parsed[0].c;
  const dr2 = parsed[2].r - parsed[1].r;
  const dc2 = parsed[2].c - parsed[1].c;

  if (dr1 !== dr2 || dc1 !== dc2) {
    return { ok: false, reason: '3 cells must be collinear and consecutive' };
  }
  if (Math.abs(dr1) > 1 || Math.abs(dc1) > 1 || (dr1 === 0 && dc1 === 0)) {
    return { ok: false, reason: 'Cells must be adjacent in a straight line (H/V/Diagonal)' };
  }
  return { ok: true, cells: parsed };
}

/**
 * Find all maximal contiguous runs of length >= 5 for a given color.
 * Returns Array<Array<{ r, c }>>.
 */
export function findFiveInARowLines(board, color) {
  const size = board.length;
  const lines = [];

  for (const { dr, dc } of LINE_DIRS) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r][c] !== color) continue;
        // Only start at the beginning of a contiguous run
        const prevR = r - dr;
        const prevC = c - dc;
        if (inBounds(size, prevR, prevC) && board[prevR][prevC] === color) continue;

        const run = [];
        let nr = r;
        let nc = c;
        while (inBounds(size, nr, nc) && board[nr][nc] === color) {
          run.push({ r: nr, c: nc });
          nr += dr;
          nc += dc;
        }
        if (run.length >= 5) {
          lines.push(run);
        }
      }
    }
  }
  return lines;
}

/**
 * Check if at least one valid 3-consecutive-empty-cell line exists anywhere on the board.
 */
function hasAnyValidThreeLine(board) {
  const size = board.length;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== null) continue;
      for (const { dr, dc } of LINE_DIRS) {
        const r1 = r + dr;
        const c1 = c + dc;
        const r2 = r + dr * 2;
        const c2 = c + dc * 2;
        if (inBounds(size, r2, c2) && board[r1][c1] === null && board[r2][c2] === null) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Evaluate tactical value of placing `color` at empty cell (r, c) on board.
 */
function evaluateCellForColor(board, r, c, color) {
  const size = board.length;
  let total = 0;
  let openThrees = 0;
  let fours = 0;

  for (const { dr, dc } of LINE_DIRS) {
    let count = 1;
    let openEnds = 0;

    // Forward scan
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(size, nr, nc) && board[nr][nc] === color) {
      count++;
      nr += dr;
      nc += dc;
    }
    if (inBounds(size, nr, nc) && board[nr][nc] === null) openEnds++;

    // Backward scan
    nr = r - dr;
    nc = c - dc;
    while (inBounds(size, nr, nc) && board[nr][nc] === color) {
      count++;
      nr -= dr;
      nc -= dc;
    }
    if (inBounds(size, nr, nc) && board[nr][nc] === null) openEnds++;

    if (count >= 5) {
      total += 120000;
    } else if (count === 4) {
      fours++;
      total += openEnds === 2 ? 18000 : openEnds === 1 ? 3400 : 120;
    } else if (count === 3) {
      if (openEnds === 2) {
        openThrees++;
        total += 2200;
      } else if (openEnds === 1) {
        total += 320;
      }
    } else if (count === 2) {
      total += openEnds === 2 ? 210 : openEnds === 1 ? 45 : 5;
    } else {
      total += openEnds === 2 ? 12 : 3;
    }
  }

  // Fork bonuses (double open-3 or 4+3)
  if (fours >= 2) total += 24000;
  else if (fours >= 1 && openThrees >= 1) total += 14000;
  else if (openThrees >= 2) total += 6500;

  // Subtle center proximity tie-breaker
  const mid = (size - 1) / 2;
  const dist = Math.abs(r - mid) + Math.abs(c - mid);
  total += Math.max(0, size - dist) * 1.6;

  return total;
}

function collectCandidateAnchorCells(board) {
  const size = board.length;
  const stones = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== null) stones.push({ r, c });
    }
  }
  const mid = Math.floor(size / 2);
  if (stones.length === 0) {
    // Opening move: near center
    const list = [];
    for (let r = mid - 2; r <= mid + 2; r++) {
      for (let c = mid - 2; c <= mid + 2; c++) {
        if (inBounds(size, r, c)) list.push({ r, c });
      }
    }
    return list;
  }

  const marked = new Set();
  const res = [];
  for (const s of stones) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = s.r + dr;
        const nc = s.c + dc;
        if (!inBounds(size, nr, nc) || board[nr][nc] !== null) continue;
        const key = nr * 32 + nc;
        if (!marked.has(key)) {
          marked.add(key);
          res.push({ r: nr, c: nc });
        }
      }
    }
  }
  return res;
}

/**
 * AI Lead Line Selection: finds a razor-sharp 3-consecutive-empty-cell line.
 */
function computeAILineSelection(state, seatId, rng) {
  const board = state.board;
  const size = board.length;
  const me = state.players[seatId];
  const oppSeatId = state.seatOrder.find((id) => id !== seatId);
  const opp = state.players[oppSeatId];
  const myColor = me.color;
  const oppColor = opp.color;

  const candidates = collectCandidateAnchorCells(board);
  const seenTrios = new Set();
  const scored = [];

  for (const anchor of candidates) {
    for (const { dr, dc } of LINE_DIRS) {
      // Anchor can be index 0, 1, or 2 in the trio
      for (const offset of [0, -1, -2]) {
        const r0 = anchor.r + dr * offset;
        const c0 = anchor.c + dc * offset;
        const r1 = r0 + dr;
        const c1 = c0 + dc;
        const r2 = r0 + dr * 2;
        const c2 = c0 + dc * 2;
        if (!inBounds(size, r0, c0) || !inBounds(size, r2, c2)) continue;
        if (board[r0][c0] !== null || board[r1][c1] !== null || board[r2][c2] !== null) continue;

        const key = `${r0},${c0}|${r2},${c2}`;
        if (seenTrios.has(key)) continue;
        seenTrios.add(key);

        const trio = [
          { r: r0, c: c0 },
          { r: r1, c: c1 },
          { r: r2, c: c2 },
        ];
        const atk = trio.map((p) => evaluateCellForColor(board, p.r, p.c, myColor));
        const def = trio.map((p) => evaluateCellForColor(board, p.r, p.c, oppColor));

        const maxAtk = Math.max(...atk);
        const maxDef = Math.max(...def);
        const sumAtk = atk[0] + atk[1] + atk[2];

        // Lead LOSES ties! So Lead loves lines where:
        // 1. Lead has an immediate 5-in-a-row win AND can outbid opp's full budget (or multiple wins!)
        // 2. Or Lead must block an urgent enemy 4/5-threat
        // 3. Or Lead creates TWO strong threats so enemy cannot win both even with tie advantage!
        let score = 0;
        const atkWins = atk.filter((v) => v >= 100000).length;
        const oppWins = def.filter((v) => v >= 100000).length;

        if (atkWins >= 2) {
          score += 500000;
        } else if (atkWins === 1) {
          score += me.points > opp.points ? 400000 : 140000;
        }
        if (oppWins >= 1) {
          // Urgent defense! Include enemy winning cell so we can outbid & block it
          score += 220000 + maxDef;
        }

        // Penalize gifting enemy a huge free threat on another cell in the trio
        const sortedAtk = [...atk].sort((a, b) => b - a);
        score += sortedAtk[0] * 1.15 + sortedAtk[1] * 0.95 + sumAtk * 0.25;
        score += maxDef * 0.65;
        score -= (def[0] + def[1] + def[2] - maxDef) * 0.35;
        score += (rng() - 0.5) * 40;

        scored.push({ trio, score });
      }
    }
  }

  if (scored.length === 0) {
    // Fallback scan entire board
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r][c] !== null) continue;
        for (const { dr, dc } of LINE_DIRS) {
          const r2 = r + dr * 2;
          const c2 = c + dc * 2;
          if (inBounds(size, r2, c2) && board[r + dr][c + dc] === null && board[r2][c2] === null) {
            return [
              { r, c },
              { r: r + dr, c: c + dc },
              { r: r2, c: c2 },
            ];
          }
        }
      }
    }
    return null;
  }

  scored.sort((a, b) => b.score - a.score);
  const topPool = scored.slice(0, Math.min(3, scored.length));
  // Usually pick #1, tiny variety among near-tied openings
  if (topPool.length > 1 && topPool[0].score - topPool[1].score < 60 && rng() < 0.35) {
    return topPool[1].trio;
  }
  return topPool[0].trio;
}

/**
 * AI Secret Point Allocation across the 3 selected cells.
 */
function computeAIBids(state, seatId, rng) {
  const board = state.board;
  const cells = state.selectedCells;
  const me = state.players[seatId];
  const oppSeatId = state.seatOrder.find((id) => id !== seatId);
  const opp = state.players[oppSeatId];
  const isLead = state.seatOrder[state.leadSeatIdx] === seatId;
  const budget = me.points;
  const oppBudget = opp.points;

  const atk = cells.map((p) => evaluateCellForColor(board, p.r, p.c, me.color));
  const def = cells.map((p) => evaluateCellForColor(board, p.r, p.c, opp.color));
  const weights = [0, 1, 2].map((i) => Math.max(10, atk[i] + def[i] * 1.12));

  // Case 1: Immediate 5-in-a-row win cell!
  const winIdx = atk.findIndex((v) => v >= 100000);
  if (winIdx >= 0) {
    const needed = Math.min(budget, oppBudget + (isLead ? 1 : 0));
    const bids = [0, 0, 0];
    bids[winIdx] = needed;
    // Spread any leftover on secondary threat
    let rem = budget - needed;
    const other = [0, 1, 2].filter((i) => i !== winIdx).sort((a, b) => weights[b] - weights[a]);
    if (rem > 0) bids[other[0]] = rem;
    return bids;
  }

  // Case 2: Must block opponent's immediate 5-in-a-row!
  const mustBlockIdx = def.findIndex((v) => v >= 100000);
  if (mustBlockIdx >= 0) {
    const bids = [0, 0, 0];
    const blockBid = Math.min(budget, Math.max(Math.ceil(budget * 0.72), Math.min(budget, oppBudget + (isLead ? 1 : 0))));
    bids[mustBlockIdx] = blockBid;
    const rem = budget - blockBid;
    const other = [0, 1, 2].filter((i) => i !== mustBlockIdx).sort((a, b) => weights[b] - weights[a]);
    if (rem >= 2) {
      bids[other[0]] = Math.floor(rem * 0.7);
      bids[other[1]] = 0; // Save tiny carryover
    } else if (rem === 1) {
      bids[other[0]] = isLead ? 1 : 0;
    }
    return bids;
  }

  // Case 3: General tactical distribution + smart carryover conservation
  const order = [0, 1, 2].sort((a, b) => weights[b] - weights[a]);
  const topW = weights[order[0]];
  const isQuietRound = topW < 450;

  // Save 2–4 points for floor(leftover/2) carryover on quiet rounds
  const saveTarget = isQuietRound ? (rng() < 0.55 ? 4 : 2) : rng() < 0.35 ? 2 : 0;
  let spendable = Math.max(isLead ? 3 : 2, budget - saveTarget);
  spendable = Math.min(budget, spendable);

  const bids = [0, 0, 0];
  const strategy = rng();

  if (strategy < 0.42) {
    // 2-cell dominance (sacrifice weakest cell to guarantee 2/3 cells!)
    const ratio = weights[order[0]] / (weights[order[0]] + weights[order[1]]);
    let b0 = Math.max(1, Math.round(spendable * Math.min(0.72, Math.max(0.48, ratio))));
    let b1 = Math.max(0, spendable - b0);
    // Lead avoids 0 on contested slots; non-lead loves 0-traps on weak slot!
    if (isLead && b1 === 0 && b0 > 2) {
      b0 -= 1;
      b1 = 1;
    }
    bids[order[0]] = b0;
    bids[order[1]] = b1;
    bids[order[2]] = 0;
  } else if (strategy < 0.78) {
    // Weighted 3-cell split with anti-tie bump
    const wSum = weights[0] + weights[1] + weights[2];
    let left = spendable;
    for (let k = 0; k < 2; k++) {
      const idx = order[k];
      const alloc = Math.min(left, Math.max(0, Math.round((weights[idx] / wSum) * spendable + (rng() - 0.4) * 1.4)));
      bids[idx] = alloc;
      left -= alloc;
    }
    bids[order[2]] = Math.max(0, left);
  } else {
    // Heavy snipe on the #1 anchor cell (e.g. 6-3-1 or 7-2-0)
    const b0 = Math.min(spendable, Math.max(4, Math.round(spendable * (0.62 + rng() * 0.16))));
    const rem = spendable - b0;
    bids[order[0]] = b0;
    bids[order[1]] = rem;
    bids[order[2]] = 0;
  }

  // Final safety clamp
  let total = bids[0] + bids[1] + bids[2];
  while (total > budget) {
    const maxI = bids[0] >= bids[1] && bids[0] >= bids[2] ? 0 : bids[1] >= bids[2] ? 1 : 2;
    bids[maxI]--;
    total--;
  }
  return bids;
}

function resolveAllocationRound(state, events) {
  const leadId = state.seatOrder[state.leadSeatIdx];
  const nonLeadId = state.seatOrder[1 - state.leadSeatIdx];
  const leadP = state.players[leadId];
  const nonLeadP = state.players[nonLeadId];

  const leadBids = state.bids[leadId] || [0, 0, 0];
  const nonLeadBids = state.bids[nonLeadId] || [0, 0, 0];

  const leadSpent = leadBids[0] + leadBids[1] + leadBids[2];
  const nonLeadSpent = nonLeadBids[0] + nonLeadBids[1] + nonLeadBids[2];

  leadP.lastSpent = leadSpent;
  leadP.leftover = Math.max(0, leadP.points - leadSpent);
  nonLeadP.lastSpent = nonLeadSpent;
  nonLeadP.leftover = Math.max(0, nonLeadP.points - nonLeadSpent);

  const slotResults = [];
  for (let i = 0; i < 3; i++) {
    const cell = state.selectedCells[i];
    const bLead = leadBids[i];
    const bNon = nonLeadBids[i];
    // CORE SHOW RULE: Strictly higher wins; exact ties ALWAYS go to NON-LEAD!
    const leadWins = bLead > bNon;
    const isTie = bLead === bNon;
    const winnerSeatId = leadWins ? leadId : nonLeadId;
    const winnerColor = state.players[winnerSeatId].color;

    state.board[cell.r][cell.c] = winnerColor;
    state.players[winnerSeatId].stoneCount += 1;

    slotResults.push({
      slot: i,
      r: cell.r,
      c: cell.c,
      bids: { [leadId]: bLead, [nonLeadId]: bNon },
      winnerSeatId,
      winnerColor,
      isTie,
    });
  }

  const record = {
    round: state.round,
    leadSeatId: leadId,
    nonLeadSeatId: nonLeadId,
    slots: slotResults,
    spent: { [leadId]: leadSpent, [nonLeadId]: nonLeadSpent },
    leftover: { [leadId]: leadP.leftover, [nonLeadId]: nonLeadP.leftover },
  };
  state.lastRoundResult = record;
  state.history.push(record);
  if (state.history.length > 24) state.history.shift();

  // Check 5-in-a-row victory for BOTH players!
  const s0 = state.seatOrder[0];
  const s1 = state.seatOrder[1];
  const lines0 = findFiveInARowLines(state.board, state.players[s0].color);
  const lines1 = findFiveInARowLines(state.board, state.players[s1].color);

  if (lines0.length > 0 || lines1.length > 0) {
    let winnerSeatIds = [];
    let winningLines = [];

    if (lines0.length > 0 && lines1.length === 0) {
      winnerSeatIds = [s0];
      winningLines = lines0;
    } else if (lines1.length > 0 && lines0.length === 0) {
      winnerSeatIds = [s1];
      winningLines = lines1;
    } else {
      // Simultaneous 5-in-a-row tie-breaker: more lines -> more unique winning stones -> more leftover points
      const stones0 = new Set(lines0.flat().map((p) => `${p.r},${p.c}`)).size;
      const stones1 = new Set(lines1.flat().map((p) => `${p.r},${p.c}`)).size;
      if (lines0.length !== lines1.length) {
        winnerSeatIds = lines0.length > lines1.length ? [s0] : [s1];
      } else if (stones0 !== stones1) {
        winnerSeatIds = stones0 > stones1 ? [s0] : [s1];
      } else if (state.players[s0].leftover !== state.players[s1].leftover) {
        winnerSeatIds = state.players[s0].leftover > state.players[s1].leftover ? [s0] : [s1];
      } else {
        winnerSeatIds = [s0, s1];
      }
      winningLines = winnerSeatIds.includes(s0) && !winnerSeatIds.includes(s1)
        ? lines0
        : winnerSeatIds.includes(s1) && !winnerSeatIds.includes(s0)
        ? lines1
        : [...lines0, ...lines1];
    }

    state.phase = 'FINISHED';
    state.winnerSeatIds = winnerSeatIds;
    state.winningLines = winningLines;
    state.pendingSeatIds = [];
    state.currentTurnSeatId = null;
    events.push({ type: 'FIVE_IN_A_ROW', round: state.round, winnerSeatIds });
    return;
  }

  // Extremely rare full-board fallback
  if (!hasAnyValidThreeLine(state.board)) {
    state.phase = 'FINISHED';
    const c0 = state.players[s0].stoneCount;
    const c1 = state.players[s1].stoneCount;
    state.winnerSeatIds = c0 > c1 ? [s0] : c1 > c0 ? [s1] : [s0, s1];
    state.winningLines = [];
    state.pendingSeatIds = [];
    state.currentTurnSeatId = null;
    events.push({ type: 'BOARD_FULL', round: state.round });
    return;
  }

  state.phase = 'ROUND_REVEAL';
  state.pendingSeatIds = [];
  state.currentTurnSeatId = null;
  events.push({ type: 'BIDS_REVEALED', round: state.round });
}

function advanceToNextRound(state, events) {
  state.round += 1;
  state.leadSeatIdx = 1 - state.leadSeatIdx;

  // Apply exact carryover formula: Points_t = 10 + floor(Leftover_{t-1} / 2)
  for (const sid of state.seatOrder) {
    const p = state.players[sid];
    const carry = Math.floor((p.leftover || 0) / 2);
    p.carryover = carry;
    p.points = BASE_POINTS + carry;
  }

  state.phase = 'SELECT_LINE';
  state.selectedCells = null;
  state.bids = {};
  const leadId = state.seatOrder[state.leadSeatIdx];
  state.currentTurnSeatId = leadId;
  state.pendingSeatIds = [leadId];

  events.push({ type: 'ROUND_START', round: state.round, leadSeatId: leadId });
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx.rng;
    const rawSize = Number(ctx.options?.boardSize || 19);
    const boardSize = rawSize === 13 ? 13 : 19;
    const options = {
      boardSize,
      fastTimers: Boolean(ctx.options?.fastTimers),
    };

    const seatOrder = seats.slice(0, 2).map((s) => s.seatId);
    const leadSeatIdx = Math.floor(rng() * seatOrder.length);
    const players = {};

    seatOrder.forEach((sid, idx) => {
      const s = seats[idx];
      players[sid] = {
        seatId: sid,
        name: s.name,
        avatar: s.avatar || (idx === 0 ? '●' : '○'),
        isBot: Boolean(s.isBot),
        color: idx === 0 ? 'black' : 'white',
        points: BASE_POINTS,
        leftover: 0,
        carryover: 0,
        lastSpent: 0,
        stoneCount: 0,
      };
    });

    const leadId = seatOrder[leadSeatIdx];
    return {
      options,
      boardSize,
      board: makeEmptyBoard(boardSize),
      round: 1,
      phase: 'SELECT_LINE', // 'SELECT_LINE' | 'ALLOCATE_POINTS' | 'ROUND_REVEAL' | 'FINISHED'
      seatOrder,
      leadSeatIdx,
      players,
      selectedCells: null, // [{ r, c }, { r, c }, { r, c }]
      bids: {}, // { [seatId]: [b0, b1, b2] }
      lastRoundResult: null,
      history: [],
      winnerSeatIds: [],
      winningLines: [],
      currentTurnSeatId: leadId,
      pendingSeatIds: [leadId],
    };
  },

  validateAction(fullState, seatId, action) {
    if (!fullState || !action || !action.type) return { ok: false, reason: 'Invalid action' };
    const player = fullState.players[seatId];
    if (!player) return { ok: false, reason: 'Unknown seat' };

    if (action.type === 'SELECT_LINE') {
      if (fullState.phase !== 'SELECT_LINE') return { ok: false, reason: 'Not in line selection phase' };
      const leadId = fullState.seatOrder[fullState.leadSeatIdx];
      if (seatId !== leadId) return { ok: false, reason: 'Only the Lead player selects the 3 cells' };
      const chk = validateThreeCellLine(fullState.board, action.payload?.cells);
      if (!chk.ok) return chk;
      return { ok: true };
    }

    if (action.type === 'SUBMIT_BIDS') {
      if (fullState.phase !== 'ALLOCATE_POINTS') return { ok: false, reason: 'Not in point allocation phase' };
      if (fullState.bids[seatId]) return { ok: false, reason: 'Points already locked in' };
      const raw = action.payload?.bids;
      if (!Array.isArray(raw) || raw.length !== 3) return { ok: false, reason: 'Must provide 3 bid values' };
      let sum = 0;
      for (const v of raw) {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0) return { ok: false, reason: 'Bids must be non-negative integers' };
        sum += n;
      }
      if (sum > player.points) {
        return { ok: false, reason: `Total (${sum}) exceeds available points (${player.points})` };
      }
      return { ok: true };
    }

    if (action.type === 'NEXT_ROUND') {
      if (fullState.phase !== 'ROUND_REVEAL') return { ok: false, reason: 'Not in round reveal' };
      return { ok: true };
    }

    return { ok: false, reason: 'Unknown action' };
  },

  applyAction(fullState, seatId, action, ctx) {
    const state = clone(fullState);
    const events = [];

    if (action.type === 'SELECT_LINE') {
      const cells = action.payload.cells.map((p) => ({ r: Number(p.r), c: Number(p.c) }));
      state.selectedCells = cells;
      state.bids = {};
      state.phase = 'ALLOCATE_POINTS';
      state.currentTurnSeatId = null;
      state.pendingSeatIds = [...state.seatOrder];
      events.push({ type: 'LINE_SELECTED', round: state.round, seatId, cells });
      return { state, events };
    }

    if (action.type === 'SUBMIT_BIDS') {
      const bids = action.payload.bids.map((v) => Math.max(0, Math.floor(Number(v))));
      state.bids[seatId] = bids;
      state.pendingSeatIds = state.pendingSeatIds.filter((id) => id !== seatId);
      events.push({ type: 'BIDS_LOCKED', round: state.round, seatId });

      if (state.pendingSeatIds.length === 0) {
        resolveAllocationRound(state, events);
      }
      return { state, events };
    }

    if (action.type === 'NEXT_ROUND') {
      advanceToNextRound(state, events);
      return { state, events };
    }

    return { state, events };
  },

  onPhaseTimeout(fullState, ctx) {
    const state = clone(fullState);
    const rng = ctx.rng;
    const events = [];

    if (state.phase === 'SELECT_LINE') {
      const leadId = state.seatOrder[state.leadSeatIdx];
      const trio = computeAILineSelection(state, leadId, rng);
      if (trio) {
        state.selectedCells = trio;
        state.bids = {};
        state.phase = 'ALLOCATE_POINTS';
        state.currentTurnSeatId = null;
        state.pendingSeatIds = [...state.seatOrder];
        events.push({ type: 'LINE_SELECTED', round: state.round, seatId: leadId, timedOut: true });
        return { state, events };
      }
      return null;
    }

    if (state.phase === 'ALLOCATE_POINTS') {
      for (const sid of [...state.pendingSeatIds]) {
        state.bids[sid] = [0, 0, 0];
      }
      state.pendingSeatIds = [];
      resolveAllocationRound(state, events);
      return { state, events };
    }

    if (state.phase === 'ROUND_REVEAL') {
      advanceToNextRound(state, events);
      return { state, events };
    }

    return null;
  },

  getPhaseTimer(fullState) {
    if (!fullState || fullState.phase === 'FINISHED') return null;
    const fast = Boolean(fullState.options?.fastTimers);
    if (fullState.phase === 'SELECT_LINE') {
      return { phaseKey: `r${fullState.round}-select`, durationMs: fast ? 30000 : 60000 };
    }
    if (fullState.phase === 'ALLOCATE_POINTS') {
      return { phaseKey: `r${fullState.round}-alloc`, durationMs: fast ? 25000 : 45000 };
    }
    if (fullState.phase === 'ROUND_REVEAL') {
      return { phaseKey: `r${fullState.round}-reveal`, durationMs: fast ? 6000 : 10000 };
    }
    return null;
  },

  computeBotAction(fullState, botSeatId, ctx) {
    if (!fullState || !fullState.players[botSeatId]) return null;

    if (fullState.phase === 'SELECT_LINE' && fullState.pendingSeatIds.includes(botSeatId)) {
      const trio = computeAILineSelection(fullState, botSeatId, ctx.rng);
      if (trio) return { type: 'SELECT_LINE', payload: { cells: trio } };
    }

    if (fullState.phase === 'ALLOCATE_POINTS' && fullState.pendingSeatIds.includes(botSeatId)) {
      const bids = computeAIBids(fullState, botSeatId, ctx.rng);
      return { type: 'SUBMIT_BIDS', payload: { bids } };
    }

    return null;
  },

  /**
   * STRICT SECRET PROJECTION:
   * - During ALLOCATE_POINTS: strips opponent's submitted [b0, b1, b2] bids completely!
   *   Exposes only `submittedSeatIds` and viewer's own `myBids`.
   */
  projectState(fullState, viewerSeatId) {
    return {
      options: { ...fullState.options },
      boardSize: fullState.boardSize,
      board: clone(fullState.board),
      round: fullState.round,
      phase: fullState.phase,
      seatOrder: [...fullState.seatOrder],
      leadSeatIdx: fullState.leadSeatIdx,
      leadSeatId: fullState.seatOrder[fullState.leadSeatIdx],
      nonLeadSeatId: fullState.seatOrder[1 - fullState.leadSeatIdx],
      players: clone(fullState.players),
      selectedCells: fullState.selectedCells ? clone(fullState.selectedCells) : null,
      submittedSeatIds: Object.keys(fullState.bids || {}),
      myBids:
        viewerSeatId && fullState.bids?.[viewerSeatId]
          ? [...fullState.bids[viewerSeatId]]
          : null,
      lastRoundResult: fullState.lastRoundResult ? clone(fullState.lastRoundResult) : null,
      history: clone(fullState.history.slice(-6)),
      winnerSeatIds: [...(fullState.winnerSeatIds || [])],
      winningLines: clone(fullState.winningLines || []),
      currentTurnSeatId: fullState.currentTurnSeatId,
      pendingSeatIds: [...fullState.pendingSeatIds],
    };
  },

  getResult(fullState) {
    if (!fullState || fullState.phase !== 'FINISHED') return null;
    const winners = fullState.winnerSeatIds || [];
    const s0 = fullState.seatOrder[0];
    const s1 = fullState.seatOrder[1];
    const p0 = fullState.players[s0];
    const p1 = fullState.players[s1];

    const sorted = [...fullState.seatOrder]
      .map((id) => fullState.players[id])
      .sort((a, b) => {
        const aWin = winners.includes(a.seatId) ? 1 : 0;
        const bWin = winners.includes(b.seatId) ? 1 : 0;
        if (bWin !== aWin) return bWin - aWin;
        return b.stoneCount - a.stoneCount;
      });

    const winnerNames = winners.map((id) => fullState.players[id]?.name || id).join(' & ');
    return {
      winnerSeatIds: winners,
      rankings: sorted.map((p) => ({
        seatId: p.seatId,
        score: winners.includes(p.seatId) ? 1 : 0,
        label: `${p.color === 'black' ? '●' : '○'} ${p.stoneCount} stones · ${p.leftover} pts`,
      })),
      summary: {
        zh:
          winners.length === 1
            ? `流放地终局决战！${winnerNames} 在第 ${fullState.round} 回合连成五子连珠，携带复活资格重返主赛场！`
            : `第 ${fullState.round} 回合双方同时达成完全对等五连珠，战成平手！`,
        en:
          winners.length === 1
            ? `Exile Finale Decisive Victory! ${winnerNames} connected 5-in-a-row on Round ${fullState.round} to earn revival!`
            : `Exact simultaneous 5-in-a-row tie on Round ${fullState.round}!`,
      },
    };
  },
};
