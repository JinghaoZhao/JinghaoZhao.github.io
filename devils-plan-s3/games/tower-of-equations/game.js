import { mountGame, SFX, UI, Motion, Theme } from '../../shared/sdk.js';
import {
  GameRules,
  COL_NAMES,
  evaluateColumn,
  isValidTowerMove,
} from './rules.js';

// Bespoke magnetic steel block click & flip swoosh Web Audio SFX
let audioCtx = null;
function getAudio() {
  if (SFX.isMuted() || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playMagneticClack(flipped = false) {
  const ac = getAudio();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = flipped ? 'sawtooth' : 'triangle';
  osc.frequency.setValueAtTime(flipped ? 920 : 620, now);
  osc.frequency.exponentialRampToValueAtTime(flipped ? 280 : 170, now + 0.08);
  g.gain.setValueAtTime(0.15, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
  osc.connect(g).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.1);
}

// Local UI state across renders
const uiState = {
  bidMoves: 3,
  selectedFromCol: null,
  selectedCount: 1,
  flipped: false,
  hoverToCol: null,
  lastEventKey: '',
  prevScores: {},
  prevTargetVal: null,
};

let latestContainer = null;
let latestCtx = null;

function blockToneClass(block) {
  if (block.kind === 'num') return 'is-num';
  if (block.op === '×' || block.op === '÷') return 'is-muldiv';
  return 'is-addsub';
}

function formatMoveStep(mv, isZh) {
  const from = COL_NAMES[mv.fromCol];
  const to = COL_NAMES[mv.toCol];
  const mode = mv.flipped ? (isZh ? '↕翻转' : '↕FLIP') : isZh ? '平移' : 'MOVE';
  return isZh
    ? `${from} 顶 ${mv.count} 块 → ${to} (${mode})`
    : `${from} top ${mv.count} → ${to} (${mode})`;
}

function bindDelegatesOnce(container) {
  Motion.delegate(container, 'click', '[data-bid-num]', (e, btn) => {
    if (!latestCtx || btn.disabled) return;
    latestCtx.sfx.play('click');
    uiState.bidMoves = Number(btn.dataset.bidNum);
    renderGame(container, latestCtx);
  }, 'toe-bid-num');

  Motion.delegate(container, 'click', '#toe-buzz-bid', async (e, btn) => {
    if (!latestCtx || btn.disabled) return;
    const res = await latestCtx.dispatch({ type: 'BID_MOVES', payload: { moves: uiState.bidMoves } });
    if (!res.ok) {
      Motion.shake(btn);
      latestCtx.ui.toast(res.reason, 'error');
    }
  }, 'toe-buzz-bid');

  Motion.delegate(container, 'click', '#toe-pass-bid', async () => {
    if (!latestCtx) return;
    const res = await latestCtx.dispatch({ type: 'PASS_BID' });
    if (!res.ok) latestCtx.ui.toast(res.reason, 'error');
  }, 'toe-pass-bid');

  Motion.delegate(container, 'click', '#toe-undercut-btn', async (e, btn) => {
    if (!latestCtx || btn.disabled) return;
    const res = await latestCtx.dispatch({ type: 'UNDERCUT_BID', payload: { moves: uiState.bidMoves } });
    if (!res.ok) {
      Motion.shake(btn);
      latestCtx.ui.toast(res.reason, 'error');
    }
  }, 'toe-undercut-btn');

  Motion.delegate(container, 'click', '#toe-pass-undercut', async () => {
    if (!latestCtx) return;
    const res = await latestCtx.dispatch({ type: 'PASS_UNDERCUT' });
    if (!res.ok) latestCtx.ui.toast(res.reason, 'error');
  }, 'toe-pass-undercut');

  Motion.delegate(container, 'click', '[data-pick-block]', (e, el) => {
    if (!latestCtx) return;
    const st = latestCtx.state;
    const isMyExec = st.phase === 'executing' && latestCtx.mySeatId && st.executorSeatId === latestCtx.mySeatId;
    if (!isMyExec) return;
    const [colIdx, idxFromBottom] = el.dataset.pickBlock.split(':').map(Number);
    const colLen = st.columns[colIdx].length;
    const count = colLen - idxFromBottom;

    // If user clicked a DIFFERENT column while already holding a lifted stack -> DROP IT THERE!
    if (uiState.selectedFromCol !== null && uiState.selectedFromCol !== colIdx) {
      executeDrop(colIdx);
      return;
    }

    latestCtx.sfx.play('click');
    if (uiState.selectedFromCol === colIdx && uiState.selectedCount === count) {
      uiState.selectedFromCol = null;
    } else {
      uiState.selectedFromCol = colIdx;
      uiState.selectedCount = count;
    }
    renderGame(container, latestCtx);
  }, 'toe-pick-block');

  Motion.delegate(container, 'click', '[data-col-drop-area]', (e, el) => {
    if (!latestCtx) return;
    if (e.target.closest('[data-pick-block]')) return;
    const st = latestCtx.state;
    const isMyExec = st.phase === 'executing' && latestCtx.mySeatId && st.executorSeatId === latestCtx.mySeatId;
    if (!isMyExec || uiState.selectedFromCol === null) return;
    executeDrop(Number(el.dataset.colDropArea));
  }, 'toe-col-drop-area');

  Motion.delegate(container, 'click', '[data-drop-col]', (e, btn) => {
    if (!latestCtx || btn.disabled) return;
    executeDrop(Number(btn.dataset.dropCol));
  }, 'toe-drop-col');

  Motion.delegate(container, 'click', '#toe-toggle-flip', () => {
    if (!latestCtx) return;
    latestCtx.sfx.play('cardFlip');
    uiState.flipped = !uiState.flipped;
    renderGame(container, latestCtx);
  }, 'toe-toggle-flip');

  Motion.delegate(container, 'click', '#toe-clear-pick', () => {
    if (!latestCtx) return;
    latestCtx.sfx.play('click');
    uiState.selectedFromCol = null;
    uiState.flipped = false;
    renderGame(container, latestCtx);
  }, 'toe-clear-pick');

  Motion.delegate(container, 'click', '#toe-forfeit', async () => {
    if (!latestCtx) return;
    const res = await latestCtx.dispatch({ type: 'FORFEIT_EXECUTION' });
    if (!res.ok) latestCtx.ui.toast(res.reason, 'error');
  }, 'toe-forfeit');

  Motion.delegate(container, 'click', '#toe-next-round', () => {
    if (!latestCtx) return;
    latestCtx.dispatch({ type: 'NEXT_ROUND' });
  }, 'toe-next-round');
}

async function executeDrop(toCol) {
  if (!latestCtx || uiState.selectedFromCol === null) return;
  const move = {
    fromCol: uiState.selectedFromCol,
    count: uiState.selectedCount,
    toCol,
    flipped: uiState.flipped,
  };
  const res = await latestCtx.dispatch({ type: 'MAKE_MOVE', payload: move });
  if (!res.ok) {
    Motion.shake(latestContainer?.querySelector('.toe-columns-stage'));
    latestCtx.ui.toast(res.reason, 'error');
  } else {
    uiState.selectedFromCol = null;
    uiState.flipped = false;
  }
}

function renderGame(container, ctx) {
  latestContainer = container;
  latestCtx = ctx;
  bindDelegatesOnce(container);

  const { state, mySeatId, lang, lastEvent, sfx } = ctx;
  const isZh = lang === 'zh';

  // SFX triggers
  const evKey = `${state.roundNumber}-${state.phase}-${state.currentBidMoves}-${state.movesUsed}`;
  if (evKey !== uiState.lastEventKey) {
    uiState.lastEventKey = evKey;
    if (lastEvent?.type === 'BID_MOVES') sfx.play('bid');
    else if (lastEvent?.type === 'UNDERCUT_BID') sfx.play('reveal');
    else if (lastEvent?.type === 'MAKE_MOVE') playMagneticClack(Boolean(lastEvent.move?.flipped));
    else if (lastEvent?.type === 'ROUND_WIN') sfx.play('pieceGain');
    else if (lastEvent?.type === 'ROUND_FAIL') sfx.play('eliminate');
    if (state.phase !== 'executing') {
      uiState.selectedFromCol = null;
      uiState.flipped = false;
    }
  }

  const bestBidder = state.players.find((p) => p.seatId === state.bestBidderSeatId);
  const executor = state.players.find((p) => p.seatId === state.executorSeatId);
  const isMyExec = state.phase === 'executing' && mySeatId && state.executorSeatId === mySeatId;
  const canUndercut =
    state.phase === 'undercut' &&
    mySeatId &&
    mySeatId !== state.bestBidderSeatId &&
    !state.undercutUsedSeatIds.includes(mySeatId) &&
    !state.undercutPassedSeatIds.includes(mySeatId) &&
    state.currentBidMoves > 1;

  // Clamp default bid chip cleanly in undercut mode
  if (canUndercut && uiState.bidMoves >= state.currentBidMoves) {
    uiState.bidMoves = Math.max(1, state.currentBidMoves - 1);
  }
  if (state.phase === 'bidding' && (uiState.bidMoves < 1 || uiState.bidMoves > 8)) {
    uiState.bidMoves = 3;
  }

  // Banner headline
  let headline = '';
  let bannerCls = '';
  if (state.phase === 'bidding') {
    headline = isZh
      ? `🔔 第 ${state.roundNumber} 轮竞标：心算最少步数，拍铃抢夺搭塔权！`
      : `🔔 Round ${state.roundNumber} Bidding: Calculate min moves & buzz in!`;
  } else if (state.phase === 'undercut') {
    bannerCls = 'is-undercut';
    headline = isZh
      ? `🔥 压价窗口！${bestBidder?.name || ''} 报价 ${state.currentBidMoves} 步 — 谁敢报更少？（失败 -2 分）`
      : `🔥 UNDERCUT WINDOW! ${bestBidder?.name || ''} bid ${state.currentBidMoves} — anyone go lower? (-2 on fail)`;
  } else if (state.phase === 'executing') {
    bannerCls = 'is-executing';
    headline = isMyExec
      ? isZh
        ? `🏗️ 你的搭塔时间！剩余 ${state.movesBudget - state.movesUsed} / ${state.movesBudget} 步（点选柱顶任意砖块抓取）`
        : `🏗️ YOUR EXECUTION! ${state.movesBudget - state.movesUsed} / ${state.movesBudget} move(s) left — click any block to lift top stack`
      : isZh
      ? `🏗️ ${executor?.name || ''} 正在实战搭塔（${state.movesUsed}/${state.movesBudget} 步）...`
      : `🏗️ ${executor?.name || ''} is stacking (${state.movesUsed}/${state.movesBudget} moves)...`;
  } else if (state.phase === 'round_result') {
    bannerCls = state.roundResult?.outcome === 'success' ? 'is-success' : 'is-fail';
    headline = isZh ? state.roundResult?.reasonZh || '' : state.roundResult?.reasonEn || '';
  } else {
    headline = isZh ? '🏆 等式之塔对局结束！' : '🏆 Tower of Equations Concluded!';
  }

  // Compute lifted preview stack if player selected blocks during execution
  const liftedPreview =
    isMyExec && uiState.selectedFromCol !== null
      ? (() => {
          const src = state.columns[uiState.selectedFromCol];
          if (!src || uiState.selectedCount > src.length) return [];
          const sl = src.slice(src.length - uiState.selectedCount);
          return uiState.flipped ? sl.slice().reverse() : sl;
        })()
      : [];

  const maxLines = Math.max(6, ...state.columns.map((c) => c.length));

  const html = `
    <div data-motion-key="toe-arena" class="toe-arena">
      <!-- Top Telemetry Banner -->
      <div data-motion-key="toe-banner" class="toe-banner ${bannerCls}">
        <div class="toe-headline">${UI.escapeHtml(headline)}</div>
        <div class="toe-target-cluster">
          <span class="toe-target-pill">
            <span>${isZh ? '目标值' : 'TARGET'}</span>
            <strong id="toe-target-num" data-dp-num>${state.targetValue}</strong>
          </span>
          <span class="toe-target-pill is-height">
            <span>${isZh ? '目标层高' : 'HEIGHT'}</span>
            <strong>${state.targetHeight}F</strong>
          </span>
          ${
            state.currentBidMoves !== null
              ? `<span class="toe-target-pill is-moves">
                  <span>${state.phase === 'executing' ? (isZh ? '步数' : 'MOVES') : isZh ? '当前最低' : 'BEST BID'}</span>
                  <strong>${state.phase === 'executing' ? `${state.movesUsed}/${state.movesBudget}` : `${state.currentBidMoves}`}</strong>
                </span>`
              : ''
          }
        </div>
      </div>

      <!-- 4-Column Cold-Steel Magnetic Tower Rack -->
      <section data-motion-key="toe-rack-card" class="toe-rack-card">
        <div class="toe-rack-header">
          <span>
            <strong style="color:var(--dp-brass-bright);">■</strong> ${isZh ? '纯数顶砖 (2,3,5,7)' : 'Pure Num (Top)'}
            &nbsp;·&nbsp;
            <strong style="color:var(--dp-cyan);">■</strong> ${isZh ? '加减砖 (+/−)' : 'Add/Sub'}
            &nbsp;·&nbsp;
            <strong style="color:var(--dp-crimson-bright);">■</strong> ${isZh ? '乘除砖 (×/÷ 优先)' : 'Mul/Div (PEMDAS)'}
          </span>
          <span class="dp-tabular" style="font-family:var(--dp-font-mono);">
            ${isZh ? `从上到下先乘除后加减 · 严控 ${state.targetHeight} 层` : `Top→Bottom PEMDAS · Exact ${state.targetHeight}F`}
          </span>
        </div>

        <div data-motion-key="toe-columns-stage" class="toe-columns-stage">
          <!-- Laser Height Calibration Gridlines -->
          <div class="toe-laser-lines" aria-hidden="true">
            ${Array.from({ length: maxLines }, (_, idx) => {
              const floor = idx + 1;
              return `<div class="toe-laser-row ${floor === state.targetHeight ? 'is-target-line' : ''}"><span class="toe-laser-tag">${floor}F</span></div>`;
            }).join('')}
          </div>

          ${state.columns
            .map((col, colIdx) => {
              const ev = evaluateColumn(col);
              const isMatched =
                ev.valid && ev.isInteger && ev.exactInt === state.targetValue && ev.height === state.targetHeight;
              const isSource = isMyExec && uiState.selectedFromCol === colIdx;
              const canDropHere =
                isMyExec &&
                uiState.selectedFromCol !== null &&
                isValidTowerMove(state.columns, {
                  fromCol: uiState.selectedFromCol,
                  count: uiState.selectedCount,
                  toCol: colIdx,
                  flipped: uiState.flipped,
                });

              const valSummary = ev.valid
                ? `= ${ev.displayVal}`
                : col.length === 0
                ? isZh
                  ? '空柱'
                  : 'Empty'
                : ev.reason === 'top_not_num'
                ? isZh
                  ? '顶层非纯数'
                  : 'Top ≠ Num'
                : isZh
                ? '中间含纯数'
                : 'Inner Num';

              return `
                <div data-motion-key="toe-col-${colIdx}" class="toe-col ${isSource ? 'is-source' : ''} ${canDropHere ? 'is-drop-ready' : ''} ${isMatched ? 'is-matched' : ''}">
                  <div class="toe-col-stack" data-col-drop-area="${colIdx}">
                    ${col
                      .map((b, idxFromBottom) => {
                        const isSelected =
                          isSource && idxFromBottom >= col.length - uiState.selectedCount;
                        const rankFromTop = col.length - idxFromBottom;
                        return `
                          <div
                            data-motion-key="toe-blk-${b.id}"
                            class="toe-block ${blockToneClass(b)} ${isMyExec ? 'is-clickable' : ''} ${isSelected ? 'is-selected' : ''}"
                            data-pick-block="${colIdx}:${idxFromBottom}"
                          >
                            <span>${UI.escapeHtml(b.label)}</span>
                            ${isMyExec ? `<span class="toe-block-badge">${rankFromTop}</span>` : ''}
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                  <div class="toe-col-foot">
                    <div class="toe-col-label">
                      <span>${isZh ? `塔 ${COL_NAMES[colIdx]}` : `COL ${COL_NAMES[colIdx]}`}</span>
                      <span>${col.length}F</span>
                    </div>
                    <div class="toe-col-val ${isMatched ? 'is-match' : !ev.valid ? 'is-invalid' : ''}" title="${UI.escapeHtml(ev.expr)}">
                      ${UI.escapeHtml(ev.valid ? `${ev.expr} ${valSummary}` : valSummary)}
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <!-- Tactile Execution Move Dock (Fixed Height -> 0 CLS!) -->
        <div data-motion-key="toe-move-dock" class="toe-move-dock">
          ${
            isMyExec
              ? uiState.selectedFromCol !== null
                ? `
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span class="dp-badge">${isZh ? `已抓取 ${COL_NAMES[uiState.selectedFromCol]} 顶 ${uiState.selectedCount} 块` : `Lifted ${uiState.selectedCount} from ${COL_NAMES[uiState.selectedFromCol]}`}</span>
                    <button type="button" id="toe-toggle-flip" class="toe-flip-toggle ${uiState.flipped ? 'is-flipped' : ''}">
                      ↕ ${uiState.flipped ? (isZh ? '已开启上下翻转' : 'FLIPPED UPSIDE-DOWN') : isZh ? '正常平移 (点此翻转)' : 'Normal (Click to Flip)'}
                    </button>
                    <span style="font-family:var(--dp-font-mono);font-size:12px;color:var(--dp-ink-muted);">
                      ${isZh ? '落栈序(顶→底)：' : 'Top→Btm: '}<strong style="color:var(--dp-ink);">${liftedPreview.slice().reverse().map((b) => b.label).join(' ')}</strong>
                    </span>
                  </div>
                  <div class="toe-drop-btns">
                    ${COL_NAMES.map((nm, idx) => {
                      const ok = isValidTowerMove(state.columns, {
                        fromCol: uiState.selectedFromCol,
                        count: uiState.selectedCount,
                        toCol: idx,
                        flipped: uiState.flipped,
                      });
                      return `
                        <button type="button" class="dp-btn dp-btn-sm ${ok ? 'dp-btn-primary' : 'dp-btn-ghost'}" data-drop-col="${idx}" ${ok ? '' : 'disabled'}>
                          → ${nm}
                        </button>
                      `;
                    }).join('')}
                    <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="toe-clear-pick">✕</button>
                  </div>
                `
                : `
                  <div style="font-size:12.5px;color:var(--dp-cyan);font-weight:600;">
                    ${isZh ? '👆 点击任意塔柱中的某块砖，即可连同其上方砖块一起抓起（支持平移或 ↕ 上下翻转）' : '👆 Click any block in a column to lift it and everything above it (Normal or ↕ Flip)'}
                  </div>
                  <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="toe-forfeit">
                    ${isZh ? '放弃本轮' : 'Forfeit'}
                  </button>
                `
              : `
                <div style="font-size:12.5px;color:var(--dp-ink-muted);">
                  ${
                    state.phase === 'bidding'
                      ? isZh
                        ? '🧠 纯心算推演中（竞标结束前无法触碰塔块）— 切记乘除优先于加减！'
                        : '🧠 Mental calculation phase (blocks locked during bidding) — remember ×/÷ before +/−!'
                      : state.phase === 'undercut'
                      ? isZh
                        ? `⏳ 压价倒计时中：当前由 ${UI.escapeHtml(bestBidder?.name || '')} 持有 ${state.currentBidMoves} 步标权`
                        : `⏳ Undercut window: ${UI.escapeHtml(bestBidder?.name || '')} holds ${state.currentBidMoves} move(s)`
                      : state.phase === 'round_result'
                      ? isZh
                        ? '本轮结算完成，可查看右侧参考解或直接进入下一轮'
                        : 'Round settled — inspect the verified par solution on the right'
                      : isZh
                      ? `${UI.escapeHtml(executor?.name || '')} 正在操作磁力等式塔...`
                      : `${UI.escapeHtml(executor?.name || '')} is operating the equation rack...`
                  }
                </div>
              `
          }
        </div>
      </section>

      <!-- Right Console, Scoreboard & Broadcast Log -->
      <aside data-motion-key="toe-side-col" class="toe-side-col">
        <div data-motion-key="toe-console-card" class="toe-card">
          <div class="toe-card-title">
            <span>${isZh ? '抢铃竞标与结算台' : 'BUZZER & EXECUTION CONSOLE'}</span>
            <span class="dp-tabular" style="font-family:var(--dp-font-mono);color:var(--dp-ink-muted);">${isZh ? `目标 ${state.targetScore} 分` : `GOAL ${state.targetScore}`}</span>
          </div>

          ${
            state.phase === 'bidding'
              ? `
                <div style="font-size:12.5px;color:var(--dp-ink-muted);margin-bottom:4px;">
                  ${isZh ? '选择你承诺完成目标塔的最少移动步数（1 次移位或 ↕ 翻转均算 1 步）：' : 'Select your minimum-moves bid (Normal move or ↕ Flip = 1 move):'}
                </div>
                <div class="toe-bid-grid">
                  ${[1, 2, 3, 4, 5, 6, 7, 8]
                    .map(
                      (n) => `
                      <button type="button" class="toe-bid-chip ${uiState.bidMoves === n ? 'is-selected' : ''}" data-bid-num="${n}">
                        ${n}${isZh ? '步' : 'm'}
                      </button>
                    `
                    )
                    .join('')}
                </div>
                <button type="button" class="dp-btn dp-btn-primary" id="toe-buzz-bid" style="width:100%;min-height:44px;margin-bottom:8px;">
                  🔔 ${isZh ? `拍铃抢标：${uiState.bidMoves} 步完成！` : `BUZZ IN: ${uiState.bidMoves} MOVE(S)!`}
                </button>
                <button type="button" class="dp-btn dp-btn-ghost dp-btn-sm" id="toe-pass-bid" style="width:100%;">
                  ${isZh ? '本轮放弃抢标 (Pass)' : 'Pass This Round'}
                </button>
              `
              : state.phase === 'undercut'
              ? canUndercut
                ? `
                  <div style="font-size:12.5px;color:var(--dp-amber);font-weight:600;margin-bottom:4px;">
                    ${isZh ? `当前最低报价为 ${state.currentBidMoves} 步。每人限 1 次压价机会（抢标失败重罚 -2 分！）：` : `Current best bid is ${state.currentBidMoves}. Max 1 undercut per player (-2 pts if failed!):`}
                  </div>
                  <div class="toe-bid-grid">
                    ${Array.from({ length: state.currentBidMoves - 1 }, (_, i) => i + 1)
                      .map(
                        (n) => `
                        <button type="button" class="toe-bid-chip ${uiState.bidMoves === n ? 'is-selected' : ''}" data-bid-num="${n}">
                          ${n}${isZh ? '步' : 'm'}
                        </button>
                      `
                      )
                      .join('')}
                  </div>
                  <button type="button" class="dp-btn dp-btn-crimson" id="toe-undercut-btn" style="width:100%;min-height:44px;margin-bottom:8px;">
                    🔥 ${isZh ? `强行压价抢标：${uiState.bidMoves} 步！` : `UNDERCUT TO ${uiState.bidMoves} MOVE(S)!`}
                  </button>
                  <button type="button" class="dp-btn dp-btn-ghost dp-btn-sm" id="toe-pass-undercut" style="width:100%;">
                    ${isZh ? '不压价，让对方上场' : 'No Undercut (Pass)'}
                  </button>
                `
                : `
                  <div style="font-size:13px;color:var(--dp-ink-muted);line-height:1.6;">
                    ${
                      mySeatId === state.bestBidderSeatId
                        ? isZh
                          ? `你目前以 <strong>${state.currentBidMoves} 步</strong> 领跑！等待其余对手决定是否压价...`
                          : `You hold the lowest bid at <strong>${state.currentBidMoves} move(s)</strong>! Waiting for challengers...`
                        : isZh
                        ? '你已结束本轮压价决策，等待压价窗口结束...'
                        : 'Waiting for the undercut window to close...'
                    }
                  </div>
                `
              : state.phase === 'executing'
              ? `
                <div style="font-size:13px;color:var(--dp-ink);line-height:1.6;">
                  <div><strong>${UI.escapeHtml(executor?.name || '')}</strong> ${isZh ? '正在执行挑战' : 'is executing'}</div>
                  <div class="dp-tabular" style="font-family:var(--dp-font-mono);color:var(--dp-cyan);font-size:15px;font-weight:800;margin:6px 0;">
                    ${isZh ? `已用步数：${state.movesUsed} / ${state.movesBudget}` : `Moves Used: ${state.movesUsed} / ${state.movesBudget}`}
                  </div>
                  <div style="font-size:12px;color:var(--dp-ink-muted);">
                    ${
                      state.moveHistory.length
                        ? state.moveHistory
                            .map((mv, i) => `<div>${i + 1}. ${UI.escapeHtml(formatMoveStep(mv, isZh))}</div>`)
                            .join('')
                        : isZh
                        ? '尚未执行第一步移动。'
                        : 'No moves executed yet.'
                    }
                  </div>
                </div>
              `
              : state.phase === 'round_result' && state.roundResult
              ? `
                <div style="font-size:13.5px;font-weight:700;color:${state.roundResult.outcome === 'success' ? 'var(--dp-emerald)' : 'var(--dp-crimson-bright)'};">
                  ${UI.escapeHtml(isZh ? state.roundResult.reasonZh : state.roundResult.reasonEn)}
                </div>
                <div class="toe-solution-box">
                  <strong style="color:var(--dp-brass-bright);display:block;margin-bottom:4px;">
                    ${isZh ? `📐 官方参考解（${state.roundResult.parMoves} 步 · ${state.roundResult.sampleExpr} = ${state.targetValue}）` : `📐 Verified Par Solution (${state.roundResult.parMoves} moves · ${state.roundResult.sampleExpr} = ${state.targetValue})`}
                  </strong>
                  ${state.roundResult.solutionPath
                    .map((mv, i) => `<div>${i + 1}. ${UI.escapeHtml(formatMoveStep(mv, isZh))}</div>`)
                    .join('')}
                </div>
                <button type="button" class="dp-btn dp-btn-primary" id="toe-next-round" style="width:100%;margin-top:12px;">
                  ${isZh ? '进入下一轮 →' : 'Next Round →'}
                </button>
              `
              : `
                <div style="font-size:13px;color:var(--dp-ink-muted);">
                  ${isZh ? '比赛已结束，可查看最终榜单。' : 'Match finished — check the final verdict.'}
                </div>
              `
          }
        </div>

        <!-- Scoreboard -->
        <div data-motion-key="toe-score-card" class="toe-card">
          <div class="toe-card-title">
            <span>${isZh ? '囚徒积分榜' : 'PRISON SCOREBOARD'}</span>
            <span class="dp-tabular" style="font-family:var(--dp-font-mono);color:var(--dp-ink-muted);">R${state.roundNumber}</span>
          </div>
          <div class="toe-score-list">
            ${state.players
              .map((p) => {
                const active = p.seatId === state.bestBidderSeatId || p.seatId === state.executorSeatId;
                return `
                  <div data-motion-key="toe-p-${UI.escapeHtml(p.seatId)}" class="toe-score-row ${active ? 'is-active' : ''}">
                    <span style="display:flex;align-items:center;gap:7px;overflow:hidden;">
                      <span style="color:var(--dp-brass);">${UI.escapeHtml(p.avatar)}</span>
                      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                        ${UI.escapeHtml(p.name)}${p.seatId === mySeatId ? (isZh ? ' (你)' : ' (You)') : ''}
                      </span>
                    </span>
                    <span id="toe-score-${UI.escapeHtml(p.seatId)}" data-dp-num class="toe-score-num ${p.score < 0 ? 'is-neg' : ''}">
                      ${p.score >= 0 ? '+' : ''}${p.score} / ${state.targetScore}
                    </span>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="toe-card-title" style="margin-top:14px;">
            <span>${isZh ? '演播室战报' : 'ARENA LOG'}</span>
          </div>
          <div class="toe-log">
            ${state.history
              .slice()
              .reverse()
              .map(
                (h, idx) => `
                <div data-motion-key="toe-log-${state.history.length - idx}" class="toe-log-row ${h.tone === 'good' ? 'is-good' : h.tone === 'alert' ? 'is-alert' : ''}">
                  ${UI.escapeHtml(isZh ? h.zh : h.en)}
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </aside>
    </div>
  `;

  Motion.patchDOM(container, html);

  // Animate target number change smoothly on new round
  const targetEl = container.querySelector('#toe-target-num');
  if (targetEl && uiState.prevTargetVal !== null && uiState.prevTargetVal !== state.targetValue) {
    Motion.animateNumber(targetEl, uiState.prevTargetVal, state.targetValue, { duration: 280 });
  }
  uiState.prevTargetVal = state.targetValue;

  // Animate score changes smoothly
  for (const p of state.players) {
    const prev = uiState.prevScores[p.seatId];
    const el = container.querySelector(`#toe-score-${CSS.escape(p.seatId)}`);
    if (el && prev !== undefined && prev !== p.score) {
      Motion.animateNumber(el, prev, p.score, {
        duration: 280,
        flash: true,
        format: (v) => {
          const r = Math.round(v);
          return `${r >= 0 ? '+' : ''}${r} / ${state.targetScore}`;
        },
      });
    }
    uiState.prevScores[p.seatId] = p.score;
  }
}

Theme.onChange(() => {
  if (latestContainer && latestCtx) renderGame(latestContainer, latestCtx);
});

mountGame({
  config: {
    id: 'tower-of-equations',
    title: { zh: '等式之塔', en: 'Tower of Equations', ko: '수식의 탑' },
    category: 'PRISON MATCH',
    episode: 'EP 11–12 · DAY 5 PM5',
    minPlayers: 1,
    maxPlayers: 4,
    defaultPlayers: 3,
    hasHiddenInfo: false,
    optionsSchema: [
      {
        key: 'targetScore',
        label: { zh: '胜利目标分', en: 'Winning Score' },
        type: 'select',
        default: '7',
        choices: [
          { value: '5', label: { zh: '5 分 (快局)', en: '5 pts (Quick)' } },
          { value: '7', label: { zh: '7 分 (原剧标准)', en: '7 pts (Show Standard)' } },
        ],
      },
      { key: 'fastMode', label: { zh: '快节奏计时', en: 'Fast Timers' }, type: 'boolean', default: false },
    ],
    rulesSummary: {
      zh: `### 游戏目标
用 4 座磁力柱上的 **16 块等式砖（4 块纯数 \`2,3,5,7\` + 12 块运算砖）**，以最少移动步数搭出一座**严格等于目标层高与目标数值**的合法等式塔，率先拿到 **7 分** 胜出！

### 1 次移动的精确定义
- 从任意塔柱顶部向下抓取连续 **k 块砖（k ≥ 1）**；
- 可**保持原序**移到另一座柱顶，或将其整体 **↕ 上下倒置翻转** 后放到任意柱顶（含原地翻转，需 k ≥ 2）；
- **平移**与 **↕ 上下翻转** 均仅计 **1 步**！

### 合法等式塔与运算优先级
- 该塔总块数必须**严格等于目标层高 \`H\`**；
- **最顶层必须是纯数字砖**，下方其余 \`H-1\` 块必须全部是运算砖；
- **从顶层向下读取表达式**，严格遵守 **先乘除（×、÷）后加减（+、−）** 运算优先级！

### 竞标、压价与重罚
- **抢铃首拍**：率先拍铃报出最少步数；随后开启 **20 秒压价窗口**，其余玩家每人最多可 **1 次** 喊出严格更少的步数抢标。
- **计分**：成功 **+1 分**；首拍失败 **-1 分**；**压价抢标失败重罚 -2 分**！`,
      en: `### Objective
Arrange **16 metal blocks** (4 Pure Numbers \`2, 3, 5, 7\` + 12 Operators) across 4 columns to build a tower matching BOTH the **exact Target Number** and **exact Target Height**. First to **7 points** wins!

### What Counts as 1 Move
- Lift the top **k consecutive blocks (k ≥ 1)** from any column.
- Drop them **Normal** onto another column, OR **↕ Flipped Upside-Down** onto any column (including in-place flip for k ≥ 2!).

### Exact Top-to-Bottom PEMDAS Validation
- Tower height must strictly equal **Target Height \`H\`**.
- Top block MUST be a **Pure Number**, and all \`H-1\` blocks below MUST be **Operators**.
- Read top-to-bottom obeying standard **PEMDAS (\`× / ÷\` before \`+ / −\`)** with exact rational math!

### Bidding, Undercut & Penalties
- **Buzz In**: First player bids minimum moves; opens a **20s Undercut Window** (max 1 strictly lower bid per rival).
- **Scoring**: Success **+1 pt** · Initial bidder fail **-1 pt** · **Undercutter fail -2 pts**!`,
    },
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render: renderGame,
});
