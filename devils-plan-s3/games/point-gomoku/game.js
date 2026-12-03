/**
 * The Devil's Plan Season 3: Dead Again — Ep 12 Exile Finale (EM6)
 * 点数五子棋 (Point Gomoku / 포인트 오목) — Exile Temple Goban Renderer
 * Built natively with Motion.patchDOM, Motion.delegate, slidingIndicator, animateNumber & Dual-Theme
 */

import { mountGame, SFX, I18n, UI, Motion } from '../../shared/sdk.js';
import { GameRules, LINE_DIRS, validateThreeCellLine } from './rules.js';

const COL_LABELS = 'ABCDEFGHJKLMNOPQRST'; // Standard Go letters (skipping I)
const SLOT_CIRCLES = ['①', '②', '③'];

function coordLabel(r, c, size) {
  return `${COL_LABELS[c] || c + 1}${size - r}`;
}

function getStarPoints(size) {
  if (size === 19) {
    return [
      [3, 3], [3, 9], [3, 15],
      [9, 3], [9, 9], [9, 15],
      [15, 3], [15, 9], [15, 15],
    ];
  }
  return [
    [3, 3], [3, 9],
    [6, 6],
    [9, 3], [9, 9],
  ];
}

// Compute a valid 3-cell trio starting or centered from (r, c) along dirIdx if possible
function buildTrioFromAnchor(board, r, c, dir) {
  const size = board.length;
  // Try anchor as start (0,1,2), then center (-1,0,1), then end (-2,-1,0)
  for (const offset of [0, -1, -2]) {
    const cells = [0, 1, 2].map((k) => ({
      r: r + dir.dr * (k + offset),
      c: c + dir.dc * (k + offset),
    }));
    if (validateThreeCellLine(board, cells).ok) {
      return cells;
    }
  }
  return null;
}

// Compute a valid 3-cell trio aimed from anchor (r0,c0) toward (r1,c1)
function buildTrioToward(board, r0, c0, r1, c1) {
  const drRaw = r1 - r0;
  const dcRaw = c1 - c0;
  if (drRaw === 0 && dcRaw === 0) return null;
  const dr = Math.sign(drRaw);
  const dc = Math.sign(dcRaw);
  // Require roughly collinear H/V/45°
  if (dr !== 0 && dc !== 0 && Math.abs(Math.abs(drRaw) - Math.abs(dcRaw)) > 1) return null;

  const cellsForward = [
    { r: r0, c: c0 },
    { r: r0 + dr, c: c0 + dc },
    { r: r0 + dr * 2, c: c0 + dc * 2 },
  ];
  if (validateThreeCellLine(board, cellsForward).ok) return cellsForward;

  const cellsMid = [
    { r: r0 - dr, c: c0 - dc },
    { r: r0, c: c0 },
    { r: r0 + dr, c: c0 + dc },
  ];
  if (validateThreeCellLine(board, cellsMid).ok) return cellsMid;
  return null;
}

const uiDraft = {
  key: '',
  anchor: null, // { r, c }
  dirIdx: 0,
  draftCells: null, // [{ r, c }, { r, c }, { r, c }]
  isDraggingLine: false,
  draftBids: [0, 0, 0],
  lastEventSig: '',
  prevPoints: new Map(),
  prevRemaining: null,
  latestCtx: null,
  latestContainer: null,
};

function syncDraftKey(state, mySeatId) {
  const k = `${state.round}-${state.phase}-${mySeatId || 'spec'}`;
  if (uiDraft.key !== k) {
    uiDraft.key = k;
    uiDraft.anchor = null;
    uiDraft.dirIdx = 0;
    uiDraft.draftCells = null;
    uiDraft.isDraggingLine = false;
    uiDraft.draftBids = [0, 0, 0];
    uiDraft.prevRemaining = null;
  }
}

function handleEventSfx(lastEvent, sfx, log, lang, state) {
  if (!lastEvent) return;
  const sig = `${lastEvent.type}-${lastEvent.round || ''}-${lastEvent.seatId || ''}-${lastEvent.ts || ''}`;
  if (sig === uiDraft.lastEventSig) return;
  uiDraft.lastEventSig = sig;

  if (lastEvent.type === 'LINE_SELECTED') {
    sfx.play('cardFlip');
    log(
      lang === 'zh'
        ? `第 ${lastEvent.round} 回合先手已锁定三连格！双方进入暗投点数阶段。`
        : `Round ${lastEvent.round}: Lead locked the 3-cell line! Secret point bidding open.`,
      'system'
    );
  } else if (lastEvent.type === 'BIDS_REVEALED') {
    sfx.play('tilePlace');
    const r = state.lastRoundResult;
    if (r) {
      const ties = r.slots.filter((s) => s.isTie).length;
      log(
        lang === 'zh'
          ? `第 ${r.round} 回合亮标落子完成${ties ? `（含 ${ties} 处平点归后手！）` : ''}。`
          : `Round ${r.round} bids revealed & stones dropped${ties ? ` (${ties} tie${ties > 1 ? 's' : ''} awarded to Non-Lead!)` : ''}.`,
        ties ? 'alert' : 'system'
      );
    }
  } else if (lastEvent.type === 'FIVE_IN_A_ROW') {
    sfx.play('victory');
  }
}

