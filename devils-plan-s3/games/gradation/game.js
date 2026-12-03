import { mountGame, SFX, UI, Motion, Theme } from '../../shared/sdk.js';
import {
  GameRules,
  SHADES,
  MAX_SUM,
  PACKING_PRESETS,
  validatePackingValues,
} from './rules.js';

// Bespoke magnetic lid-click & gallery chime SFX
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

function playBoxSlide() {
  const ac = getAudio();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
  g.gain.setValueAtTime(0.14, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
  osc.connect(g).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.11);
}

const SHADE_LABELS = {
  1: { zh: '深曜黑', en: 'OBSIDIAN' },
  2: { zh: '暗炭灰', en: 'CHARCOAL' },
  3: { zh: '浅银灰', en: 'SILVER' },
  4: { zh: '纯皓白', en: 'WHITE' },
};

// Local UI draft state for packing & animations
const uiState = {
  draftValues: [1, 2, 3, 5, 6, 6, 7],
  selectedPackSlot: 0,
  lastMatchKey: '',
  lastEventKey: '',
  prevScores: {},
  flippedRevealSeq: -1,
};

let latestContainer = null;
let latestCtx = null;

function countDigits(arr) {
  const counts = Array(10).fill(0);
  for (const v of arr) counts[v] = (counts[v] || 0) + 1;
  return counts;
}

function bindDelegatesOnce(container) {
  Motion.delegate(container, 'click', '[data-pack-slot]', (e, el) => {
    if (!latestCtx) return;
    latestCtx.sfx.play('click');
    uiState.selectedPackSlot = Number(el.dataset.packSlot);
    renderGame(container, latestCtx);
  }, 'gr-pack-slot');

  Motion.delegate(container, 'click', '[data-cube-digit]', (e, btn) => {
    if (!latestCtx || btn.disabled) return;
    latestCtx.sfx.play('click');
    const digit = Number(btn.dataset.cubeDigit);
    const slot = uiState.selectedPackSlot;
    uiState.draftValues[slot] = digit;
    // Advance selection conveniently to next slot
    uiState.selectedPackSlot = Math.min(6, slot + 1);
    renderGame(container, latestCtx);
  }, 'gr-cube-digit');

  Motion.delegate(container, 'click', '[data-preset-idx]', (e, btn) => {
    if (!latestCtx) return;
    latestCtx.sfx.play('cardFlip');
    const preset = PACKING_PRESETS[Number(btn.dataset.presetIdx)];
    if (preset) uiState.draftValues = preset.values.slice();
    renderGame(container, latestCtx);
  }, 'gr-preset');

  Motion.delegate(container, 'click', '#gr-sort-draft', () => {
    if (!latestCtx) return;
    latestCtx.sfx.play('click');
    uiState.draftValues = uiState.draftValues.slice().sort((a, b) => a - b);
    renderGame(container, latestCtx);
  }, 'gr-sort-draft');

  Motion.delegate(container, 'click', '#gr-lock-pack', async (e, btn) => {
    if (!latestCtx) return;
    const chk = validatePackingValues(uiState.draftValues);
    if (!chk.ok) {
      Motion.shake(container.querySelector('.gr-spectrum-wrap'));
      latestCtx.ui.toast(chk.reason, 'error');
      return;
    }
    const res = await latestCtx.dispatch({
      type: 'LOCK_PACKING',
      payload: { values: uiState.draftValues.slice() },
    });
    if (!res.ok) {
      Motion.shake(btn);
      latestCtx.ui.toast(res.reason, 'error');
    }
  }, 'gr-lock-pack');

  Motion.delegate(container, 'click', '[data-play-slot]', async (e, btn) => {
    if (!latestCtx || btn.disabled) return;
    const st = latestCtx.state;
    const slotIndex = Number(btn.dataset.playSlot);
    const actionType = st.phase === 'duel_lead' ? 'PLAY_LEAD' : st.phase === 'duel_counter' ? 'PLAY_COUNTER' : null;
    if (!actionType) return;
    const res = await latestCtx.dispatch({ type: actionType, payload: { slotIndex } });
    if (!res.ok) {
      Motion.shake(btn);
      latestCtx.ui.toast(res.reason, 'error');
    }
  }, 'gr-play-slot');

  Motion.delegate(container, 'click', '#gr-continue-round', () => {
    if (!latestCtx) return;
    latestCtx.dispatch({ type: 'CONTINUE_ROUND' });
  }, 'gr-continue-round');
}

