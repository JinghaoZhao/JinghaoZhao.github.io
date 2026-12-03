/**
 * Color Link (色彩连线 / 컬러 링크 — Ep 14 Grand Finale Match 2)
 * Apple-Grade Motion & Dual-Theme Interactive Renderer:
 *  - Motion.patchDOM + Motion.delegate (zero innerHTML wipes, smooth orb drops & SVG path proofs)
 *  - Luminous Neon-Glass Finale Board with colorblind-friendly lettered jewel orbs (A–N, X, Y)
 *  - Interactive 2-different-color staging with live ≥6-cell vertex-disjoint topology verifier
 *  - SVG glowing path routing proof overlay with cell-length badges (e.g. "A: 6✓")
 *  - Full Dark Obsidian & Light Porcelain Studio contrast
 */

import { mountGame, SFX, I18n, UI, Motion, Theme } from '../../shared/sdk.js';
import {
  COLOR_PALETTE,
  COLOR_MAP,
  MIN_PATH_CELLS,
  solveDisjointPaths,
  GameRules,
} from './rules.js';

const uiState = {
  selectedColorId: 'A',
  staged: [], // [{ r, c, colorId }]
  showProof: false,
  errorMsg: null, // { zh, en }
  violationCells: new Set(),
  lastEventKey: null,
  delegatedRoot: null,
};

let latestCtx = null;
let latestStageEl = null;

function getPoolCountsWithStaged(board, staged) {
  const counts = {};
  for (const c of COLOR_PALETTE) counts[c.id] = 2;
  const N = board.length;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const v = board[r][c];
      if (v && counts[v] !== undefined) counts[v] = Math.max(0, counts[v] - 1);
    }
  }
  for (const st of staged) {
    if (counts[st.colorId] !== undefined) counts[st.colorId] = Math.max(0, counts[st.colorId] - 1);
  }
  return counts;
}

function colorHexForTheme(colorId) {
  const meta = COLOR_MAP[colorId];
  if (!meta) return '#d4af6a';
  return Theme.get() === 'light' ? meta.lightHex || meta.hex : meta.hex;
}

function buildPathsSvg(size, solution) {
  if (!solution || !solution.paths) return '';
  const isLight = Theme.get() === 'light';
  const cellCenter = (r, c) => {
    const x = ((c + 0.5) / size) * 100;
    const y = ((r + 0.5) / size) * 100;
    return [x, y];
  };

  const elements = [];
  for (const [cid, coords] of Object.entries(solution.paths)) {
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const pts = coords.map(([r, c]) => cellCenter(r, c).map((n) => n.toFixed(2)).join(',')).join(' ');
    const stroke = cid === 'X' ? (isLight ? '#334155' : '#94a3b8') : cid === 'Y' ? (isLight ? '#9a6e1f' : '#f8fafc') : colorHexForTheme(cid);
    elements.push(
      `<polyline class="cl-path-tube" data-motion-key="cl-tube-halo-${cid}" points="${pts}" stroke="${stroke}" stroke-width="3.2" opacity="${isLight ? '0.22' : '0.28'}" />`
    );
    elements.push(
      `<polyline class="cl-path-tube" data-motion-key="cl-tube-${cid}" points="${pts}" stroke="${stroke}" stroke-width="1.35" opacity="0.92" />`
    );
  }

  // Also show faint dashed paths for singletons proving they have >=6-cell room
  if (solution.singletonPaths) {
    for (const [cid, coords] of Object.entries(solution.singletonPaths)) {
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const pts = coords.map(([r, c]) => cellCenter(r, c).map((n) => n.toFixed(2)).join(',')).join(' ');
      const stroke = colorHexForTheme(cid);
      elements.push(
        `<polyline class="cl-path-tube" data-motion-key="cl-stub-${cid}" points="${pts}" stroke="${stroke}" stroke-width="0.9" stroke-dasharray="1.6 1.4" opacity="0.52" />`
      );
    }
  }

  return `<svg class="cl-paths-svg" data-motion-key="cl-paths-svg" viewBox="0 0 100 100" aria-hidden="true">${elements.join('')}</svg>`;
}