function bindDelegatedEvents(container) {
  const getCellFromTarget = (el) => {
    const r = Number(el?.dataset?.r);
    const c = Number(el?.dataset?.c);
    if (!Number.isInteger(r) || !Number.isInteger(c)) return null;
    return { r, c };
  };

  // Board pointer down: anchor or aim 3-cell line
  Motion.delegate(
    container,
    'pointerdown',
    '[data-pg-cell]',
    (e, cellEl) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      const { state, mySeatId, sfx } = ctx;
      if (state.phase !== 'SELECT_LINE' || state.leadSeatId !== mySeatId) return;

      const pos = getCellFromTarget(cellEl);
      if (!pos || state.board[pos.r][pos.c] !== null) {
        sfx.play('error');
        Motion.shake(container.querySelector('.pg-board-frame'));
        return;
      }

      // If user clicked a neighbor of existing anchor, aim directly toward it!
      if (uiDraft.anchor && !(uiDraft.anchor.r === pos.r && uiDraft.anchor.c === pos.c)) {
        const aimed = buildTrioToward(state.board, uiDraft.anchor.r, uiDraft.anchor.c, pos.r, pos.c);
        if (aimed) {
          sfx.play('click');
          uiDraft.draftCells = aimed;
          uiDraft.isDraggingLine = true;
          renderPointGomoku(uiDraft.latestContainer, ctx);
          return;
        }
      }

      // If clicking the exact same anchor again, cycle through valid directions!
      if (uiDraft.anchor && uiDraft.anchor.r === pos.r && uiDraft.anchor.c === pos.c) {
        for (let step = 1; step <= 4; step++) {
          const nextIdx = (uiDraft.dirIdx + step) % 4;
          const trio = buildTrioFromAnchor(state.board, pos.r, pos.c, LINE_DIRS[nextIdx]);
          if (trio) {
            uiDraft.dirIdx = nextIdx;
            uiDraft.draftCells = trio;
            sfx.play('click');
            renderPointGomoku(uiDraft.latestContainer, ctx);
            return;
          }
        }
      }

      // Otherwise set new anchor and find first valid direction
      uiDraft.anchor = pos;
      uiDraft.isDraggingLine = true;
      let found = null;
      for (let step = 0; step < 4; step++) {
        const idx = (uiDraft.dirIdx + step) % 4;
        const trio = buildTrioFromAnchor(state.board, pos.r, pos.c, LINE_DIRS[idx]);
        if (trio) {
          uiDraft.dirIdx = idx;
          found = trio;
          break;
        }
      }
      if (!found) {
        sfx.play('error');
        Motion.shake(container.querySelector('.pg-board-frame'));
        ctx.ui.toast(
          ctx.lang === 'zh' ? '该交点四周没有连续 3 个空位，请换一处' : 'No 3 consecutive empty cells from this intersection',
          'error'
        );
        uiDraft.anchor = null;
        uiDraft.draftCells = null;
        uiDraft.isDraggingLine = false;
      } else {
        sfx.play('click');
        uiDraft.draftCells = found;
      }
      renderPointGomoku(uiDraft.latestContainer, ctx);
    },
    'pg-cell-down'
  );

  // Fluid drag aiming across adjacent cells
  Motion.delegate(
    container,
    'pointerenter',
    '[data-pg-cell]',
    (e, cellEl) => {
      if (!uiDraft.isDraggingLine || !uiDraft.anchor) return;
      const ctx = uiDraft.latestCtx;
      if (!ctx || ctx.state.phase !== 'SELECT_LINE') return;
      const pos = getCellFromTarget(cellEl);
      if (!pos) return;
      const aimed = buildTrioToward(ctx.state.board, uiDraft.anchor.r, uiDraft.anchor.c, pos.r, pos.c);
      if (aimed) {
        const sigA = JSON.stringify(aimed);
        if (sigA !== JSON.stringify(uiDraft.draftCells)) {
          uiDraft.draftCells = aimed;
          renderPointGomoku(uiDraft.latestContainer, ctx);
        }
      }
    },
    'pg-cell-enter'
  );

  Motion.delegate(
    container,
    'pointerup',
    '.pg-stage',
    () => {
      uiDraft.isDraggingLine = false;
    },
    'pg-drag-end'
  );

  // Direction pill buttons
  Motion.delegate(
    container,
    'click',
    '[data-pg-dir]',
    (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx || !uiDraft.anchor) return;
      const idx = Number(btn.dataset.pgDir);
      const trio = buildTrioFromAnchor(ctx.state.board, uiDraft.anchor.r, uiDraft.anchor.c, LINE_DIRS[idx]);
      if (!trio) {
        ctx.sfx.play('error');
        Motion.shake(btn);
        return;
      }
      ctx.sfx.play('click');
      uiDraft.dirIdx = idx;
      uiDraft.draftCells = trio;
      renderPointGomoku(uiDraft.latestContainer, ctx);
    },
    'pg-dir-click'
  );

  // Confirm 3-Cell Line
  Motion.delegate(
    container,
    'click',
    '#pg-confirm-line',
    async (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      if (!uiDraft.draftCells) {
        ctx.sfx.play('error');
        Motion.shake(btn);
        ctx.ui.toast(
          ctx.lang === 'zh' ? '请先在棋盘上点选连续 3 个空位' : 'Click an empty intersection to select 3 consecutive cells',
          'error'
        );
        return;
      }
      const res = await ctx.dispatch({ type: 'SELECT_LINE', payload: { cells: uiDraft.draftCells } });
      if (!res.ok) {
        ctx.sfx.play('error');
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      } else {
        ctx.sfx.play('bid');
      }
    },
    'pg-confirm-line'
  );

  // Bid stepper buttons (-, +, +3, MAX, 0)
  Motion.delegate(
    container,
    'click',
    '[data-bid-delta]',
    (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      const me = ctx.state.players[ctx.mySeatId];
      if (!me) return;
      const slot = Number(btn.dataset.bidSlot);
      const deltaStr = btn.dataset.bidDelta;
      const sumOther = uiDraft.draftBids.reduce((a, b, i) => (i === slot ? a : a + b), 0);
      const maxForSlot = Math.max(0, me.points - sumOther);
      const cur = uiDraft.draftBids[slot];

      let next = cur;
      if (deltaStr === 'max') next = maxForSlot;
      else if (deltaStr === 'zero') next = 0;
      else next = Math.max(0, Math.min(maxForSlot, cur + Number(deltaStr)));

      if (next === cur) {
        Motion.shake(btn);
        return;
      }
      ctx.sfx.play('click');
      uiDraft.draftBids[slot] = next;
      renderPointGomoku(uiDraft.latestContainer, ctx);
    },
    'pg-bid-step'
  );

  // Reset all bids to 0
  Motion.delegate(
    container,
    'click',
    '#pg-reset-bids',
    () => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      ctx.sfx.play('click');
      uiDraft.draftBids = [0, 0, 0];
      renderPointGomoku(uiDraft.latestContainer, ctx);
    },
    'pg-reset-bids'
  );

  // Lock Secret Point Allocation
  Motion.delegate(
    container,
    'click',
    '#pg-submit-bids',
    async (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      const res = await ctx.dispatch({ type: 'SUBMIT_BIDS', payload: { bids: [...uiDraft.draftBids] } });
      if (!res.ok) {
        ctx.sfx.play('error');
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      } else {
        ctx.sfx.play('bid');
      }
    },
    'pg-submit-bids'
  );

  // Next Round
  Motion.delegate(
    container,
    'click',
    '#pg-next-round',
    async (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      ctx.sfx.play('click');
      const res = await ctx.dispatch({ type: 'NEXT_ROUND' });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'pg-next-round'
  );
}