function renderGame(container, ctx) {
  latestContainer = container;
  latestCtx = ctx;
  bindDelegatesOnce(container);

  const { state, mySeatId, lang, lastEvent, sfx } = ctx;
  const isZh = lang === 'zh';
  const m = state.currentMatch;

  // Reset local draft on new match or rematch
  const matchKey = `${m.matchIndex}-${m.rematchCount}`;
  if (matchKey !== uiState.lastMatchKey) {
    uiState.lastMatchKey = matchKey;
    uiState.draftValues = [1, 2, 3, 5, 6, 6, 7];
    uiState.selectedPackSlot = 0;
  }

  // Trigger SFX once per state transition
  const evKey = `${matchKey}-${state.phase}-${m.roundNumber}-${state.revealSeq}-${m.packedReady[m.duelists[0]]}-${m.packedReady[m.duelists[1]]}`;
  if (evKey !== uiState.lastEventKey) {
    uiState.lastEventKey = evKey;
    if (lastEvent?.type === 'LOCK_PACKING') sfx.play('tilePlace');
    else if (lastEvent?.type === 'PLAY_LEAD') playBoxSlide();
    else if (lastEvent?.type === 'ROUND_REVEAL') sfx.play('cardFlip');
    else if (lastEvent?.type === 'TIE_REMATCH') sfx.play('reveal');
  }

  const [seatA, seatB] = m.duelists;
  const pA = state.players.find((p) => p.seatId === seatA);
  const pB = state.players.find((p) => p.seatId === seatB);
  const amDuelist = Boolean(mySeatId && m.duelists.includes(mySeatId));
  const oppSeatId = amDuelist ? (mySeatId === seatA ? seatB : seatA) : seatB;
  const myDuelSeatId = amDuelist ? mySeatId : seatA;
  const oppPlayer = state.players.find((p) => p.seatId === oppSeatId);
  const leadPlayer = state.players.find((p) => p.seatId === m.leadSeatId);
  const counterPlayer = state.players.find((p) => p.seatId === m.counterSeatId);

  const isMyPacking = state.phase === 'packing' && amDuelist && !m.packedReady[mySeatId];
  const isMyLead = state.phase === 'duel_lead' && mySeatId === m.leadSeatId;
  const isMyCounter = state.phase === 'duel_counter' && mySeatId === m.counterSeatId;
  const canPickDuelBox = isMyLead || isMyCounter;

  // Headline
  let headline = '';
  if (state.phase === 'ended') {
    headline = isZh ? '🏁 渐变色阶决战结束！' : '🏁 Gradation Match Concluded!';
  } else if (state.phase === 'packing') {
    headline = isMyPacking
      ? isZh
        ? '🔐 秘密装盒阶段：配置 7 颗数字块（左→右非递减，总和 ≤ 30）'
        : '🔐 SECRET PACKING: Pack 7 cubes (non-decreasing left→right, sum ≤ 30)'
      : amDuelist
      ? isZh
        ? `🔒 你已封箱，等待 ${oppPlayer?.name || ''} 完成秘密装盒...`
        : `🔒 Locked! Waiting for ${oppPlayer?.name || ''} to finish packing...`
      : isZh
      ? `⏳ 观战中：${pA?.name} vs ${pB?.name} 正在秘密装盒...`
      : `⏳ Watching ${pA?.name} vs ${pB?.name} pack secretly...`;
  } else if (state.phase === 'duel_lead') {
    headline = isMyLead
      ? isZh
        ? `◼️ 第 ${m.roundNumber}/7 轮（你先手）：选择 1 只渐变盒推出（对手仅见颜色！）`
        : `◼️ Round ${m.roundNumber}/7 (YOUR LEAD): Push 1 box — opponent sees ONLY its shade!`
      : isZh
      ? `⏳ 第 ${m.roundNumber}/7 轮：等待先手 ${leadPlayer?.name || ''} 推出渐变盒...`
      : `⏳ Round ${m.roundNumber}/7: Waiting for Lead ${leadPlayer?.name || ''}...`;
  } else if (state.phase === 'duel_counter') {
    const shadeTxt = m.leadPlay ? (isZh ? SHADE_LABELS[m.leadPlay.shade].zh : SHADE_LABELS[m.leadPlay.shade].en) : '';
    headline = isMyCounter
      ? isZh
        ? `⚔️ ${leadPlayer?.name || ''} 推出了【${shadeTxt}】盒！选择你的应战盒！`
        : `⚔️ ${leadPlayer?.name || ''} pushed 【${shadeTxt}】! Choose your counter box!`
      : isZh
      ? `⏳ 等待 ${counterPlayer?.name || ''} 针对【${shadeTxt}】盒应战...`
      : `⏳ Waiting for ${counterPlayer?.name || ''} to counter 【${shadeTxt}】...`;
  } else if (state.phase === 'round_reveal' && m.lastReveal) {
    const rv = m.lastReveal;
    const wp = rv.winnerSeatId ? state.players.find((p) => p.seatId === rv.winnerSeatId) : null;
    headline = wp
      ? isZh
        ? `✨ 开盒揭晓：${wp.name} 赢得第 ${rv.round} 轮（+1 分 & 下轮先手）！`
        : `✨ Lid Reveal: ${wp.name} wins Round ${rv.round} (+1 pt & next Lead)!`
      : isZh
      ? `⚖️ 开盒揭晓：第 ${rv.round} 轮平局（0 分，先手不变）`
      : `⚖️ Lid Reveal: Round ${rv.round} Tie (0 pts, Lead unchanged)`;
  }

  // Opponent remaining shade inventory & revealed sum deduction
  const oppInv = m.shadeInventories[oppSeatId] || { 1: 2, 2: 2, 3: 2, 4: 1 };
  const oppRevealed = m.roundHistory.map((r) =>
    r.leadSeatId === oppSeatId
      ? { round: r.round, shade: r.leadShade, value: r.leadValue }
      : { round: r.round, shade: r.counterShade, value: r.counterValue }
  );
  const oppRevealedSum = oppRevealed.reduce((acc, x) => acc + x.value, 0);
  const oppMaxRemainingSum = Math.max(0, MAX_SUM - oppRevealedSum);

  // Build Center Duel Pedestal
  const isRevealed = state.phase === 'round_reveal' && Boolean(m.lastReveal);
  const leadData = isRevealed
    ? { seatId: m.lastReveal.leadSeatId, shade: m.lastReveal.leadShade, value: m.lastReveal.leadValue }
    : m.leadPlay;
  const counterData = isRevealed
    ? { seatId: m.lastReveal.counterSeatId, shade: m.lastReveal.counterShade, value: m.lastReveal.counterValue }
    : m.counterPlay;

  const renderDuelPedestalBox = (key, data, roleLabel, isWinner) => {
    if (!data) {
      return `
        <div class="gr-duel-slot">
          <span class="gr-duel-label">${UI.escapeHtml(roleLabel)}</span>
          <div data-motion-key="${key}-empty" class="gr-box-empty">${isZh ? '待出盒' : 'Awaiting'}</div>
        </div>
      `;
    }
    const shadeLabel = isZh ? SHADE_LABELS[data.shade].zh : SHADE_LABELS[data.shade].en;
    const showValFront = data.value !== null && !isRevealed;
    return `
      <div class="gr-duel-slot">
        <span class="gr-duel-label">${UI.escapeHtml(roleLabel)}</span>
        <div data-motion-key="${key}" class="gr-flip-box ${isRevealed ? 'is-revealed' : ''} ${isWinner ? 'is-winner' : ''}">
          <div class="gr-flip-face gr-flip-front gr-shade-${data.shade}">
            <span style="font-size:10px;font-weight:800;letter-spacing:0.08em;opacity:0.8;">${UI.escapeHtml(shadeLabel)}</span>
            <span class="gr-cube-big">${showValFront ? data.value : '?'}</span>
            <span style="font-size:10px;opacity:0.75;">${isZh ? `色阶 ${data.shade}` : `SHADE ${data.shade}`}</span>
          </div>
          <div class="gr-flip-face gr-flip-back gr-shade-${data.shade}">
            <span style="font-size:10px;font-weight:800;letter-spacing:0.08em;opacity:0.8;">${UI.escapeHtml(shadeLabel)}</span>
            <span class="gr-cube-big">${data.value ?? '?'}</span>
            <span style="font-size:10px;font-weight:800;">${isWinner ? '★ WIN' : ''}</span>
          </div>
        </div>
      </div>
    `;
  };

  // Build Packing OR Player's Own 7-Box Shelf
  const draftCheck = validatePackingValues(uiState.draftValues);
  const draftSum = uiState.draftValues.reduce((a, b) => a + b, 0);
  const draftDigitCounts = countDigits(uiState.draftValues);

  let lowerTrayHtml = '';
  if (isMyPacking) {
    lowerTrayHtml = `
      <div data-motion-key="gr-packing-panel" class="gr-spectrum-wrap">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <span style="font-size:12.5px;font-weight:700;color:var(--dp-ink);">
            ${isZh ? '你的 7 只渐变盒（点击槽位后在下方选数字）：' : 'Your 7 Symmetrical Boxes (click slot, then pick cube below):'}
          </span>
          <span class="dp-tabular" style="font-family:var(--dp-font-mono);font-size:13px;font-weight:800;color:${draftSum <= MAX_SUM ? 'var(--dp-brass-bright)' : 'var(--dp-crimson-bright)'};">
            ${isZh ? '总和' : 'SUM'} ${draftSum} / ${MAX_SUM}
          </span>
        </div>

        <div class="gr-sum-bar-track">
          <div id="gr-sum-fill" class="gr-sum-bar-fill ${draftSum > MAX_SUM ? 'is-over' : ''}"></div>
        </div>

        <div class="gr-spectrum-row">
          ${uiState.draftValues
            .map((val, idx) => {
              const shade = SHADES[idx];
              const badLeft = idx > 0 && val < uiState.draftValues[idx - 1];
              const badRight = idx < 6 && val > uiState.draftValues[idx + 1];
              const tooMany = draftDigitCounts[val] > 2;
              const isViol = badLeft || badRight || tooMany;
              return `
                <button
                  type="button"
                  data-motion-key="gr-pack-${idx}"
                  class="gr-box-btn gr-shade-${shade} ${uiState.selectedPackSlot === idx ? 'is-selected' : ''} ${isViol ? 'is-violation' : ''}"
                  data-pack-slot="${idx}"
                >
                  <span class="gr-box-slot-tag">#${idx + 1}</span>
                  <span class="gr-box-num">${val}</span>
                  <span class="gr-box-shade-tag">${isZh ? SHADE_LABELS[shade].zh.slice(0, 2) : `S${shade}`}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        <div class="gr-order-bar" aria-hidden="true">
          ${Array.from({ length: 6 }, (_, i) => {
            const ok = uiState.draftValues[i] <= uiState.draftValues[i + 1];
            return `<span class="${ok ? 'gr-order-ok' : 'gr-order-bad'}">${ok ? '≤' : '✗'}</span>`;
          }).join('')}
        </div>

        <!-- 20-Cube Selector Tray (0..9 x 2) -->
        <div class="gr-cube-tray">
          ${Array.from({ length: 10 }, (_, d) => {
            const usedByOthers = draftDigitCounts[d] - (uiState.draftValues[uiState.selectedPackSlot] === d ? 1 : 0);
            const rem = 2 - draftDigitCounts[d];
            return `
              <button type="button" class="gr-cube-key" data-cube-digit="${d}" ${usedByOthers >= 2 ? 'disabled' : ''}>
                <strong>${d}</strong>
                <span>×${Math.max(0, rem)}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:8px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${PACKING_PRESETS.map(
              (pr, idx) => `
              <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" data-preset-idx="${idx}">
                ${UI.escapeHtml(isZh ? pr.zh : pr.en)}
              </button>
            `
            ).join('')}
            <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="gr-sort-draft">
              ↑ ${isZh ? '自动递增排序' : 'Auto-Sort'}
            </button>
          </div>
          <button type="button" class="dp-btn dp-btn-primary" id="gr-lock-pack" ${draftCheck.ok ? '' : 'disabled'}>
            🔒 ${isZh ? '确认秘密封箱 →' : 'Lock Secret Packing →'}
          </button>
        </div>
      </div>
    `;
  } else if (m.myPacked) {
    lowerTrayHtml = `
      <div data-motion-key="gr-my-shelf" class="gr-spectrum-wrap">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:12.5px;font-weight:700;color:var(--dp-ink);">
            ${
              canPickDuelBox
                ? isZh
                  ? '👇 点击选择 1 只未使用的渐变盒推上对决台：'
                  : '👇 Click 1 unused container to push onto the duel pedestal:'
                : isZh
                ? '你的 7 只渐变盒（严格保密，仅自己可见数字与左右位置）：'
                : 'Your 7 Monochrome Boxes (values & left/right slot order private to you):'
            }
          </span>
        </div>
        <div class="gr-spectrum-row">
          ${m.myPacked
            .map(
              (b) => `
              <button
                type="button"
                data-motion-key="gr-box-${b.slotIndex}"
                class="gr-box-btn gr-shade-${b.shade} ${b.used ? 'is-used' : ''}"
                data-play-slot="${b.slotIndex}"
                ${!canPickDuelBox || b.used ? 'disabled' : ''}
              >
                <span class="gr-box-slot-tag">#${b.slotIndex + 1}</span>
                <span class="gr-box-num">${b.value}</span>
                <span class="gr-box-shade-tag">${b.used ? (isZh ? '已出' : 'USED') : isZh ? SHADE_LABELS[b.shade].zh.slice(0, 2) : `S${b.shade}`}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;
  } else {
    lowerTrayHtml = `
      <div style="padding:18px;text-align:center;color:var(--dp-ink-muted);font-size:13px;">
        ${isZh ? '本场为观战视角 — 双方盒内数字与槽位位置全程严格保密。' : 'Spectating this pairing — both duelists’ numbers & left/right slots are hidden.'}
      </div>
    `;
  }

  const html = `
    <div data-motion-key="gr-arena" class="gr-arena">
      <!-- Top Broadcast Banner -->
      <div data-motion-key="gr-banner" class="gr-banner ${isRevealed ? 'is-reveal' : ''}">
        <div class="gr-headline">${UI.escapeHtml(headline)}</div>
        <div class="gr-meta-pills">
          ${
            state.isRoundRobin
              ? `<span class="gr-pill">${isZh ? '循环场次' : 'MATCH'} <strong>${m.matchIndex + 1}/${state.schedule.length}</strong></span>`
              : ''
          }
          <span class="gr-pill">${isZh ? '对决回合' : 'ROUND'} <strong>${m.roundNumber}/7</strong></span>
          ${
            m.rematchCount > 0
              ? `<span class="gr-pill">${isZh ? '加赛' : 'REMATCH'} <strong>#${m.rematchCount}</strong></span>`
              : ''
          }
        </div>
      </div>

      <!-- Main Monochrome Gallery Stage -->
      <section data-motion-key="gr-stage-card" class="gr-stage-card">
        <!-- Opponent Remaining Shade Inventory (Zero Slot-Index Leak!) -->
        <div data-motion-key="gr-opp-strip" class="gr-opp-strip">
          <span style="font-size:12.5px;font-weight:700;color:var(--dp-ink);">
            ${UI.escapeHtml(oppPlayer?.name || '')} ${isZh ? '剩余色阶库存（左右未知）' : 'Remaining Shades (Order Hidden)'}
          </span>
          <div class="gr-shade-counts">
            ${[1, 2, 3, 4]
              .map(
                (sh) => `
                <span class="gr-shade-chip">
                  <span class="gr-shade-dot gr-shade-${sh}"></span>
                  <span>×${oppInv[sh] ?? 0}</span>
                </span>
              `
              )
              .join('')}
          </div>
        </div>

        <!-- Central 3D Lid-Lift Duel Pedestal -->
        <div data-motion-key="gr-duel-pedestal" class="gr-duel-pedestal">
          ${renderDuelPedestalBox(
            'gr-reveal-lead',
            leadData,
            `${isZh ? '先手' : 'LEAD'} · ${state.players.find((p) => p.seatId === (leadData?.seatId || m.leadSeatId))?.name || ''}`,
            isRevealed && m.lastReveal.winnerSeatId === m.lastReveal.leadSeatId
          )}
          <div class="gr-vs-badge">
            <span>VS</span>
            ${
              isRevealed
                ? `<button type="button" class="dp-btn dp-btn-sm dp-btn-primary" id="gr-continue-round">${isZh ? '下一轮 →' : 'Next →'}</button>`
                : ''
            }
          </div>
          ${renderDuelPedestalBox(
            'gr-reveal-counter',
            counterData,
            `${isZh ? '后手' : 'COUNTER'} · ${state.players.find((p) => p.seatId === (counterData?.seatId || m.counterSeatId))?.name || ''}`,
            isRevealed && m.lastReveal.winnerSeatId === m.lastReveal.counterSeatId
          )}
        </div>

        <!-- Packing Panel OR Active Duelist 7-Box Spectrum -->
        ${lowerTrayHtml}
      </section>

      <!-- Right Scoreboard, Deduction Ledger & Feed -->
      <aside data-motion-key="gr-side-col" class="gr-side-col">
        <div data-motion-key="gr-score-card" class="gr-card">
          <div class="gr-card-title">
            <span>${isZh ? '本场比分' : 'DUEL SCOREBOARD'}</span>
            <span style="font-size:10.5px;color:var(--dp-ink-muted);">${isZh ? '高分胜 · 平局重装' : 'High wins · Tie repacks'}</span>
          </div>
          ${[pA, pB]
            .filter(Boolean)
            .map((p) => {
              const sc = m.scores[p.seatId] || 0;
              const isLead = p.seatId === m.leadSeatId && state.phase !== 'packing';
              return `
                <div data-motion-key="gr-sc-row-${UI.escapeHtml(p.seatId)}" class="gr-score-row ${isLead ? 'is-lead' : ''}">
                  <span>
                    <strong style="color:var(--dp-brass);margin-right:5px;">${UI.escapeHtml(p.avatar)}</strong>
                    ${UI.escapeHtml(p.name)}${p.seatId === mySeatId ? (isZh ? ' (你)' : ' (You)') : ''}
                    ${isLead ? `<span class="dp-badge" style="margin-left:6px;padding:1px 6px;font-size:9.5px;">${isZh ? '先手' : 'LEAD'}</span>` : ''}
                  </span>
                  <span id="gr-score-${UI.escapeHtml(p.seatId)}" data-dp-num class="gr-score-val">${sc}</span>
                </div>
              `;
            })
            .join('')}

          ${
            state.isRoundRobin
              ? `
                <div class="gr-card-title" style="margin-top:12px;">
                  <span>${isZh ? '3 人循环总榜' : 'ROUND-ROBIN STANDINGS'}</span>
                </div>
                ${state.players
                  .map(
                    (p) => `
                    <div class="gr-deduct-row" style="margin-bottom:4px;">
                      <span>${UI.escapeHtml(p.name)}</span>
                      <strong style="color:var(--dp-brass-bright);">${p.matchWins}W · ${p.netDiff >= 0 ? '+' : ''}${p.netDiff}</strong>
                    </div>
                  `
                  )
                  .join('')}
              `
              : ''
          }
        </div>

        <!-- Opponent Pure-Math Deduction Ledger (Strictly Public Info!) -->
        <div data-motion-key="gr-deduct-card" class="gr-card">
          <div class="gr-card-title">
            <span>${isZh ? '对手区间推演备忘' : 'OPPONENT DEDUCTION LEDGER'}</span>
          </div>
          <div class="gr-deduct-grid">
            <div class="gr-deduct-row">
              <span>${isZh ? '已亮数字累计和' : 'Revealed Sum'}</span>
              <strong style="color:var(--dp-ink);">${oppRevealedSum}</strong>
            </div>
            <div class="gr-deduct-row">
              <span>${isZh ? '剩余盒最大总和上限' : 'Max Remaining Sum'}</span>
              <strong style="color:var(--dp-cyan);">≤ ${oppMaxRemainingSum}</strong>
            </div>
            ${
              oppRevealed.length
                ? oppRevealed
                    .map(
                      (r) => `
                      <div class="gr-deduct-row">
                        <span style="display:flex;align-items:center;gap:6px;">
                          <span class="gr-shade-dot gr-shade-${r.shade}"></span>
                          R${r.round} ${UI.escapeHtml(isZh ? SHADE_LABELS[r.shade].zh : SHADE_LABELS[r.shade].en)}
                        </span>
                        <strong style="color:var(--dp-brass-bright);">${r.value}</strong>
                      </div>
                    `
                    )
                    .join('')
                : `<div style="font-size:12px;color:var(--dp-ink-faint);padding:4px 0;">${isZh ? '尚未开盒，暂无对手已亮数字。' : 'No boxes revealed yet.'}</div>`
            }
          </div>
        </div>

        <!-- Gallery Log -->
        <div data-motion-key="gr-log-card" class="gr-card">
          <div class="gr-card-title">
            <span>${isZh ? '对决实况' : 'DUEL LOG'}</span>
          </div>
          <div class="gr-history">
            ${state.history
              .slice()
              .reverse()
              .map(
                (h, idx) => `
                <div data-motion-key="gr-log-${state.history.length - idx}" class="gr-history-row ${h.tone === 'win' ? 'is-win' : ''}">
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

  // GPU scaleX progress bar for Packing Sum (0..30)
  const sumFill = container.querySelector('#gr-sum-fill');
  if (sumFill) {
    Motion.setProgress(sumFill, Math.min(1, draftSum / MAX_SUM));
  }

  // Smooth tabular score animations
  for (const sid of m.duelists) {
    const sc = m.scores[sid] || 0;
    const prev = uiState.prevScores[`${matchKey}:${sid}`];
    const el = container.querySelector(`#gr-score-${CSS.escape(sid)}`);
    if (el && prev !== undefined && prev !== sc) {
      Motion.animateNumber(el, prev, sc, { duration: 260, flash: true });
    }
    uiState.prevScores[`${matchKey}:${sid}`] = sc;
  }
}

Theme.onChange(() => {
  if (latestContainer && latestCtx) renderGame(latestContainer, latestCtx);
});

mountGame({
  config: {
    id: 'gradation',
    title: { zh: '渐变色阶', en: 'Gradation', ko: '그라데이션' },
    category: 'PRISON MATCH',
    episode: 'EP 13 · DAY 6 PM6',
    minPlayers: 2,
    maxPlayers: 3,
    defaultPlayers: 2,
    hasHiddenInfo: true,
    optionsSchema: [
      { key: 'fastMode', label: { zh: '快节奏计时', en: 'Fast Timers' }, type: 'boolean', default: false },
    ],
    rulesSummary: {
      zh: `### 游戏目标
利用 **7 只对称灰阶渐变盒** 隐藏数字大小，在 7 轮 1v1 心理对决中猜透对手的真实排布，得分更高者晋级总决赛！

### 对称色阶与秘密装盒（3 条铁律）
7 只盒从左到右呈完美左右对称：**深曜黑 — 暗炭灰 — 浅银灰 — 纯皓白 — 浅银灰 — 暗炭灰 — 深曜黑**。
双方从 **0–9 各 2 颗（共 20 颗）** 数字块中挑选 7 颗秘密装盒，必须同时满足：
- **单数字上限**：每个数字 \`0–9\` 最多使用 **2 颗**；
- **严格左→右非递减**：\`a1 ≤ a2 ≤ a3 ≤ a4 ≤ a5 ≤ a6 ≤ a7\`；
- **总和上限**：7 颗数字之和 **≤ 30**！

### 7 轮心理对决
- **先手出盒**：推出 1 只渐变盒——对手**仅能看到它的灰度颜色**，无法分辨它是左端弃子还是右端王牌（只有正中的**纯皓白**唯一锁定中位数 \`a4\`）！
- **后手应战 → 开盒比大小**：数字更大者得 **+1 分**并夺取下轮先手（平局 0 分，先手不变）。
- **平局重战**：7 轮同分则立即回收全部数字块重新秘密装盒加赛！选择 **3 人模式** 即自动开启原剧 Ep 13 **三人循环积分赛**！`,
      en: `### Objective
Outthink your rival across 7 rounds of monochrome psychological warfare using **7 symmetrically shaded boxes**. Highest score wins!

### Symmetrical Spectrum & Secret Packing (3 Strict Rules)
Left to right, your 7 boxes mirror in grayscale: **Obsidian — Charcoal — Silver — Pure White — Silver — Charcoal — Obsidian**.
Secretly pack 7 cubes from **20 cubes (0–9 ×2)** obeying:
- **Max 2 per digit** (\`0–9\`);
- **Monotonic non-decreasing** left → right (\`a1 ≤ a2 ≤ … ≤ a7\`);
- **Total sum ≤ 30**!

### 7 Duel Rounds
- **Lead pushes 1 box**: Opponent sees **ONLY its grayscale shade** — never whether an Obsidian box is your lowest \`a1\` decoy or highest \`a7\` ace! (Only **Pure White** uniquely reveals your median \`a4\`.)
- **Counter & Reveal**: Higher cube scores **+1 pt** and claims next Lead (tie = 0 pts, Lead unchanged).
- **Tie Rematch & 3-Player Mode**: Tied 7-round scores trigger an instant Repack Rematch; selecting **3 Players** activates the authentic Ep 13 **3-Player Round-Robin**!`,
    },
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render: renderGame,
});