function renderStage(container, ctx) {
  latestStageEl = container;
  latestCtx = ctx;
  setupDelegatedHandlers(container);

  const { state, mySeatId, lang, isSpectator } = ctx;
  const N = state.size;
  const isMyTurn = !isSpectator && state.phase === 'playing' && state.currentTurnSeatId === mySeatId;
  const isMyOrderChoice = !isSpectator && state.phase === 'choose_order' && state.orderChooserSeatId === mySeatId;
  const requiredCount = state.turnNumber === 1 ? 1 : 2;
  const counts = getPoolCountsWithStaged(state.board, isMyTurn ? uiState.staged : []);
  const stagedColorSet = new Set(uiState.staged.map((s) => s.colorId));

  // Ensure selectedColorId points to an available & unused-this-turn color
  if (
    !counts[uiState.selectedColorId] ||
    counts[uiState.selectedColorId] <= 0 ||
    (requiredCount === 2 && stagedColorSet.has(uiState.selectedColorId))
  ) {
    const nextAvail = COLOR_PALETTE.find(
      (c) => counts[c.id] > 0 && !(requiredCount === 2 && stagedColorSet.has(c.id))
    );
    if (nextAvail) uiState.selectedColorId = nextAvail.id;
  }

  const lastMoveSet = new Set(
    (state.lastMove?.placements || []).map((p) => `${p.r},${p.c}`)
  );
  const stagedMap = new Map(uiState.staged.map((s) => [`${s.r},${s.c}`, s]));

  // Determine whether to show path routing proof overlay
  const showPathsNow = uiState.showProof || state.phase === 'ended' || state.phase === 'choose_order';
  let activeSolution = state.lastSolution;
  if (showPathsNow && isMyTurn && uiState.staged.length > 0) {
    const testBoard = state.board.map((row) => row.slice());
    for (const s of uiState.staged) testBoard[s.r][s.c] = s.colorId;
    const liveSolve = solveDisjointPaths(testBoard, { maxNodes: 2000 });
    if (liveSolve.solvable) activeSolution = liveSolve;
  }

  // Build N×N grid cells
  const cellsHtml = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const val = state.board[r][c];
      const key = `${r},${c}`;
      const stagedHere = isMyTurn ? stagedMap.get(key) : null;
      const isObs = val === '#';
      const isLast = lastMoveSet.has(key);
      const isViol = uiState.violationCells.has(key);

      let orbHtml = '';
      if (val === 'X') {
        orbHtml = `<span class="cl-orb is-anchor-x" data-motion-key="cl-orb-${r}-${c}">X</span>`;
      } else if (val === 'Y') {
        orbHtml = `<span class="cl-orb is-anchor-y" data-motion-key="cl-orb-${r}-${c}">Y</span>`;
      } else if (val && val !== '#') {
        orbHtml = `<span class="cl-orb" data-motion-key="cl-orb-${r}-${c}" style="background:${colorHexForTheme(val)};">${UI.escapeHtml(val)}</span>`;
      } else if (stagedHere) {
        orbHtml = `<span class="cl-orb is-staged" data-motion-key="cl-orb-${r}-${c}" style="background:${colorHexForTheme(stagedHere.colorId)};">${UI.escapeHtml(stagedHere.colorId)}</span>`;
      }

      const cls = [
        'cl-cell',
        isObs ? 'is-obstacle' : '',
        stagedHere ? 'is-staged' : '',
        isLast ? 'is-last-move' : '',
        isViol ? 'is-violation' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const disabled = isObs || (val !== null) || !isMyTurn;
      cellsHtml.push(`
        <button
          type="button"
          class="${cls}"
          data-cl-cell="${r},${c}"
          data-motion-key="cl-cell-${r}-${c}"
          ${disabled && !stagedHere ? 'disabled' : ''}
          aria-label="Row ${r + 1} Col ${c + 1} ${val || stagedHere?.colorId || 'empty'}"
        >${orbHtml}</button>
      `);
    }
  }

  // Count completed pairs & empty cells
  let emptyCount = 0;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (state.board[r][c] === null) emptyCount++;
    }
  }
  const activePlayerName = state.players[state.currentTurnSeatId]?.name || '';

  const p0Id = state.seatOrder[0];
  const p1Id = state.seatOrder[1];
  const renderPlayerCard = (sid) => {
    const p = state.players[sid];
    if (!p) return '';
    const wins = state.roundWins[sid] || 0;
    const active = state.currentTurnSeatId === sid && state.phase !== 'ended';
    const isMe = sid === mySeatId;
    const pips = Array.from({ length: state.winsNeeded }, (_, i) => {
      return `<span class="cl-pip ${i < wins ? 'is-won' : ''}"></span>`;
    }).join('');
    return `
      <div class="cl-player-pill ${active ? 'is-active' : ''}" data-motion-key="cl-p-${UI.escapeHtml(sid)}">
        <span class="cl-player-name">
          <span style="color:var(--dp-brass);margin-right:5px;">${UI.escapeHtml(p.avatar)}</span>
          ${UI.escapeHtml(p.name)}${isMe ? (lang === 'zh' ? ' (你)' : ' (You)') : ''}
        </span>
        <span class="cl-win-pips">${pips} <strong>${wins}/${state.winsNeeded}</strong></span>
      </div>
    `;
  };

  // Proof badges
  const proofChips =
    showPathsNow && activeSolution?.paths
      ? Object.entries(activeSolution.paths)
          .map(([cid, path]) => {
            const dot = cid === 'X' ? '#475569' : cid === 'Y' ? '#d4af6a' : colorHexForTheme(cid);
            return `<span class="cl-proof-chip"><span class="cl-proof-dot" style="background:${dot};"></span>${UI.escapeHtml(cid)}: ${path.length}✓</span>`;
          })
          .join('')
      : '';

  const html = `
    <div class="cl-root" data-motion-key="cl-root">
      <!-- Scoreboard Header -->
      <div class="cl-header" data-motion-key="cl-header">
        ${renderPlayerCard(p0Id)}
        <div class="cl-center-meta">
          <span class="cl-map-label">${UI.escapeHtml(I18n.t(state.mapName))}</span>
          <span class="cl-turn-sub">
            ${
              state.phase === 'ended'
                ? lang === 'zh'
                  ? '总决赛 R2 已决出胜负'
                  : 'FINAL MATCH 2 CONCLUDED'
                : state.phase === 'choose_order'
                ? lang === 'zh'
                  ? '败者选先后手阶段'
                  : 'LOSER PICKS TURN ORDER'
                : lang === 'zh'
                ? `第 ${state.turnNumber} 手 · ${state.turnNumber === 1 ? '首手放 1 子' : '每手放 2 枚不同色'} · 余空 ${emptyCount}`
                : `Turn ${state.turnNumber} · ${state.turnNumber === 1 ? 'Place 1 Piece' : 'Place 2 Diff Colors'} · ${emptyCount} open`
            }
          </span>
        </div>
        ${renderPlayerCard(p1Id)}
      </div>

      ${
        state.phase === 'choose_order'
          ? `
            <div class="cl-order-chooser" data-motion-key="cl-order-chooser">
              <span class="dp-badge">${lang === 'zh' ? `第 ${state.roundIndex + 1} 盘结束 · 败者选先后手` : `ROUND ${state.roundIndex + 1} COMPLETE · ORDER PICK`}</span>
              <h3 style="margin:0;font-family:var(--dp-font-display);color:var(--dp-brass-bright);">
                ${
                  isMyOrderChoice
                    ? lang === 'zh'
                      ? '由你决定下一盘的先手或后手！'
                      : 'Choose whether to play 1st or 2nd in the next round!'
                    : lang === 'zh'
                    ? `等待 ${UI.escapeHtml(activePlayerName)} 选择下一盘先后手…`
                    : `Waiting for ${UI.escapeHtml(activePlayerName)} to pick turn order...`
                }
              </h3>
              ${
                isMyOrderChoice
                  ? `
                    <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin-top:4px;">
                      <button type="button" class="dp-btn dp-btn-primary" id="cl-pick-first">
                        ${lang === 'zh' ? '我执先手（首手放 1 子）' : 'Play First (1 Piece Opening)'}
                      </button>
                      <button type="button" class="dp-btn" id="cl-pick-second">
                        ${lang === 'zh' ? '我执后手（次手放 2 子）' : 'Play Second (2 Pieces Reply)'}
                      </button>
                    </div>
                  `
                  : ''
              }
            </div>
          `
          : ''
      }

      <div class="cl-arena">
        <!-- Left: Architectural Finale Grid + SVG Disjoint Path Overlay -->
        <div class="cl-board-card" data-motion-key="cl-board-card">
          <div class="cl-board-topbar">
            <span style="font-size:13px;font-weight:600;color:var(--dp-ink);">
              ${
                state.phase === 'ended'
                  ? lang === 'zh'
                    ? '✦ 终局拓扑盘面'
                    : '✦ Final Topology Board'
                  : isMyTurn
                  ? lang === 'zh'
                    ? `轮到你落子：请在棋盘放置 ${requiredCount} 枚${requiredCount === 2 ? '不同颜色' : ''}棋子`
                    : `Your Turn: Place ${requiredCount} piece${requiredCount === 2 ? 's of DIFFERENT colors' : ''}`
                  : lang === 'zh'
                  ? `等待 ${UI.escapeHtml(activePlayerName)} 思考落子…`
                  : `Waiting for ${UI.escapeHtml(activePlayerName)}...`
              }
            </span>
            <button
              type="button"
              class="dp-btn dp-btn-sm ${showPathsNow ? 'dp-btn-primary' : ''}"
              id="cl-toggle-proof"
            >
              ${
                showPathsNow
                  ? lang === 'zh'
                    ? '⚡ 光纤连线证明：开'
                    : '⚡ Path Proof: ON'
                  : lang === 'zh'
                  ? '⚡ 查看 ≥6格 连线证明'
                  : '⚡ Inspect ≥6-Cell Proof'
              }
            </button>
          </div>

          <div class="cl-board-wrap">
            <div
              class="cl-grid"
              id="cl-grid"
              data-motion-key="cl-grid-${state.roundIndex}"
              style="grid-template-columns:repeat(${N},minmax(0,1fr));grid-template-rows:repeat(${N},minmax(0,1fr));"
            >
              ${cellsHtml.join('')}
            </div>
            ${showPathsNow ? buildPathsSvg(N, activeSolution) : ''}
          </div>

          ${
            proofChips
              ? `<div class="cl-proof-legend" data-motion-key="cl-proof-legend">${proofChips}</div>`
              : ''
          }
        </div>

        <!-- Right: 14-Color Jewel Palette + Staging Controls -->
        <div class="cl-side-dock">
          ${
            uiState.errorMsg
              ? `<div class="cl-banner is-error" id="cl-error-banner" data-motion-key="cl-error-banner">${UI.escapeHtml(uiState.errorMsg[lang])}</div>`
              : ''
          }

          <div class="cl-card" data-motion-key="cl-palette-card">
            <div class="cl-card-title">
              <span>🎨 ${lang === 'zh' ? '14 色棋子库 (A–N)' : '14-COLOR JEWEL POOL (A–N)'}</span>
              <span>${lang === 'zh' ? '每色 2 枚' : '2 EACH'}</span>
            </div>

            <div class="cl-palette-grid">
              ${COLOR_PALETTE.map((c) => {
                const rem = counts[c.id] || 0;
                const lockedSameTurn = requiredCount === 2 && stagedColorSet.has(c.id);
                const selected = isMyTurn && uiState.selectedColorId === c.id && rem > 0 && !lockedSameTurn;
                const hex = colorHexForTheme(c.id);
                return `
                  <button
                    type="button"
                    class="cl-color-btn ${selected ? 'is-selected' : ''} ${rem <= 0 ? 'is-depleted' : ''} ${lockedSameTurn ? 'is-locked-turn' : ''}"
                    data-pick-color="${c.id}"
                    data-motion-key="cl-pal-${c.id}"
                    ${!isMyTurn || rem <= 0 || lockedSameTurn ? 'disabled' : ''}
                    title="${UI.escapeHtml(c.name[lang])} (${rem}/2)"
                  >
                    <span class="cl-swatch" style="background:${hex};">${c.id}</span>
                    <span class="cl-swatch-count">${rem}/2</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="cl-card" data-motion-key="cl-stage-card">
            <div class="cl-card-title">
              <span>📍 ${lang === 'zh' ? '本手待确认落子' : 'STAGED PLACEMENTS'}</span>
              <span>${uiState.staged.length} / ${requiredCount}</span>
            </div>

            <div class="cl-staged-slots">
              ${Array.from({ length: requiredCount }, (_, idx) => {
                const st = uiState.staged[idx];
                if (!st) {
                  return `
                    <div class="cl-staged-chip" data-motion-key="cl-st-${idx}">
                      <span>#${idx + 1} ${lang === 'zh' ? '点击空位放置' : 'Click board cell'}</span>
                    </div>
                  `;
                }
                return `
                  <div class="cl-staged-chip is-ready" data-motion-key="cl-st-${idx}">
                    <span style="display:inline-flex;align-items:center;gap:6px;">
                      <span class="cl-swatch" style="width:18px;height:18px;font-size:10px;background:${colorHexForTheme(st.colorId)};">${st.colorId}</span>
                      <span>(R${st.r + 1},C${st.c + 1})</span>
                    </span>
                    <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" data-unstage="${idx}" style="min-height:24px;padding:2px 6px;">✕</button>
                  </div>
                `;
              }).join('')}
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
              <button
                type="button"
                class="dp-btn dp-btn-primary"
                id="cl-commit-btn"
                style="flex:1;"
                ${!isMyTurn || uiState.staged.length !== requiredCount ? 'disabled' : ''}
              >
                ✦ ${lang === 'zh' ? '确认落子并校验拓扑' : 'Commit & Verify ≥6-Cell Links'}
              </button>
              <button
                type="button"
                class="dp-btn dp-btn-ghost"
                id="cl-clear-staged"
                ${!isMyTurn || uiState.staged.length === 0 ? 'disabled' : ''}
              >
                ${lang === 'zh' ? '撤回' : 'Clear'}
              </button>
            </div>

            ${
              isMyTurn
                ? `
                  <button type="button" class="dp-btn dp-btn-sm dp-btn-danger" id="cl-concede-btn" style="align-self:flex-end;">
                    ${lang === 'zh' ? '无路可走 · 认输本盘' : 'Deadlocked · Concede Round'}
                  </button>
                `
                : ''
            }
          </div>

          <div class="cl-card" data-motion-key="cl-rules-mini">
            <div class="cl-card-title">
              <span>🧭 ${lang === 'zh' ? '拓扑铁律速查' : 'TOPOLOGY LAWS'}</span>
              <span>≥ ${MIN_PATH_CELLS} CELLS</span>
            </div>
            <ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--dp-ink-muted);line-height:1.55;">
              <li>${lang === 'zh' ? '首手放 1 子，之后每回合必须放 2 枚「不同颜色」棋子。' : 'Turn 1 places 1 piece; every turn after places 2 DIFFERENT colors.'}</li>
              <li>${lang === 'zh' ? '全盘每对同色（含黑 X / 白 Y 锚点）须能由互不交叉的正交路径连通。' : 'Every color pair (incl. X/Y anchors) must link via non-crossing orthogonal paths.'}</li>
              <li>${lang === 'zh' ? '每条路径含两端棋子在内至少占 6 格！逼死对手即赢下本盘。' : 'Every path MUST span ≥ 6 cells (inclusive of endpoints)! Trap your rival to win.'}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  `;

  Motion.patchDOM(container, html);
}

function setupDelegatedHandlers(container) {
  if (uiState.delegatedRoot === container) return;
  uiState.delegatedRoot = container;

  Motion.delegate(
    container,
    'click',
    'button',
    async (_e, btn) => {
      if (!latestCtx) return;
      const { state, mySeatId, dispatch, sfx, ui, lang, isSpectator } = latestCtx;

      if (btn.id === 'cl-toggle-proof') {
        sfx.play('click');
        uiState.showProof = !uiState.showProof;
        renderStage(container, latestCtx);
        return;
      }

      if (isSpectator) return;

      if (btn.id === 'cl-pick-first') {
        sfx.play('reveal');
        dispatch({ type: 'CHOOSE_ORDER', payload: { choice: 'first' } });
        return;
      }
      if (btn.id === 'cl-pick-second') {
        sfx.play('reveal');
        dispatch({ type: 'CHOOSE_ORDER', payload: { choice: 'second' } });
        return;
      }

      const isMyTurn = state.phase === 'playing' && state.currentTurnSeatId === mySeatId;
      if (!isMyTurn) return;

      const requiredCount = state.turnNumber === 1 ? 1 : 2;

      if (btn.dataset.pickColor) {
        sfx.play('click');
        uiState.selectedColorId = btn.dataset.pickColor;
        uiState.errorMsg = null;
        uiState.violationCells.clear();
        renderStage(container, latestCtx);
        return;
      }

      if (btn.dataset.unstage !== undefined) {
        sfx.play('click');
        const idx = Number(btn.dataset.unstage);
        uiState.staged.splice(idx, 1);
        uiState.errorMsg = null;
        uiState.violationCells.clear();
        renderStage(container, latestCtx);
        return;
      }

      if (btn.id === 'cl-clear-staged') {
        sfx.play('click');
        uiState.staged = [];
        uiState.errorMsg = null;
        uiState.violationCells.clear();
        renderStage(container, latestCtx);
        return;
      }

      if (btn.dataset.clCell) {
        const [r, c] = btn.dataset.clCell.split(',').map(Number);
        // Clicking an already-staged cell unstages it
        const existingIdx = uiState.staged.findIndex((s) => s.r === r && s.c === c);
        if (existingIdx !== -1) {
          sfx.play('click');
          uiState.staged.splice(existingIdx, 1);
          uiState.errorMsg = null;
          uiState.violationCells.clear();
          renderStage(container, latestCtx);
          return;
        }
        if (state.board[r][c] !== null) return;
        if (uiState.staged.length >= requiredCount) {
          sfx.play('error');
          Motion.shake(btn);
          return;
        }
        const cid = uiState.selectedColorId;
        if (requiredCount === 2 && uiState.staged.some((s) => s.colorId === cid)) {
          sfx.play('error');
          Motion.shake(btn);
          uiState.errorMsg = {
            zh: '本回合的 2 枚棋子必须是不同颜色！请在右侧切换另一种颜色。',
            en: 'Both pieces placed in one turn must be DIFFERENT colors! Pick another color.',
          };
          renderStage(container, latestCtx);
          return;
        }
        sfx.play('tilePlace');
        uiState.staged.push({ r, c, colorId: cid });
        uiState.errorMsg = null;
        uiState.violationCells.clear();
        renderStage(container, latestCtx);
        return;
      }

      if (btn.id === 'cl-commit-btn') {
        if (uiState.staged.length !== requiredCount) return;
        // Pre-validate locally for crisp crimson violation highlight + shake!
        const testBoard = state.board.map((row) => row.slice());
        for (const s of uiState.staged) testBoard[s.r][s.c] = s.colorId;
        const check = solveDisjointPaths(testBoard);
        if (!check.solvable) {
          sfx.play('error');
          uiState.violationCells = new Set(uiState.staged.map((s) => `${s.r},${s.c}`));
          const blk = check.blockingColors?.length ? ` (${check.blockingColors.join(', ')})` : '';
          uiState.errorMsg =
            check.reason === 'capacity'
              ? {
                  zh: '拓扑违例！剩余空位总容量已不足以维持所有颜色 ≥ 6 格互不交叉连线。请换位置重试！',
                  en: 'Topology Violation! Not enough open cells remain to keep all colors linked in ≥6-cell disjoint paths.',
                }
              : {
                  zh: `拓扑违例！落子后颜色${blk}无法再以 ≥ 6 格互不交叉路径连通。请调整落子！`,
                  en: `Topology Violation! Color${blk} can no longer connect via a ≥6-cell non-crossing path. Adjust placement!`,
                };
          renderStage(container, latestCtx);
          Motion.shake(container.querySelector('#cl-error-banner'));
          for (const st of uiState.staged) {
            Motion.shake(container.querySelector(`[data-motion-key="cl-cell-${st.r}-${st.c}"]`));
          }
          return;
        }

        const placements = uiState.staged.slice();
        uiState.staged = [];
        uiState.errorMsg = null;
        uiState.violationCells.clear();
        sfx.play('pieceGain');
        const res = await dispatch({ type: 'COMMIT_MOVE', payload: { placements } });
        if (!res?.ok) {
          sfx.play('error');
          ui.toast(res?.reason || 'Illegal move', 'error');
        }
        return;
      }

      if (btn.id === 'cl-concede-btn') {
        const ok = await ui.confirm(
          lang === 'zh' ? '认输本小局？' : 'Concede This Round?',
          lang === 'zh'
            ? '若确认无法再落下合法的 2 枚不同色棋子，对手将赢得本小局（三局两胜中败者可在下盘选先后手）。'
            : 'If no legal 2-color move remains, your opponent wins this round (in Bo3 you pick 1st/2nd next round).'
        );
        if (ok) {
          sfx.play('eliminate');
          uiState.staged = [];
          dispatch({ type: 'CONCEDE_ROUND' });
        }
      }
    },
    'cl-click'
  );
}

Theme.onChange(() => {
  if (latestStageEl && latestCtx) renderStage(latestStageEl, latestCtx);
});

mountGame({
  config: {
    id: 'color-link',
    title: { zh: '色彩连线', en: 'Color Link', ko: '컬러 링크' },
    category: 'FINAL',
    episode: 'EP 14',
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    hasHiddenInfo: false,
    optionsSchema: [
      {
        key: 'matchFormat',
        label: { zh: '赛制', en: 'Match Format' },
        type: 'select',
        default: 'bo3',
        choices: [
          { value: 'bo3', label: { zh: '三局两胜（原剧总决赛标准）', en: 'Best of 3 (Original Finale)' } },
          { value: 'single', label: { zh: '单盘决胜（快速对局）', en: 'Single Round (Quick Duel)' } },
        ],
      },
      {
        key: 'turnTimeSec',
        label: { zh: '每手思考限时', en: 'Turn Timer' },
        type: 'select',
        default: '90',
        choices: [
          { value: '90', label: { zh: '90 秒（标准）', en: '90s (Standard)' } },
          { value: '180', label: { zh: '180 秒（原剧 3 分钟）', en: '180s (Original 3 Min)' } },
        ],
      },
    ],
    rulesSummary: {
      zh: `### 总决赛第 2 场：色彩连线（EP 14 · 1v1）
