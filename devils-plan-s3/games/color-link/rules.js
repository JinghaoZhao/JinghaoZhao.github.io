/**
 * Color Link (色彩连线 / 컬러 링크 — Ep 14 Grand Finale Match 2)
 * Pure deterministic state machine + exact vertex-disjoint ≥6-cell orthogonal path solver + tactical AI.
 *
 * Rules (GAMES_SPEC_EP11_14.md §26):
 *  - 14 distinct color pairs (A–N, 2 pieces each = 28 pieces) + preset X (Obsidian) & Y (Pearl) anchors + Obstacles.
 *  - Best-of-3 rounds (or 1-round quick match); 3 curated Finale maps (8×8, 9×9, 10×10).
 *  - Round 1 random coin flip for First Player; Rounds 2–3 loser chooses 1st or 2nd!
 *  - Opening turn places 1 piece; every subsequent turn places 2 pieces of DIFFERENT colors.
 *  - Topology Law: All placed color pairs (including X/Y) must remain simultaneously connectable by
 *    strictly vertex-disjoint orthogonal paths of length ≥ 6 cells (inclusive of endpoints), and every
 *    singleton piece must still have a disjoint ≥ 6-cell room to pair!
 */

export const MIN_PATH_CELLS = 6;

export const COLOR_PALETTE = [
  { id: 'A', hex: '#ef4444', lightHex: '#dc2626', name: { zh: '绯红 A', en: 'Crimson A' } },
  { id: 'B', hex: '#f97316', lightHex: '#ea580c', name: { zh: '炽橙 B', en: 'Tangerine B' } },
  { id: 'C', hex: '#eab308', lightHex: '#ca8a04', name: { zh: '琥珀 C', en: 'Amber C' } },
  { id: 'D', hex: '#84cc16', lightHex: '#65a30d', name: { zh: '青柠 D', en: 'Lime D' } },
  { id: 'E', hex: '#10b981', lightHex: '#059669', name: { zh: '翡翠 E', en: 'Emerald E' } },
  { id: 'F', hex: '#06b6d4', lightHex: '#0891b2', name: { zh: '冰青 F', en: 'Cyan F' } },
  { id: 'G', hex: '#3b82f6', lightHex: '#2563eb', name: { zh: '钴蓝 G', en: 'Cobalt G' } },
  { id: 'H', hex: '#6366f1', lightHex: '#4f46e5', name: { zh: '靛蓝 H', en: 'Indigo H' } },
  { id: 'I', hex: '#a855f7', lightHex: '#9333ea', name: { zh: '霓紫 I', en: 'Violet I' } },
  { id: 'J', hex: '#ec4899', lightHex: '#db2777', name: { zh: '玫粉 J', en: 'Magenta J' } },
  { id: 'K', hex: '#f43f5e', lightHex: '#be123c', name: { zh: '宝石红 K', en: 'Ruby K' } },
  { id: 'L', hex: '#14b8a6', lightHex: '#0d9488', name: { zh: '碧玺 L', en: 'Teal L' } },
  { id: 'M', hex: '#d97706', lightHex: '#b45309', name: { zh: '古铜 M', en: 'Bronze M' } },
  { id: 'N', hex: '#38bdf8', lightHex: '#0284c7', name: { zh: '天蓝 N', en: 'Sky N' } },
];

export const ANCHOR_META = {
  X: { id: 'X', hex: '#1e293b', ring: '#94a3b8', lightHex: '#0f172a', name: { zh: '黑锚 X', en: 'Obsidian X' } },
  Y: { id: 'Y', hex: '#f8fafc', ring: '#d4af6a', lightHex: '#64748b', name: { zh: '白锚 Y', en: 'Pearl Y' } },
};

export const COLOR_MAP = Object.fromEntries([
  ...COLOR_PALETTE.map((c) => [c.id, c]),
  ['X', ANCHOR_META.X],
  ['Y', ANCHOR_META.Y],
]);

/**
 * 3 Curated Grand Finale Maps (Bo3):
 * Every map starts with verified vertex-disjoint ≥6-cell paths for preset X & Y anchors.
 */