mountGame({
  config: {
    id: 'point-gomoku',
    title: { zh: '点数五子棋', en: 'Point Gomoku', ko: '포인트 오목' },
    category: 'EXILE',
    episode: 'EP 12 · EXILE FINALE',
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    hasHiddenInfo: true,
    optionsSchema: [
      {
        key: 'boardSize',
        label: { zh: '棋盘规格', en: 'Board Size' },
        type: 'select',
        default: '19',
        choices: [
          { value: '19', label: { zh: '19×19 原剧标准盘', en: '19×19 Show Standard' } },
          { value: '13', label: { zh: '13×13 快捷对战盘', en: '13×13 Quick Board' } },
        ],
      },
      {
        key: 'fastTimers',
        label: { zh: '快节奏计时', en: 'Fast Timers' },
        type: 'boolean',
        default: false,
      },
    ],
    rulesSummary: {
      zh: `### 游戏目标（Ep 12 流放地终局复活战）
1v1 五子棋心理竞标对决！率先在横、竖、斜任意方向连成 **5 颗或以上同色连续棋子** 即获胜复活！

### 点数结转公式
- **第 1 回合**：双方初始各持 **10 点**。
- **第 2 回合起**：每回合可用点数 = **\`10 + floor(上回合剩余点数 / 2)\`**（例如上回合剩 5 点，折半向下取整结转 2 点，本回合共 12 点）。

### 每回合三阶段（先手每回合交替）
1. **先手选三连格**：本回合先手在棋盘上选定 **3 个连续相邻的空位**（水平、垂直或 45° 对角线，中间不得隔空或隔子），标记为 \`① ② ③\`。
2. **双方暗投点数**：双方秘密将可用点数分配到 \`① ② ③\` 三格（可投 \`0\`，三格之和 ≤ 当前可用点数；未投点数按折半结转下回合）。
3. **同步亮标落子**：
   - 出价**严格更高**的一方在该格落子；
   - **平点归后手（核心杀招！）**：若双方在某格出价相同（包含 \`0 vs 0\`！），该格直接归**后手玩家（非选格方）**落子！

### 胜负与破平
- 任意一方达成五子连珠即胜；若同回合双方双双连成五子，**连成五子条数更多者胜**（再比成线总子数 → 剩余点数）。`,
      en: `### Objective (Ep 12 Final Exile Revival Duel)
1v1 psychological bidding Gomoku! First player to connect **5 or more contiguous stones** horizontally, vertically, or diagonally wins revival!

### Point Carryover Formula
- **Round 1**: Both players start with **10 points**.
- **Round 2+**: Available points = **\`10 + floor(previous leftover / 2)\`** (e.g., saving 5 pts carries over +2 pts → 12 pts next round).

### Round Flow (Lead Alternates Every Round)
1. **Lead Selects 3-Cell Line**: The Lead picks **3 strictly consecutive empty intersections** in a straight line (horizontal, vertical, or 45° diagonal) labeled \`① ② ③\`.
2. **Secret Point Allocation**: Both players secretly distribute any non-negative integers across \`① ② ③\` (total ≤ available points; unspent points carry over halved).
3. **Simultaneous Reveal & Drop**:
   - Strictly higher bid claims each cell with their stone.
   - **Ties ALWAYS go to the NON-LEAD player** (including \`0 vs 0\`!).

### Victory & Tie-Breaker
- First to connect 5-in-a-row wins! On a simultaneous 5-in-a-row, more winning lines wins (then total winning stones → remaining leftover points).`,
    },
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render: renderPointGomoku,
});

function renderPointGomoku(container, ctx) {
  const { state, mySeatId, lang, lastEvent, sfx, log } = ctx;
  if (!state) return;

  uiDraft.latestCtx = ctx;
  uiDraft.latestContainer = container;

  syncDraftKey(state, mySeatId);
  handleEventSfx(lastEvent, sfx, log, lang, state);
  bindDelegatedEvents(container);

  const t = (zh, en) => (lang === 'zh' ? zh : en);
  const size = state.boardSize;
  const me = mySeatId ? state.players[mySeatId] : null;
  const isLead = mySeatId === state.leadSeatId;
  const isNonLead = mySeatId === state.nonLeadSeatId;

  const stepIdx =
    state.phase === 'SELECT_LINE'
      ? 1
      : state.phase === 'ALLOCATE_POINTS'
      ? 2
      : 3;

  // Determine which 3 cells are highlighted on the Goban
  const activeTriplet =
    state.phase === 'SELECT_LINE' && isLead
      ? uiDraft.draftCells
      : state.selectedCells;

  const lastRoundSlots =
    state.phase === 'ROUND_REVEAL' || state.phase === 'FINISHED'
      ? state.lastRoundResult?.slots || []
      : [];

  // Build SVG Goban geometry (600×600 viewBox)
  const pad = 34;
  const span = 600 - pad * 2;
  const cellStep = span / (size - 1);
  const stoneRadius = Math.max(9.5, cellStep * 0.44);
  const hitSize = cellStep;
  const toXY = (r, c) => ({ x: pad + c * cellStep, y: pad + r * cellStep });

  const renderGobanSvg = () => {
    const gridLines = [];
    for (let i = 0; i < size; i++) {
      const pos = pad + i * cellStep;
      const isOuter = i === 0 || i === size - 1;
      const stroke = isOuter ? 'var(--pg-grid-outer)' : 'var(--pg-grid-stroke)';
      const sw = isOuter ? 1.8 : 1;
      gridLines.push(
        `<line x1="${pad}" y1="${pos.toFixed(2)}" x2="${(600 - pad).toFixed(2)}" y2="${pos.toFixed(2)}" stroke="${stroke}" stroke-width="${sw}" />`,
        `<line x1="${pos.toFixed(2)}" y1="${pad}" x2="${pos.toFixed(2)}" y2="${(600 - pad).toFixed(2)}" stroke="${stroke}" stroke-width="${sw}" />`
      );
    }

    const coords = [];
    const coordStep = size === 19 ? 2 : 1;
    for (let i = 0; i < size; i += coordStep) {
      const pos = pad + i * cellStep;
      coords.push(
        `<text x="${pos.toFixed(1)}" y="19" text-anchor="middle" font-size="10.5" font-family="var(--dp-font-mono)" fill="var(--pg-coord-fill)">${COL_LABELS[i]}</text>`,
        `<text x="15" y="${(pos + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-family="var(--dp-font-mono)" fill="var(--pg-coord-fill)">${size - i}</text>`
      );
    }

    const stars = getStarPoints(size)
      .map(([r, c]) => {
        const { x, y } = toXY(r, c);
        return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${size === 19 ? 3.2 : 3.8}" fill="var(--pg-star-fill)" />`;
      })
      .join('');

    // Interactive hit targets during SELECT_LINE for Lead
    const hitTargets = [];
    if (state.phase === 'SELECT_LINE' && isLead) {
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (state.board[r][c] !== null) continue;
          const { x, y } = toXY(r, c);
          hitTargets.push(
            `<rect class="pg-hit-cell" x="${(x - hitSize / 2).toFixed(2)}" y="${(y - hitSize / 2).toFixed(2)}" width="${hitSize.toFixed(2)}" height="${hitSize.toFixed(2)}" rx="4" data-pg-cell="1" data-r="${r}" data-c="${c}" />`
          );
        }
      }
    }

    // Placed stones (keyed so existing stones NEVER replay drop animation!)
    const stonesSvg = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const col = state.board[r][c];
        if (!col) continue;
        const { x, y } = toXY(r, c);
        const fill = col === 'black' ? 'url(#pg-stone-black)' : 'url(#pg-stone-white)';
        const stroke = col === 'black' ? 'rgba(255,255,255,0.22)' : 'rgba(20,23,31,0.28)';
        const justPlaced = lastRoundSlots.some((s) => s.r === r && s.c === c);
        stonesSvg.push(`
          <g class="pg-stone-group" data-motion-key="pg-stone-${r}-${c}" style="transform-origin:${x.toFixed(1)}px ${y.toFixed(1)}px;">
            <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${stoneRadius.toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width="1.1" />
            ${
              justPlaced
                ? `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(stoneRadius * 0.36).toFixed(2)}" fill="none" stroke="var(--dp-amber)" stroke-width="2" />`
                : ''
            }
          </g>
        `);
      }
    }

    // Active 3-cell slot halos (draft or locked)
    const halosSvg = (activeTriplet || [])
      .map((cell, idx) => {
        const { x, y } = toXY(cell.r, cell.c);
        const isDraft = state.phase === 'SELECT_LINE';
        return `
          <g data-motion-key="pg-slot-${idx}" style="pointer-events:none;">
            <circle class="pg-slot-halo ${isDraft ? 'is-draft' : ''}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(stoneRadius * 1.06).toFixed(2)}" />
            <text class="pg-slot-num" x="${x.toFixed(2)}" y="${(y + 4.5).toFixed(2)}" text-anchor="middle">${idx + 1}</text>
          </g>
        `;
      })
      .join('');

    // Winning 5-in-a-row laser sweeps
    const winLinesSvg = (state.winningLines || [])
      .map((line, li) => {
        if (line.length < 2) return '';
        const a = toXY(line[0].r, line[0].c);
        const b = toXY(line[line.length - 1].r, line[line.length - 1].c);
        return `<line class="pg-win-laser" data-motion-key="pg-win-${li}" x1="${a.x.toFixed(2)}" y1="${a.y.toFixed(2)}" x2="${b.x.toFixed(2)}" y2="${b.y.toFixed(2)}" />`;
      })
      .join('');

    return `
      <div class="pg-board-frame" data-motion-key="pg-board-frame">
        <svg class="pg-board-svg" data-motion-key="pg-board-svg" viewBox="0 0 600 600" role="img" aria-label="${size}x${size} Point Gomoku Board">
          <defs>
            <radialGradient id="pg-stone-black" cx="32%" cy="28%" r="70%">
              <stop offset="0%" stop-color="#5a6275" />
              <stop offset="45%" stop-color="#191d27" />
              <stop offset="100%" stop-color="#050609" />
            </radialGradient>
            <radialGradient id="pg-stone-white" cx="32%" cy="28%" r="70%">
              <stop offset="0%" stop-color="#ffffff" />
              <stop offset="62%" stop-color="#ece7da" />
              <stop offset="100%" stop-color="#bab29f" />
            </radialGradient>
          </defs>
          <g data-motion-key="pg-grid-layer">${gridLines.join('')}${stars}${coords.join('')}</g>
          <g data-motion-key="pg-hit-layer">${hitTargets.join('')}</g>
          <g data-motion-key="pg-stones-layer">${stonesSvg.join('')}</g>
          <g data-motion-key="pg-halos-layer">${halosSvg}</g>
          <g data-motion-key="pg-win-layer">${winLinesSvg}</g>
        </svg>
      </div>
    `;
  };

  const renderControlPanel = () => {
    // Phase 1: SELECT_LINE
    if (state.phase === 'SELECT_LINE') {
      const leadP = state.players[state.leadSeatId];
      if (!isLead) {
        return `
          <div class="pg-panel" data-motion-key="pg-control-panel">
            <div class="pg-panel-head">
              <h3 class="pg-panel-title">${t('阶段一 · 等待先手划定三连格', 'PHASE 1 · WAITING FOR LEAD')}</h3>
            </div>
            <p style="margin:0;font-size:13.5px;color:var(--dp-ink-muted);">
              ${t(
                `本回合先手 ${UI.escapeHtml(leadP?.name || '')} 正在棋盘上选择连续 3 个空位。作为本回合后手，你在平点时将直接获胜！`,
                `Lead ${UI.escapeHtml(leadP?.name || '')} is selecting 3 consecutive empty cells. As Non-Lead this round, you win every exact tie!`
              )}
            </p>
          </div>
        `;
      }

      const selectedText = uiDraft.draftCells
        ? uiDraft.draftCells.map((p, i) => `${SLOT_CIRCLES[i]} ${coordLabel(p.r, p.c, size)}`).join(' · ')
        : t('请在左侧棋盘点击任意空交点（支持拖动或再点切换方向）', 'Click any empty intersection on the board (drag or re-click to rotate)');

      return `
        <div class="pg-panel" data-motion-key="pg-control-panel">
          <div class="pg-panel-head">
            <h3 class="pg-panel-title">${t('阶段一 · 划定连续三连格', 'PHASE 1 · SELECT 3-CELL LINE')}</h3>
            <span style="font-size:11.5px;color:var(--dp-amber);font-weight:700;">${t('你是先手', 'YOU ARE LEAD')}</span>
          </div>
          <div class="dp-tabular" style="padding:9px 11px;border-radius:8px;background:var(--dp-surface-row);border:1px solid var(--dp-border-subtle);font-family:var(--dp-font-mono);font-size:12.5px;color:var(--dp-ink);">
            ${selectedText}
          </div>
          <div class="pg-dir-bar" data-motion-key="pg-dir-bar">
            ${LINE_DIRS.map((d, idx) => {
              const valid = uiDraft.anchor
                ? Boolean(buildTrioFromAnchor(state.board, uiDraft.anchor.r, uiDraft.anchor.c, d))
                : false;
              const active = uiDraft.anchor && uiDraft.dirIdx === idx && valid;
              const dirLabel =
                idx === 0 ? t('→ 水平', '→ Horiz')
                : idx === 1 ? t('↓ 垂直', '↓ Vert')
                : idx === 2 ? t('↘ 主斜', '↘ Diag')
                : t('↙ 副斜', '↙ Anti');
              return `<button type="button" class="pg-dir-btn ${active ? 'is-active' : ''}" data-pg-dir="${idx}" ${valid ? '' : 'disabled'}>${dirLabel}</button>`;
            }).join('')}
          </div>
          <button type="button" class="dp-btn dp-btn-primary" id="pg-confirm-line" style="width:100%;">
            ✦ ${t('确认三连格并开启暗投', 'Confirm 3-Cell Line → Bid')}
          </button>
        </div>
      `;
    }

    // Phase 2: ALLOCATE_POINTS
    if (state.phase === 'ALLOCATE_POINTS') {
      if (!me) {
        return `
          <div class="pg-panel" data-motion-key="pg-control-panel">
            <div class="pg-panel-head"><h3 class="pg-panel-title">${t('阶段二 · 双方暗投点数', 'PHASE 2 · SECRET POINT BIDDING')}</h3></div>
            <p style="margin:0;font-size:13px;color:var(--dp-ink-muted);">${t('观战模式：双方正在秘密分配点数...', 'Spectating: Players are secretly allocating points...')}</p>
          </div>
        `;
      }

      if (state.myBids) {
        const spent = state.myBids[0] + state.myBids[1] + state.myBids[2];
        const left = Math.max(0, me.points - spent);
        return `
          <div class="pg-panel" data-motion-key="pg-control-panel" style="text-align:center;">
            <div style="font-size:11.5px;letter-spacing:0.1em;color:var(--dp-brass);font-weight:700;">🔒 ${t('暗标点数已锁定', 'SECRET ALLOCATION LOCKED')}</div>
            <div class="dp-tabular" style="font-family:var(--dp-font-mono);font-size:20px;font-weight:800;color:var(--dp-brass-bright);margin:8px 0;">
              ① ${state.myBids[0]} &nbsp;·&nbsp; ② ${state.myBids[1]} &nbsp;·&nbsp; ③ ${state.myBids[2]}
            </div>
            <div class="dp-tabular" style="font-size:12px;color:var(--dp-ink-muted);">
              ${t(`剩余 ${left} 点（下回合结转 +${Math.floor(left / 2)} 点）· 等待对手出价...`, `${left} pts saved (+${Math.floor(left / 2)} next round) · Waiting for opponent...`)}
            </div>
          </div>
        `;
      }

      const spent = uiDraft.draftBids[0] + uiDraft.draftBids[1] + uiDraft.draftBids[2];
      const remaining = Math.max(0, me.points - spent);
      const nextCarry = Math.floor(remaining / 2);

      return `
        <div class="pg-panel" data-motion-key="pg-control-panel">
          <div class="pg-panel-head">
            <h3 class="pg-panel-title">${t('阶段二 · 秘密分配点数', 'PHASE 2 · SECRET POINT BID')}</h3>
            <span class="pg-tie-pill ${isNonLead ? 'is-advantage' : 'is-lead'}">
              ${isNonLead ? t('✦ 平点归你', '✦ YOU WIN TIES') : t('⚠ 平点归对手', '⚠ TIES GO TO OPP')}
            </span>
          </div>

          <div class="pg-budget-bar-wrap">
            <div class="pg-budget-head">
              <span>${t('剩余点数：', 'Unspent: ')}<strong id="pg-rem-num" class="dp-tabular" style="color:var(--dp-brass-bright);">${remaining}</strong> / ${me.points}</span>
              <span style="color:var(--dp-ink-muted);">${t(`下轮结转 +${nextCarry}`, `Next Carry +${nextCarry}`)}</span>
            </div>
            <div class="pg-budget-track">
              <div class="pg-budget-fill" id="pg-budget-fill" data-motion-key="pg-budget-fill"></div>
            </div>
          </div>

          <div class="pg-alloc-slots" data-motion-key="pg-alloc-slots">
            ${(state.selectedCells || [])
              .map((cell, idx) => {
                const val = uiDraft.draftBids[idx];
                return `
                  <div class="pg-slot-row" data-motion-key="pg-alloc-slot-${idx}">
                    <div class="pg-slot-badge">
                      <span class="pg-slot-circle">${idx + 1}</span>
                      <span class="dp-tabular" style="font-family:var(--dp-font-mono);">${coordLabel(cell.r, cell.c, size)}</span>
                    </div>
                    <div class="pg-stepper">
                      <button type="button" class="pg-step-btn" data-bid-slot="${idx}" data-bid-delta="-1" ${val <= 0 ? 'disabled' : ''}>−</button>
                      <span class="pg-bid-val dp-tabular">${val}</span>
                      <button type="button" class="pg-step-btn" data-bid-slot="${idx}" data-bid-delta="1" ${remaining <= 0 ? 'disabled' : ''}>+</button>
                      <button type="button" class="pg-step-btn" data-bid-slot="${idx}" data-bid-delta="3" ${remaining <= 0 ? 'disabled' : ''}>+3</button>
                      <button type="button" class="pg-step-btn" data-bid-slot="${idx}" data-bid-delta="max" ${remaining <= 0 ? 'disabled' : ''}>MAX</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div style="display:flex;gap:8px;">
            <button type="button" class="dp-btn dp-btn-ghost" id="pg-reset-bids">${t('清零', 'Reset')}</button>
            <button type="button" class="dp-btn dp-btn-primary" id="pg-submit-bids" style="flex:1;">
              🔒 ${t(`锁定暗投（投入 ${spent} / 留存 ${remaining}）`, `Lock Bids (Spend ${spent} · Save ${remaining})`)}
            </button>
          </div>
        </div>
      `;
    }

    // Phase 3: ROUND_REVEAL or FINISHED
    const res = state.lastRoundResult;
    const s0 = state.seatOrder[0];
    const s1 = state.seatOrder[1];
    return `
      <div class="pg-panel" data-motion-key="pg-control-panel">
        <div class="pg-panel-head">
          <h3 class="pg-panel-title">
            ${state.phase === 'FINISHED' ? `♛ ${t('五子连珠 · 终局揭晓', '5-IN-A-ROW · MATCH OVER')}` : t(`第 ${res?.round || state.round} 回合 · 亮标结算`, `ROUND ${res?.round || state.round} · BID REVEAL`)}
          </h3>
        </div>
        ${
          res
            ? `
              <div class="pg-reveal-list" data-motion-key="pg-reveal-list">
                ${res.slots
                  .map((sl) => {
                    const b0 = sl.bids[s0] ?? 0;
                    const b1 = sl.bids[s1] ?? 0;
                    const winP = state.players[sl.winnerSeatId];
                    return `
                      <div class="pg-reveal-row" data-motion-key="pg-rev-${res.round}-${sl.slot}">
                        <span style="font-family:var(--dp-font-mono);font-weight:700;">
                          ${SLOT_CIRCLES[sl.slot]} ${coordLabel(sl.r, sl.c, size)}
                        </span>
                        <span style="font-family:var(--dp-font-mono);">
                          <span class="pg-stone-dot is-black"></span>${b0} vs <span class="pg-stone-dot is-white"></span>${b1}
                        </span>
                        <span style="display:inline-flex;align-items:center;gap:5px;font-weight:700;color:var(--dp-brass-bright);">
                          ${sl.isTie ? `<span class="pg-tie-chip">${t('平归后手', 'TIE')}</span>` : ''}
                          ${UI.escapeHtml(winP?.name || '')}
                        </span>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            `
            : ''
        }
        ${
          state.phase === 'ROUND_REVEAL'
            ? `<button type="button" class="dp-btn dp-btn-primary" id="pg-next-round" style="width:100%;">${t(`进入第 ${state.round + 1} 回合（互换先手）→`, `Next Round (${state.round + 1} · Swap Lead) →`)}</button>`
            : ''
        }
      </div>
    `;
  };

  const renderPlayersPanel = () => {
    return `
      <div class="pg-players-grid" data-motion-key="pg-players-grid">
        ${state.seatOrder
          .map((sid) => {
            const p = state.players[sid];
            const isMe = sid === mySeatId;
            const pIsLead = sid === state.leadSeatId;
            const locked = state.phase === 'ALLOCATE_POINTS' && state.submittedSeatIds.includes(sid);
            return `
              <div class="pg-pcard ${isMe ? 'is-me' : ''} ${pIsLead ? 'is-lead' : ''}" data-motion-key="pg-pcard-${sid}">
                <div class="pg-pcard-top">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    <span class="pg-stone-dot is-${p.color}"></span>${UI.escapeHtml(p.name)}
                  </span>
                  <span style="font-size:11px;color:${pIsLead ? 'var(--dp-amber)' : 'var(--dp-emerald)'};">
                    ${pIsLead ? t('先手', 'LEAD') : t('后手✦', '2ND✦')}
                  </span>
                </div>
                <div style="display:flex;align-items:baseline;justify-content:space-between;">
                  <span class="pg-points-big dp-tabular">
                    <span data-pg-pts="${UI.escapeHtml(sid)}" data-dp-num>${p.points}</span>
                    <small style="font-size:11px;font-weight:600;color:var(--dp-ink-muted);">${t('点', 'PTS')}</small>
                  </span>
                  <span class="pg-points-sub">
                    ${locked ? `<span style="color:var(--dp-emerald);">✓ ${t('已锁', 'Locked')}</span>` : `${p.stoneCount} ${t('子', 'st')}`}
                  </span>
                </div>
                <div class="pg-points-sub">
                  ${
                    state.round > 1
                      ? t(`10 + 结转 ${p.carryover}（上轮余 ${p.leftover}）`, `10 + ${p.carryover} carry (prev ${p.leftover})`)
                      : t('初始 10 点 · 余点折半结转', 'Base 10 · floor(left/2) carry')
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const renderHistoryPanel = () => {
    if (!state.history.length) return '';
    const s0 = state.seatOrder[0];
    const s1 = state.seatOrder[1];
    return `
      <div class="pg-panel" data-motion-key="pg-history-panel">
        <div class="pg-panel-head">
          <h3 class="pg-panel-title">${t('近期竞标战报', 'RECENT AUCTIONS')}</h3>
        </div>
        <div class="pg-history-list" data-motion-key="pg-history-list">
          ${[...state.history]
            .reverse()
            .map((h) => {
              const summary = h.slots
                .map((sl) => `${sl.winnerColor === 'black' ? '●' : '○'}(${sl.bids[s0]}:${sl.bids[s1]})`)
                .join(' ');
              return `
                <div class="pg-history-item" data-motion-key="pg-hist-${h.round}">
                  <strong>R${h.round}</strong>
                  <span style="font-family:var(--dp-font-mono);color:var(--dp-ink-muted);">${summary}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  };

  const html = `
    <div class="pg-stage" data-motion-key="pg-stage">
      <div class="pg-header" data-motion-key="pg-header">
        <div class="pg-header-left">
          <span class="pg-round-pill dp-tabular">ROUND ${state.round}</span>
          <div class="pg-phase-track" id="pg-phase-track" data-motion-key="pg-phase-track" data-motion-preserve>
            <span class="pg-phase-step ${stepIdx === 1 ? 'is-active' : ''}">1. ${t('选三连格', '3-Cell Line')}</span>
            <span class="pg-phase-step ${stepIdx === 2 ? 'is-active' : ''}">2. ${t('暗投点数', 'Secret Bid')}</span>
            <span class="pg-phase-step ${stepIdx === 3 ? 'is-active' : ''}">3. ${t('亮标落子', 'Reveal')}</span>
          </div>
        </div>
        <span class="pg-tie-pill ${isNonLead ? 'is-advantage' : isLead ? 'is-lead' : ''}">
          ${t('铁律：平点归后手 · 余点折半结转', 'Rule: Ties → Non-Lead · floor(left/2) Carryover')}
        </span>
      </div>

      <div class="pg-arena" data-motion-key="pg-arena">
        <div>${renderGobanSvg()}</div>
        <div style="display:flex;flex-direction:column;gap:14px;" data-motion-key="pg-right-col">
          ${renderPlayersPanel()}
          ${renderControlPanel()}
          ${renderHistoryPanel()}
        </div>
      </div>
    </div>
  `;

  Motion.patchDOM(container, html);

  // Post-patch Apple Motion Choreography:
  // 1. Sliding phase indicator
  const track = container.querySelector('#pg-phase-track');
  if (track) {
    const labels = [
      `1. ${t('选三连格', '3-Cell Line')}`,
      `2. ${t('暗投点数', 'Secret Bid')}`,
      `3. ${t('亮标落子', 'Reveal')}`,
    ];
    let activeEl = null;
    track.querySelectorAll('.pg-phase-step').forEach((el, i) => {
      if (el.textContent !== labels[i]) el.textContent = labels[i];
      const on = i + 1 === stepIdx;
      el.classList.toggle('is-active', on);
      if (on) activeEl = el;
    });
    if (activeEl) Motion.slidingIndicator(track, activeEl);
  }

  // 2. GPU scaleX budget progress bar + remaining counter animation
  if (state.phase === 'ALLOCATE_POINTS' && me && !state.myBids) {
    const spent = uiDraft.draftBids[0] + uiDraft.draftBids[1] + uiDraft.draftBids[2];
    const remaining = Math.max(0, me.points - spent);
    const bar = container.querySelector('#pg-budget-fill');
    if (bar) Motion.setProgress(bar, me.points > 0 ? spent / me.points : 0);

    const remEl = container.querySelector('#pg-rem-num');
    if (remEl && uiDraft.prevRemaining !== null && uiDraft.prevRemaining !== remaining) {
      Motion.animateNumber(remEl, uiDraft.prevRemaining, remaining, { duration: 160, flash: true });
    }
    uiDraft.prevRemaining = remaining;
  }

  // 3. Animate player point totals on round carryover refresh
  for (const sid of state.seatOrder) {
    const p = state.players[sid];
    const prev = uiDraft.prevPoints.get(sid);
    const el = container.querySelector(`[data-pg-pts="${CSS.escape ? CSS.escape(sid) : sid}"]`);
    if (el && prev !== undefined && prev !== p.points) {
      Motion.animateNumber(el, prev, p.points, { duration: 240, flash: true });
    }
    uiDraft.prevPoints.set(sid, p.points);
  }
}