- **棋子与地图**：14 种高对比色（\`A–N\` 各 2 枚，共 28 枚）+ 盘面预设黑锚 \`X\` / 白锚 \`Y\` 与斜线障碍格。三局两胜（8×8 → 9×9 → 10×10），次盘起由**上一盘败者**决定先手或后手。
- **落子节奏**：第 1 手先手仅放 **1 枚**棋子；从第 2 手起，每回合必须向空位放入 **2 枚颜色互不相同的棋子**。
- **三大拓扑铁律**：每次落子后，全盘必须仍存在至少一组满足以下条件的连线解：
  1. 每一对同色棋子（含预设 \`X\`/\`Y\`）均可通过上下左右正交路径连通；
  2. 每条路径**包含两端棋子在内至少占 \`6\` 格**（紧邻同色也必须绕弯走够 6 格！）；
  3. 所有颜色路径**严格互不交叉、不共享格、不穿障碍**，且所有孤立单子仍保留 ≥6 格配对空间。
- **胜负判定**：内置高速精准拓扑裁判，落子破坏可解性即刻警报拒绝；逼迫对手陷入零合法步绝路（或超时/认输）即赢得本盘！点击「查看 ≥6格 连线证明」可随时观赏光纤路径图。`,
      en: `### Grand Finale Match 2: Color Link (EP 14 · 1v1)
- **Pieces & Maps**: 14 color pairs (\`A–N\`, 28 pieces) plus preset \`X\`/\`Y\` anchor pairs and diagonal obstacles across 3 curated Finale boards (8×8 → 9×9 → 10×10). Best of 3 — the previous round's loser chooses 1st or 2nd!
- **Turn Cadence**: Opening turn places **1 piece**; every subsequent turn places **2 pieces of DIFFERENT colors**.
- **Three Topology Laws**: After every move, the board MUST remain globally solvable with:
  1. Every color pair (including \`X\`/\`Y\`) linked by an orthogonal path;
  2. Every path spanning **at least \`6\` cells** (inclusive of both endpoints);
  3. Zero crossings, zero shared cells, zero obstacles — and every singleton piece must retain disjoint ≥6-cell room to pair.
- **Victory**: Built-in exact vertex-disjoint solver verifies every move in real time. Trap your opponent with zero legal moves (or timeout/concede) to win the round! Toggle **Inspect ≥6-Cell Proof** anytime to view the luminous routing overlay.`,
    },
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render(container, ctx) {
    const ev = ctx.lastEvent;
    const evKey = ev ? `${ev.type}-${ev.ts || ''}-${ctx.state.roundIndex}-${ctx.state.turnNumber}` : null;
    if (ev && evKey !== uiState.lastEventKey) {
      uiState.lastEventKey = evKey;
      if (ev.type === 'MATCH_START' || ev.type === 'ROUND_START') {
        uiState.staged = [];
        uiState.errorMsg = null;
        uiState.violationCells.clear();
        uiState.showProof = false;
      } else if (ev.type === 'MOVE_COMMITTED') {
        uiState.staged = [];
        uiState.errorMsg = null;
        uiState.violationCells.clear();
        if (ev.seatId !== ctx.mySeatId) ctx.sfx.play('tilePlace');
      } else if (ev.type === 'ROUND_WIN') {
        uiState.staged = [];
        uiState.showProof = true;
        ctx.sfx.play(ev.winnerSeatId === ctx.mySeatId ? 'victory' : 'eliminate');
        const wName = ctx.state.players[ev.winnerSeatId]?.name || ev.winnerSeatId;
        ctx.log(
          ctx.lang === 'zh' ? `✦ ${wName} 赢得本盘色彩连线！` : `✦ ${wName} wins the round!`,
          'alert'
        );
      }
    }

    renderStage(container, ctx);
  },
});