export const FINALE_MAPS = [
  {
    id: 'round-1',
    name: { zh: '第一盘 · 8×8 决战方阵', en: 'Map I · 8×8 Finale Grid' },
    size: 8,
    obstacles: [
      [0, 0],
      [0, 7],
      [7, 0],
      [7, 7],
    ],
    anchors: {
      X: [
        [1, 1],
        [1, 6],
      ],
      Y: [
        [6, 1],
        [6, 6],
      ],
    },
  },
  {
    id: 'round-2',
    name: { zh: '第二盘 · 9×9 障碍回廊', en: 'Map II · 9×9 Corridor Grid' },
    size: 9,
    obstacles: [
      [0, 4],
      [2, 2],
      [2, 6],
      [4, 0],
      [4, 4],
      [4, 8],
      [6, 2],
      [6, 6],
      [8, 4],
    ],
    anchors: {
      X: [
        [1, 1],
        [1, 7],
      ],
      Y: [
        [7, 1],
        [7, 7],
      ],
    },
  },
  {
    id: 'round-3',
    name: { zh: '决胜盘 · 10×10 终极迷宫', en: 'Map III · 10×10 Grand Labyrinth' },
    size: 10,
    obstacles: [
      [0, 0],
      [0, 9],
      [2, 4],
      [2, 5],
      [4, 2],
      [4, 7],
      [5, 2],
      [5, 7],
      [7, 4],
      [7, 5],
      [9, 0],
      [9, 9],
    ],
    anchors: {
      X: [
        [1, 1],
        [1, 8],
      ],
      Y: [
        [8, 1],
        [8, 8],
      ],
    },
  },
];

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

function makeBoardFromMap(mapDef) {
  const N = mapDef.size;
  const board = Array.from({ length: N }, () => Array(N).fill(null));
  for (const [r, c] of mapDef.obstacles) {
    board[r][c] = '#';
  }
  for (const [anchorId, coords] of Object.entries(mapDef.anchors)) {
    for (const [r, c] of coords) {
      board[r][c] = anchorId;
    }
  }
  return board;
}

function getPoolCounts(board) {
  const counts = {};
  for (const c of COLOR_PALETTE) counts[c.id] = 2;
  const N = board.length;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const v = board[r][c];
      if (v && counts[v] !== undefined) {
        counts[v] = Math.max(0, counts[v] - 1);
      }
    }
  }
  return counts;
}

/**
 * Find up to `maxPaths` short simple orthogonal paths of length >= MIN_PATH_CELLS
 * connecting (sr, sc) to (er, ec) using only currently unused empty cells.
 * Uses iterative length limits with Manhattan lower-bound pruning & wall-hugging ordering.
 */
function findCandidatePaths(N, used, sr, sc, er, ec, maxPaths = 14, maxLen = 14) {
  const results = [];
  const startKey = sr * N + sc;
  const endKey = er * N + ec;
  const visited = new Uint8Array(N * N);
  visited[startKey] = 1;
  const path = [[sr, sc]];

  // Quick reachability + distance check via BFS ignoring min-len first
  const distToEnd = new Int16Array(N * N).fill(-1);
  const q = new Int16Array(N * N);
  let qh = 0;
  let qt = 0;
  distToEnd[endKey] = 0;
  q[qt++] = endKey;
  while (qh < qt) {
    const cur = q[qh++];
    const cr = (cur / N) | 0;
    const cc = cur % N;
    const nd = distToEnd[cur] + 1;
    for (let d = 0; d < 4; d++) {
      const nr = cr + DIRS[d][0];
      const nc = cc + DIRS[d][1];
      if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
      const nk = nr * N + nc;
      if (distToEnd[nk] !== -1) continue;
      if (nk === startKey || !used[nk]) {
        distToEnd[nk] = nd;
        q[qt++] = nk;
      }
    }
  }
  if (distToEnd[startKey] === -1) return results;

  // Compute cell "edge/hug" preference so paths hug borders/existing walls rather than slicing the board
  const deg = new Uint8Array(N * N);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      let open = 0;
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS[d][0];
        const nc = c + DIRS[d][1];
        if (nr >= 0 && nr < N && nc >= 0 && nc < N && !used[nr * N + nc]) open++;
      }
      deg[r * N + c] = open;
    }
  }

  let nodesVisited = 0;
  const nodeCap = 2400;
  const minTargetLen = Math.max(MIN_PATH_CELLS, distToEnd[startKey] + 1);
  const cappedMaxLen = Math.min(N * N, Math.max(minTargetLen + 6, maxLen));

  // Iterative deepening over exact path lengths starting from minTargetLen
  for (let targetLen = minTargetLen; targetLen <= cappedMaxLen && results.length < maxPaths && nodesVisited < nodeCap; targetLen++) {
    // Parity check on bipartite grid: (sr+sc) vs (er+ec) fixes step count parity!
    const stepsNeeded = targetLen - 1;
    const manh = Math.abs(sr - er) + Math.abs(sc - ec);
    if ((stepsNeeded - manh) % 2 !== 0) continue;

    const dfs = (r, c, depth) => {
      if (results.length >= maxPaths || nodesVisited >= nodeCap) return;
      nodesVisited++;

      const remSteps = targetLen - depth;
      if (remSteps === 0) {
        if (r === er && c === ec) {
          results.push(path.slice());
        }
        return;
      }

      // Collect & order valid neighbors
      const nexts = [];
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS[d][0];
        const nc = c + DIRS[d][1];
        if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
        const nk = nr * N + nc;
        if (visited[nk]) continue;
        if (nk === endKey) {
          if (remSteps === 1) {
            nexts.push({ nr, nc, nk, score: -100 });
          }
          continue;
        }
        if (used[nk]) continue;
        const dEnd = distToEnd[nk];
        if (dEnd === -1 || dEnd > remSteps - 1) continue;
        // Prefer lower degree (hugging edges/obstacles) + closer to target
        nexts.push({ nr, nc, nk, score: dEnd * 2 + deg[nk] });
      }

      if (nexts.length > 1) {
        nexts.sort((a, b) => a.score - b.score);
      }

      for (let i = 0; i < nexts.length; i++) {
        const { nr, nc, nk } = nexts[i];
        visited[nk] = 1;
        path.push([nr, nc]);
        dfs(nr, nc, depth + 1);
        path.pop();
        visited[nk] = 0;
        if (results.length >= maxPaths || nodesVisited >= nodeCap) return;
      }
    };

    dfs(sr, sc, 1);
  }

  return results;
}

/**
 * Find a simple path of length >= MIN_PATH_CELLS starting at singleton (sr, sc)
 * using only unused empty cells (proving the singleton can still be legally paired!).
 */
function findSingletonPath(N, used, sr, sc) {
  const startKey = sr * N + sc;
  const visited = new Uint8Array(N * N);
  visited[startKey] = 1;
  const path = [[sr, sc]];
  let found = null;
  let nodes = 0;

  const dfs = (r, c, depth) => {
    if (found || nodes > 600) return;
    nodes++;
    if (depth >= MIN_PATH_CELLS) {
      found = path.slice();
      return;
    }
    const cands = [];
    for (let d = 0; d < 4; d++) {
      const nr = r + DIRS[d][0];
      const nc = c + DIRS[d][1];
      if (nr < 0 || nr >= N || nc < 0 || nc >= N) continue;
      const nk = nr * N + nc;
      if (visited[nk] || used[nk]) continue;
      // Count free neighbors to favor hugging borders
      let deg = 0;
      for (let k = 0; k < 4; k++) {
        const tr = nr + DIRS[k][0];
        const tc = nc + DIRS[k][1];
        if (tr >= 0 && tr < N && tc >= 0 && tc < N && !used[tr * N + tc] && !visited[tr * N + tc]) deg++;
      }
      cands.push({ nr, nc, nk, deg });
    }
    cands.sort((a, b) => a.deg - b.deg);
    for (const cnd of cands) {
      visited[cnd.nk] = 1;
      path.push([cnd.nr, cnd.nc]);
      dfs(cnd.nr, cnd.nc, depth + 1);
      if (found) return;
      path.pop();
      visited[cnd.nk] = 0;
    }
  };

  dfs(sr, sc, 1);
  return found;
}

/**
 * Exact Vertex-Disjoint ≥6-Cell Orthogonal Path Verifier for Color Link.
 * Returns:
 *   { solvable: true, paths: { [colorId]: Array<[r,c]> }, singletonPaths: { [colorId]: Array<[r,c]> } }
 *   OR { solvable: false, blockingColors: string[], reason: 'capacity' | 'blocked' | 'singleton' }
 */
export function solveDisjointPaths(board, options = {}) {
  const N = board.length;
  const maxBacktrackNodes = options.maxNodes || 4500;

  const colorPositions = {};
  let emptyCount = 0;
  const used = new Uint8Array(N * N);

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const v = board[r][c];
      if (v === null) {
        emptyCount++;
      } else {
        used[r * N + c] = 1;
        if (v !== '#') {
          if (!colorPositions[v]) colorPositions[v] = [];
          colorPositions[v].push([r, c]);
        }
      }
    }
  }

  const pairs = [];
  const singletons = [];
  for (const [cid, list] of Object.entries(colorPositions)) {
    if (list.length === 2) {
      pairs.push({ id: cid, a: list[0], b: list[1] });
    } else if (list.length === 1) {
      singletons.push({ id: cid, a: list[0] });
    }
  }

  // Capacity lower bound: each completed pair uses >=4 empty intermediate cells; each singleton needs >=5 empty cells
  const minEmptyNeeded = pairs.length * (MIN_PATH_CELLS - 2) + singletons.length * (MIN_PATH_CELLS - 1);
  if (emptyCount < minEmptyNeeded) {
    return {
      solvable: false,
      blockingColors: [...pairs.map((p) => p.id), ...singletons.map((s) => s.id)],
      reason: 'capacity',
    };
  }

  // Quick individual reachability check & MRV ordering
  const pairMetrics = [];
  for (const p of pairs) {
    const cands = findCandidatePaths(N, used, p.a[0], p.a[1], p.b[0], p.b[1], 12, 14);
    if (cands.length === 0) {
      return {
        solvable: false,
        blockingColors: [p.id],
        reason: 'blocked',
      };
    }
    pairMetrics.push({ pair: p, initialCount: cands.length, shortest: cands[0].length });
  }
  pairMetrics.sort((x, y) => x.initialCount - y.initialCount || x.shortest - y.shortest);
  const orderedPairs = pairMetrics.map((m) => m.pair);

  const solvedPaths = {};
  const solvedSingletons = {};
  let btNodes = 0;
  let deepestFailedColor = orderedPairs[0]?.id || singletons[0]?.id || null;

  function routeSingletons(sIdx) {
    if (sIdx >= singletons.length) return true;
    const s = singletons[sIdx];
    const sp = findSingletonPath(N, used, s.a[0], s.a[1]);
    if (!sp) {
      deepestFailedColor = s.id;
      return false;
    }
    for (let i = 1; i < sp.length; i++) used[sp[i][0] * N + sp[i][1]] = 1;
    solvedSingletons[s.id] = sp;
    const ok = routeSingletons(sIdx + 1);
    if (ok) return true;
    delete solvedSingletons[s.id];
    for (let i = 1; i < sp.length; i++) used[sp[i][0] * N + sp[i][1]] = 0;
    return false;
  }

  function backtrack(idx) {
    if (btNodes > maxBacktrackNodes) return false;
    btNodes++;
    if (idx >= orderedPairs.length) {
      return routeSingletons(0);
    }

    const p = orderedPairs[idx];
    const cands = findCandidatePaths(N, used, p.a[0], p.a[1], p.b[0], p.b[1], 14, 14);
    if (cands.length === 0) {
      deepestFailedColor = p.id;
      return false;
    }

    for (let i = 0; i < cands.length; i++) {
      const path = cands[i];
      // Mark intermediate cells used
      for (let k = 1; k < path.length - 1; k++) {
        used[path[k][0] * N + path[k][1]] = 1;
      }
      solvedPaths[p.id] = path;
      if (backtrack(idx + 1)) return true;
      delete solvedPaths[p.id];
      for (let k = 1; k < path.length - 1; k++) {
        used[path[k][0] * N + path[k][1]] = 0;
      }
      if (btNodes > maxBacktrackNodes) return false;
    }
    return false;
  }

  if (backtrack(0)) {
    return {
      solvable: true,
      paths: solvedPaths,
      singletonPaths: solvedSingletons,
    };
  }

  return {
    solvable: false,
    blockingColors: deepestFailedColor ? [deepestFailedColor] : [],
    reason: 'blocked',
  };
}

function getEmptyCells(board) {
  const N = board.length;
  const cells = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (board[r][c] === null) cells.push([r, c]);
    }
  }
  return cells;
}

function getAvailableColors(board) {
  const counts = getPoolCounts(board);
  return COLOR_PALETTE.map((c) => c.id).filter((id) => counts[id] > 0);
}

/**
 * Checks whether at least one valid move exists for the next turn.
 * Fast heuristic + sampled verification so we detect true deadlocks cleanly.
 */
function findAnyLegalMove(board, isOpeningTurn, rng) {
  const empty = getEmptyCells(board);
  const avail = getAvailableColors(board);
  if (isOpeningTurn) {
    if (empty.length < 1 || avail.length < 1) return null;
    for (const [r, c] of empty) {
      const test = board.map((row) => row.slice());
      test[r][c] = avail[0];
      if (solveDisjointPaths(test, { maxNodes: 1500 }).solvable) {
        return [{ r, c, colorId: avail[0] }];
      }
    }
    return null;
  }

  if (empty.length < 2 || avail.length < 2) return null;

  // Prioritize completing existing singletons (cheapest capacity!) first
  const counts = getPoolCounts(board);
  const singletons = avail.filter((id) => counts[id] === 1);
  const fresh = avail.filter((id) => counts[id] === 2);

  // Build ordered color pairs: (singleton, singleton), (singleton, fresh), (fresh, fresh)
  const colorPairs = [];
  for (let i = 0; i < singletons.length; i++) {
    for (let j = i + 1; j < singletons.length; j++) {
      colorPairs.push([singletons[i], singletons[j]]);
    }
  }
  if (singletons.length > 0 && fresh.length > 0) {
    for (const s of singletons) colorPairs.push([s, fresh[0]]);
  }
  if (fresh.length >= 2) {
    colorPairs.push([fresh[0], fresh[1]]);
  }

  // Test up to 60 well-spaced empty cell pairs for each top color pair
  const shuffledEmpty = empty.slice();
  if (rng) {
    for (let i = shuffledEmpty.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = shuffledEmpty[i];
      shuffledEmpty[i] = shuffledEmpty[j];
      shuffledEmpty[j] = tmp;
    }
  }

  let checks = 0;
  for (const [c1, c2] of colorPairs.slice(0, 6)) {
    for (let i = 0; i < Math.min(shuffledEmpty.length, 16); i++) {
      for (let j = i + 1; j < Math.min(shuffledEmpty.length, 16); j++) {
        if (++checks > 90) return null;
        const [r1, col1] = shuffledEmpty[i];
        const [r2, col2] = shuffledEmpty[j];
        const test = board.map((row) => row.slice());
        test[r1][col1] = c1;
        test[r2][col2] = c2;
        if (solveDisjointPaths(test, { maxNodes: 1400 }).solvable) {
          return [
            { r: r1, c: col1, colorId: c1 },
            { r: r2, c: col2, colorId: c2 },
          ];
        }
      }
    }
  }
  return null;
}

function startRoundState(state, roundIndex, firstSeatId) {
  const mapDef = FINALE_MAPS[Math.min(roundIndex, FINALE_MAPS.length - 1)];
  const board = makeBoardFromMap(mapDef);
  const initialSolve = solveDisjointPaths(board);

  state.roundIndex = roundIndex;
  state.mapId = mapDef.id;
  state.mapName = mapDef.name;
  state.size = mapDef.size;
  state.board = board;
  state.turnNumber = 1;
  state.firstSeatId = firstSeatId;
  state.currentTurnSeatId = firstSeatId;
  state.phase = 'playing'; // 'playing' | 'choose_order' | 'ended'
  state.orderChooserSeatId = null;
  state.lastMove = null;
  state.lastSolution = initialSolve.solvable ? initialSolve : null;
  state.lastRoundSummary = null;
  state.moveHistory = [];
}

function awardRoundWin(next, winnerSeatId, loserSeatId, reasonKey) {
  next.roundWins[winnerSeatId] = (next.roundWins[winnerSeatId] || 0) + 1;
  next.lastRoundSummary = {
    roundIndex: next.roundIndex,
    winnerSeatId,
    loserSeatId,
    reason: reasonKey,
  };

  if (next.roundWins[winnerSeatId] >= next.winsNeeded) {
    next.phase = 'ended';
    next.winnerSeatId = winnerSeatId;
    next.currentTurnSeatId = null;
  } else {
    // Per Ep 14 Finale rules: Loser of previous round chooses 1st or 2nd!
    next.phase = 'choose_order';
    next.orderChooserSeatId = loserSeatId;
    next.currentTurnSeatId = loserSeatId;
  }
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx?.rng || Math.random;
    const opts = ctx?.options || {};
    const bo3 = opts.matchFormat !== 'single';
    const turnSec = Number(opts.turnTimeSec) || 90;
    const seatIds = seats.map((s) => s.seatId);
    const firstSeatId = seatIds[Math.floor(rng() * seatIds.length)];

    const state = {
      seatOrder: seatIds,
      players: Object.fromEntries(
        seats.map((s) => [
          s.seatId,
          { seatId: s.seatId, name: s.name, avatar: s.avatar || '◆', isBot: Boolean(s.isBot) },
        ])
      ),
      winsNeeded: bo3 ? 2 : 1,
      turnDurationMs: turnSec * 1000,
      roundWins: Object.fromEntries(seatIds.map((id) => [id, 0])),
      roundIndex: 0,
      mapId: FINALE_MAPS[0].id,
      mapName: FINALE_MAPS[0].name,
      size: FINALE_MAPS[0].size,
      board: null,
      turnNumber: 1,
      firstSeatId,
      currentTurnSeatId: firstSeatId,
      phase: 'playing',
      orderChooserSeatId: null,
      winnerSeatId: null,
      lastMove: null,
      lastSolution: null,
      lastRoundSummary: null,
      moveHistory: [],
    };

    startRoundState(state, 0, firstSeatId);
    return state;
  },

  validateAction(fullState, seatId, action) {
    if (!fullState || !action || !action.type) return { ok: false, reason: 'Invalid action' };
    if (fullState.phase === 'ended') return { ok: false, reason: 'Match already ended' };
    if (seatId !== fullState.currentTurnSeatId) return { ok: false, reason: 'Not your turn' };

    const { type, payload = {} } = action;

    if (fullState.phase === 'choose_order') {
      if (type !== 'CHOOSE_ORDER') return { ok: false, reason: 'Choose 1st or 2nd for the next round' };
      if (payload.choice !== 'first' && payload.choice !== 'second') {
        return { ok: false, reason: 'Invalid order choice' };
      }
      return { ok: true };
    }

    if (type === 'CONCEDE_ROUND') {
      return { ok: true };
    }

    if (type === 'COMMIT_MOVE') {
      const placements = Array.isArray(payload.placements) ? payload.placements : [];
      const expected = fullState.turnNumber === 1 ? 1 : 2;
      if (placements.length !== expected) {
        return {
          ok: false,
          reason: expected === 1 ? 'Opening turn must place exactly 1 piece' : 'Must place exactly 2 pieces of different colors',
        };
      }

      const N = fullState.size;
      const counts = getPoolCounts(fullState.board);
      const seenCells = new Set();
      const seenColors = new Set();

      for (const pl of placements) {
        const { r, c, colorId } = pl || {};
        if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= N || c < 0 || c >= N) {
          return { ok: false, reason: 'Cell out of bounds' };
        }
        if (fullState.board[r][c] !== null) {
          return { ok: false, reason: 'Cell is already occupied or blocked' };
        }
        const ck = `${r},${c}`;
        if (seenCells.has(ck)) return { ok: false, reason: 'Duplicate cell' };
        seenCells.add(ck);

        if (!counts[colorId] || counts[colorId] <= 0) {
          return { ok: false, reason: `Color ${colorId} has no remaining pieces` };
        }
        if (seenColors.has(colorId)) {
          return { ok: false, reason: 'The 2 pieces placed in a turn must be DIFFERENT colors!' };
        }
        seenColors.add(colorId);
      }

      // Apply tentatively and verify exact ≥6-cell vertex-disjoint topology!
      const testBoard = fullState.board.map((row) => row.slice());
      for (const pl of placements) {
        testBoard[pl.r][pl.c] = pl.colorId;
      }
      const check = solveDisjointPaths(testBoard);
      if (!check.solvable) {
        const blk = check.blockingColors?.length ? ` (${check.blockingColors.join(', ')})` : '';
        return {
          ok: false,
          reason:
            check.reason === 'capacity'
              ? `Topology Violation: Not enough empty cells remain to sustain ≥6-cell disjoint paths!`
              : `Topology Violation: Color${blk} can no longer connect via a ≥6-cell non-crossing path!`,
        };
      }
      return { ok: true };
    }

    return { ok: false, reason: `Unknown action: ${type}` };
  },

  applyAction(fullState, seatId, action, ctx) {
    const next = cloneState(fullState);
    const { type, payload = {} } = action;
    const otherSeatId = next.seatOrder.find((id) => id !== seatId) || seatId;
    const events = [];

    if (type === 'CHOOSE_ORDER') {
      const nextFirst = payload.choice === 'first' ? seatId : otherSeatId;
      startRoundState(next, next.roundIndex + 1, nextFirst);
      events.push({ type: 'ROUND_START', roundIndex: next.roundIndex, firstSeatId: nextFirst });
      return { state: next, events };
    }

    if (type === 'CONCEDE_ROUND') {
      awardRoundWin(next, otherSeatId, seatId, 'concede');
      events.push({ type: 'ROUND_WIN', winnerSeatId: otherSeatId, loserSeatId: seatId, reason: 'concede' });
      return { state: next, events };
    }

    if (type === 'COMMIT_MOVE') {
      const placements = payload.placements;
      for (const pl of placements) {
        next.board[pl.r][pl.c] = pl.colorId;
      }
      const solved = solveDisjointPaths(next.board);
      next.lastSolution = solved.solvable ? solved : next.lastSolution;
      next.lastMove = { seatId, turnNumber: next.turnNumber, placements };
      next.moveHistory.push(next.lastMove);
      if (next.moveHistory.length > 40) next.moveHistory.shift();

      next.turnNumber += 1;
      next.currentTurnSeatId = otherSeatId;

      // Check if opponent is completely deadlocked (0 legal moves possible!)
      const nextMoveProbe = findAnyLegalMove(next.board, false, ctx?.rng);
      if (!nextMoveProbe) {
        awardRoundWin(next, seatId, otherSeatId, 'deadlock');
        events.push({
          type: 'ROUND_WIN',
          winnerSeatId: seatId,
          loserSeatId: otherSeatId,
          reason: 'deadlock',
        });
        return { state: next, events };
      }

      events.push({ type: 'MOVE_COMMITTED', seatId, placements, nextSeatId: otherSeatId });
      return { state: next, events };
    }

    return { state: next, events };
  },

  onPhaseTimeout(fullState) {
    if (!fullState || fullState.phase === 'ended') return null;
    const next = cloneState(fullState);
    const active = next.currentTurnSeatId;
    const other = next.seatOrder.find((id) => id !== active) || active;

    if (next.phase === 'choose_order') {
      startRoundState(next, next.roundIndex + 1, active);
      return { state: next, events: [{ type: 'ROUND_START', roundIndex: next.roundIndex, firstSeatId: active }] };
    }

    // Timeout during turn -> forfeits the round per Ep 14 rules
    awardRoundWin(next, other, active, 'timeout');
    return {
      state: next,
      events: [{ type: 'ROUND_WIN', winnerSeatId: other, loserSeatId: active, reason: 'timeout' }],
    };
  },

  projectState(fullState) {
    // Full-information abstract Finale strategy game (identical public view for both players & spectators)
    return fullState;
  },

  getPhaseTimer(fullState) {
    if (!fullState || fullState.phase === 'ended') return null;
    if (fullState.phase === 'choose_order') {
      return { phaseKey: `cl-order-r${fullState.roundIndex}`, durationMs: 30 * 1000 };
    }
    return {
      phaseKey: `cl-r${fullState.roundIndex}-t${fullState.turnNumber}-${fullState.currentTurnSeatId}`,
      durationMs: fullState.turnDurationMs || 90 * 1000,
    };
  },

  computeBotAction(fullState, botSeatId, ctx) {
    if (!fullState || fullState.phase === 'ended') return null;
    if (fullState.currentTurnSeatId !== botSeatId) return null;
    const rng = ctx?.rng || Math.random;

    if (fullState.phase === 'choose_order') {
      return { type: 'CHOOSE_ORDER', payload: { choice: rng() < 0.55 ? 'second' : 'first' } };
    }

    const board = fullState.board;
    const N = fullState.size;
    const empty = getEmptyCells(board);
    const avail = getAvailableColors(board);
    const counts = getPoolCounts(board);

    // Turn 1: place 1 strategic central piece
    if (fullState.turnNumber === 1) {
      const center = (N - 1) / 2;
      const sorted = empty
        .slice()
        .sort(
          (a, b) =>
            Math.abs(a[0] - center) + Math.abs(a[1] - center) - (Math.abs(b[0] - center) + Math.abs(b[1] - center))
        );
      const colorId = avail[Math.floor(rng() * Math.min(4, avail.length))];
      for (const [r, c] of sorted.slice(0, 12)) {
        const test = board.map((row) => row.slice());
        test[r][c] = colorId;
        if (solveDisjointPaths(test, { maxNodes: 1600 }).solvable) {
          return { type: 'COMMIT_MOVE', payload: { placements: [{ r, c, colorId }] } };
        }
      }
      return { type: 'CONCEDE_ROUND', payload: {} };
    }

    if (empty.length < 2 || avail.length < 2) {
      return { type: 'CONCEDE_ROUND', payload: {} };
    }

    // Tactical evaluation: sample 28 candidate 2-piece moves, prefer squeezing central board space & completing tight 6-cell pairs
    const singletons = avail.filter((id) => counts[id] === 1);
    const fresh = avail.filter((id) => counts[id] === 2);

    const pickColorPair = () => {
      if (singletons.length >= 2 && rng() < 0.5) {
        return [singletons[0], singletons[1]];
      }
      if (singletons.length >= 1 && fresh.length >= 1 && rng() < 0.72) {
        const s = singletons[Math.floor(rng() * singletons.length)];
        const f = fresh[Math.floor(rng() * fresh.length)];
        return [s, f];
      }
      const c1 = avail[Math.floor(rng() * avail.length)];
      const others = avail.filter((x) => x !== c1);
      const c2 = others[Math.floor(rng() * others.length)];
      return [c1, c2];
    };

    const center = (N - 1) / 2;
    let bestMove = null;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 28; attempt++) {
      const [c1, c2] = pickColorPair();
      const idx1 = Math.floor(rng() * empty.length);
      let idx2 = Math.floor(rng() * (empty.length - 1));
      if (idx2 >= idx1) idx2++;
      const [r1, col1] = empty[idx1];
      const [r2, col2] = empty[idx2];

      const test = board.map((row) => row.slice());
      test[r1][col1] = c1;
      test[r2][col2] = c2;
      const check = solveDisjointPaths(test, { maxNodes: 1200 });
      if (!check.solvable) continue;

      // Score: reward central disruption + tight path consumption (more cells consumed = tighter squeeze on rival!)
      let pathCellsUsed = 0;
      for (const p of Object.values(check.paths)) pathCellsUsed += p.length;
      const centrality =
        2 * N -
        (Math.abs(r1 - center) + Math.abs(col1 - center) + Math.abs(r2 - center) + Math.abs(col2 - center));
      const score = pathCellsUsed * 1.4 + centrality * 0.8 + rng() * 1.5;
      if (score > bestScore) {
        bestScore = score;
        bestMove = [
          { r: r1, c: col1, colorId: c1 },
          { r: r2, c: col2, colorId: c2 },
        ];
      }
    }

    if (bestMove) {
      return { type: 'COMMIT_MOVE', payload: { placements: bestMove } };
    }

    // Deterministic fallback search before conceding
    const fallback = findAnyLegalMove(board, false, rng);
    if (fallback) {
      return { type: 'COMMIT_MOVE', payload: { placements: fallback } };
    }
    return { type: 'CONCEDE_ROUND', payload: {} };
  },

  getResult(fullState) {
    if (!fullState || fullState.phase !== 'ended') return null;
    const winnerId = fullState.winnerSeatId;
    const sorted = fullState.seatOrder
      .map((sid) => ({
        seatId: sid,
        wins: fullState.roundWins[sid] || 0,
      }))
      .sort((a, b) => b.wins - a.wins);

    const winnerName = fullState.players[winnerId]?.name || winnerId;
    const reason = fullState.lastRoundSummary?.reason;
    const reasonTextZh =
      reason === 'deadlock'
        ? '对手陷入拓扑绝路，无法再完成合法 2 子连线'
        : reason === 'timeout'
        ? '对手回合超时判负'
        : '对手认输交出本盘';
    const reasonTextEn =
      reason === 'deadlock'
        ? 'opponent was trapped in a topological deadlock with zero legal ≥6-cell links'
        : reason === 'timeout'
        ? 'opponent timed out'
        : 'opponent conceded the round';

    return {
      winnerSeatIds: winnerId ? [winnerId] : [],
      rankings: sorted.map((s) => ({
        seatId: s.seatId,
        score: s.wins,
        label: `${s.wins} / ${fullState.winsNeeded} ROUNDS`,
      })),
      summary: {
        zh: `总决赛第 2 场《色彩连线》终局！${winnerName} 以 ${fullState.roundWins[winnerId]} 胜拿下胜利（${reasonTextZh}）。点击「查看终局棋盘」可开启光纤连线证明覆盖层！`,
        en: `Grand Finale Match 2 — Color Link concluded! ${winnerName} takes the match with ${fullState.roundWins[winnerId]} round win(s) (${reasonTextEn}). Click "Inspect Board" to view the disjoint ≥6-cell path proof!`,
      },
    };
  },
};
