/**
 * Formula Traffic Light (等式红绿灯 / 수식 신호등 — Ep 14 Grand Finale Match 3)
 * Apple-Grade Motion & Dual-Theme Interactive Renderer:
 *  - Motion.patchDOM + Motion.delegate (zero innerHTML wipes, live staggered 3D tile flips!)
 *  - Exact Rational Arithmetic Live Validator (supports ^ right-associative & 9^0 = 1!)
 *  - Dynamic Green/Yellow/Red 16-key Mathematical Keypad + Full Physical Keyboard Support
 *  - Split Championship Arena: Your 9-Slot Guess Tower + Opponent Live Traffic-Light Radar
 */

import { mountGame, SFX, I18n, UI, Motion, Theme, createSeededRng } from '../../shared/sdk.js';
import {
  FORMULA_LEN,
  CURATED_EQUATIONS,
  validateEquation,
  generateValidEquations,
  GameRules,
} from './rules.js';

const uiState = {
  draft: '',
  hideMySecret: false,
  lastEventKey: null,
  prevOppBestGreen: 0,
  delegatedRoot: null,
};

let latestCtx = null;
let latestStageEl = null;

function computeKeypadStates(guesses) {
  const rank = { red: 1, yellow: 2, green: 3 };
  const map = {};
  for (const row of guesses || []) {
    if (!row.guess || !row.colors) continue;
    for (let i = 0; i < FORMULA_LEN; i++) {
      const ch = row.guess[i];
      const st = row.colors[i];
      if (!map[ch] || rank[st] > rank[map[ch]]) {
        map[ch] = st;
      }
    }
  }
  return map;
}

function renderKeypad(keyStates, submitLabel, canSubmit, disabled) {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
  const ops = ['+', '-', '×', '÷', '=', '^'];

  return `
    <div class="ftl-keypad" data-motion-key="ftl-keypad">
      <div class="ftl-key-row is-digits">
        ${digits
          .map((d) => {
            const st = keyStates[d] ? `is-${keyStates[d]}` : '';
            return `<button type="button" class="ftl-key ${st}" data-ftl-key="${d}" data-motion-key="ftl-k-${d}" ${disabled ? 'disabled' : ''}>${d}</button>`;
          })
          .join('')}
      </div>
      <div class="ftl-key-row is-ops">
        ${ops
          .map((op) => {
            const st = keyStates[op] ? `is-${keyStates[op]}` : '';
            return `<button type="button" class="ftl-key is-op ${st}" data-ftl-key="${op}" data-motion-key="ftl-k-${op}" ${disabled ? 'disabled' : ''}>${op}</button>`;
          })
          .join('')}
        <button type="button" class="ftl-key" id="ftl-key-back" ${disabled ? 'disabled' : ''} aria-label="Backspace">⌫</button>
        <button type="button" class="ftl-key is-submit" id="ftl-key-submit" ${disabled || !canSubmit ? 'disabled' : ''}>${UI.escapeHtml(submitLabel)}</button>
      </div>
    </div>
  `;
}

function renderDraftStatus(draft, lang) {
  if (!draft.length) {
    return {
      ok: false,
      html: `<div class="ftl-status-pill" id="ftl-status-pill" data-motion-key="ftl-status"><span>${
        lang === 'zh'
          ? '输入 9 格合法数学等式（支持 ^ 幂运算，如 9^0+11=12）'
          : 'Enter a valid 9-slot equation (supports ^ powers like 9^0+11=12)'
      }</span><span>0 / 9</span></div>`,
    };
  }
  if (draft.length < FORMULA_LEN) {
    return {
      ok: false,
      html: `<div class="ftl-status-pill" id="ftl-status-pill" data-motion-key="ftl-status"><span>${
        lang === 'zh' ? '继续输入直至填满 9 格…' : 'Keep typing to fill all 9 slots...'
      }</span><span>${draft.length} / 9</span></div>`,
    };
  }
  const check = validateEquation(draft);
  if (check.ok) {
    return {
      ok: true,
      html: `<div class="ftl-status-pill is-valid" id="ftl-status-pill" data-motion-key="ftl-status"><span>✓ ${
        lang === 'zh'
          ? `合法等式！两边精确相等：${check.valueStr} = ${check.valueStr}`
          : `Valid Equation! Exact match: ${check.valueStr} = ${check.valueStr}`
      }</span><span>9 / 9</span></div>`,
    };
  }
  return {
    ok: false,
    html: `<div class="ftl-status-pill is-error" id="ftl-status-pill" data-motion-key="ftl-status"><span>✕ ${UI.escapeHtml(
      check.reason[lang]
    )}</span><span>9 / 9</span></div>`,
  };
}

function renderSetupPhase(ctx) {
  const { state, mySeatId, lang, isSpectator } = ctx;
  const me = state.players[mySeatId];
  const oppId = state.seatOrder.find((id) => id !== mySeatId);
  const opp = oppId ? state.players[oppId] : null;
  const alreadyLocked = Boolean(me?.hasSecret);
  const shown = alreadyLocked ? me.secretEquation || '' : uiState.draft;
  const statusInfo = alreadyLocked
    ? {
        ok: true,
        html: `<div class="ftl-status-pill is-valid" id="ftl-status-pill" data-motion-key="ftl-status"><span>🔒 ${
          lang === 'zh'
            ? `秘密等式已加密锁定！等待 ${UI.escapeHtml(opp?.name || '对手')} 设题完毕…`
            : `Secret formula locked! Waiting for ${UI.escapeHtml(opp?.name || 'opponent')}...`
        }</span><span>LOCKED</span></div>`,
      }
    : renderDraftStatus(uiState.draft, lang);

  const tiles = Array.from({ length: FORMULA_LEN }, (_, idx) => {
    const ch = shown[idx] || '';
    const isCursor = !alreadyLocked && !isSpectator && idx === uiState.draft.length;
    return `
      <div class="ftl-tile ${ch ? 'is-filled' : ''} ${isCursor ? 'is-cursor' : ''}" data-motion-key="ftl-setup-${idx}">
        <div class="ftl-tile-inner">
          <div class="ftl-tile-face ftl-tile-front">${UI.escapeHtml(ch || '·')}</div>
          <div class="ftl-tile-face ftl-tile-back">${UI.escapeHtml(ch)}</div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <section class="ftl-setup-hero" data-motion-key="ftl-setup-hero">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div>
          <span class="dp-badge">${lang === 'zh' ? '阶段一 · 秘密编写 9 格目标等式' : 'PHASE I · COMPOSE SECRET 9-SLOT FORMULA'}</span>
          <h3 style="margin:8px 0 4px;font-family:var(--dp-font-display);font-size:21px;color:var(--dp-brass-bright);">
            ${
              state.overtimeCount > 0
                ? lang === 'zh'
                  ? `加时决胜局 #${state.overtimeCount} · 重新秘密设题！`
                  : `SUDDEN DEATH #${state.overtimeCount} · NEW SECRET FORMULA!`
                : lang === 'zh'
                ? '设下令对手抓狂的 9 格总决赛等式'
                : 'Craft a Fiendish 9-Slot Finale Equation'
            }
          </h3>
          <p style="margin:0;font-size:13px;color:var(--dp-ink-muted);">
            ${
              lang === 'zh'
                ? '对方无法看见你的等式！善用幂运算（如名场面 9^0=1）或精确分数除法制造信息陷阱。'
                : 'Strictly concealed from your rival! Use powers (like Finale classic 9^0=1) or exact divisions to trap them.'
            }
          </p>
        </div>
        ${
          !alreadyLocked && !isSpectator
            ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="dp-btn dp-btn-sm" id="ftl-btn-random">
                  🎲 ${lang === 'zh' ? '随机合法等式' : 'Random Formula'}
                </button>
                <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="ftl-btn-pow0">
                  ⚡ 9^0=1
                </button>
                <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="ftl-btn-clear">
                  ✕
                </button>
              </div>
            `
            : ''
        }
      </div>

      <div class="ftl-row" id="ftl-active-row">${tiles}</div>
      ${statusInfo.html}
      ${renderKeypad({}, lang === 'zh' ? '锁定秘密等式' : 'LOCK SECRET', statusInfo.ok, alreadyLocked || isSpectator)}
    </section>
  `;
}

function renderGuessingPhase(ctx) {
  const { state, mySeatId, lang, isSpectator } = ctx;
  const viewSeatId = mySeatId && state.players[mySeatId] ? mySeatId : state.seatOrder[0];
  const me = state.players[viewSeatId];
  const oppId = state.seatOrder.find((id) => id !== viewSeatId);
  const opp = oppId ? state.players[oppId] : null;
  const isEnded = state.phase === 'ended';
  const waitingForOpp = Boolean(me?.hasPendingGuess) && !isEnded;
  const canInput = !isSpectator && !isEnded && !waitingForOpp;

  const myGuesses = me?.guesses || [];
  const keyStates = computeKeypadStates(myGuesses);

  // Build maxRounds rows in Guess Tower
  const rowsHtml = [];
  for (let rIdx = 0; rIdx < state.maxRounds; rIdx++) {
    const pastRow = myGuesses[rIdx];
    const isCurrentRow = !isEnded && rIdx === myGuesses.length;
    const activeStr = waitingForOpp ? me.pendingGuess || '' : uiState.draft;

    const cells = Array.from({ length: FORMULA_LEN }, (_, cIdx) => {
      if (pastRow) {
        const ch = pastRow.guess ? pastRow.guess[cIdx] : '?';
        const color = pastRow.colors[cIdx] || 'red';
        const delayMs = Motion.isReduced() ? 0 : cIdx * 65;
        return `
          <div class="ftl-tile is-revealed is-${color}" data-motion-key="ftl-tile-${rIdx}-${cIdx}">
            <div class="ftl-tile-inner" style="transition-delay:${delayMs}ms;">
              <div class="ftl-tile-face ftl-tile-front">${UI.escapeHtml(ch)}</div>
              <div class="ftl-tile-face ftl-tile-back">${UI.escapeHtml(ch)}</div>
            </div>
          </div>
        `;
      }

      const ch = isCurrentRow ? activeStr[cIdx] || '' : '';
      const isCursor = isCurrentRow && canInput && cIdx === uiState.draft.length;
      return `
        <div class="ftl-tile ${ch ? 'is-filled' : ''} ${isCursor ? 'is-cursor' : ''}" data-motion-key="ftl-tile-${rIdx}-${cIdx}">
          <div class="ftl-tile-inner">
            <div class="ftl-tile-face ftl-tile-front">${UI.escapeHtml(ch)}</div>
            <div class="ftl-tile-face ftl-tile-back"></div>
          </div>
        </div>
      `;
    }).join('');

    rowsHtml.push(`<div class="ftl-row" ${isCurrentRow ? 'id="ftl-active-row"' : ''} data-motion-key="ftl-row-${rIdx}">${cells}</div>`);
  }

  let statusInfo;
  if (isEnded) {
    const revealAnswer = state.isSolo ? state.soloSecretEquation : opp?.secretEquation;
    statusInfo = {
      ok: false,
      html: `<div class="ftl-status-pill is-valid" id="ftl-status-pill" data-motion-key="ftl-status"><span>♛ ${
        lang === 'zh' ? `终局揭晓 · 目标秘密等式：${revealAnswer || ''}` : `FINALE REVEAL · TARGET FORMULA: ${revealAnswer || ''}`
      }</span><span>END</span></div>`,
    };
  } else if (waitingForOpp) {
    statusInfo = {
      ok: false,
      html: `<div class="ftl-status-pill is-valid" id="ftl-status-pill" data-motion-key="ftl-status"><span>⏳ ${
        lang === 'zh'
          ? `本轮猜想已锁定！等待 ${UI.escapeHtml(opp?.name || '对手')} 提交后同步亮灯…`
          : `Guess locked! Waiting for ${UI.escapeHtml(opp?.name || 'opponent')} to reveal lights...`
      }</span><span>WAIT</span></div>`,
    };
  } else {
    statusInfo = renderDraftStatus(uiState.draft, lang);
  }

  // Opponent Traffic-Light Radar (2p mode)
  let oppBestGreen = 0;
  let oppRadarHtml = '';
  if (opp) {
    oppBestGreen = Math.max(0, ...opp.guesses.map((g) => g.greenCount));
    const mySecretStr = me?.secretEquation || '?????????';
    const radarRows = Array.from({ length: state.maxRounds }, (_, rIdx) => {
      const gRow = opp.guesses[rIdx];
      const leds = Array.from({ length: FORMULA_LEN }, (_, cIdx) => {
        const cls = gRow ? `is-${gRow.colors[cIdx]}` : '';
        return `<span class="ftl-led ${cls}"></span>`;
      }).join('');
      return `
        <div class="ftl-radar-row" data-motion-key="ftl-rad-${rIdx}">
          <div class="ftl-radar-leds">${leds}</div>
          <span class="ftl-radar-score">${gRow ? `${gRow.greenCount}/9` : '—'}</span>
        </div>
      `;
    }).join('');

    oppRadarHtml = `
      <div class="ftl-side-dock">
        <div class="ftl-card" data-motion-key="ftl-my-secret-card">
          <div class="ftl-card-title">
            <span>🔐 ${lang === 'zh' ? '我方守护的秘密等式' : 'MY SECRET FORMULA'}</span>
            <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="ftl-toggle-secret" style="min-height:24px;padding:2px 8px;font-size:11px;">
              ${uiState.hideMySecret ? (lang === 'zh' ? '显示' : 'Show') : lang === 'zh' ? '隐藏' : 'Hide'}
            </button>
          </div>
          <div class="ftl-secret-display">
            ${Array.from({ length: FORMULA_LEN }, (_, i) => {
              const ch = uiState.hideMySecret ? '•' : mySecretStr[i] || '?';
              return `<span class="ftl-mini-cell">${UI.escapeHtml(ch)}</span>`;
            }).join('')}
          </div>
        </div>

        <div class="ftl-card" data-motion-key="ftl-opp-radar-card">
          <div class="ftl-card-title">
            <span>📡 ${UI.escapeHtml(opp.name)} · ${lang === 'zh' ? '对手红绿灯雷达' : 'RIVAL RADAR'}</span>
            <span id="ftl-opp-best-green">${oppBestGreen}/9</span>
          </div>
          <div class="ftl-progress-track">
            <div class="ftl-progress-fill" id="ftl-opp-bar" style="transform:scaleX(${(oppBestGreen / 9).toFixed(4)});"></div>
          </div>
          <div style="font-size:12px;color:var(--dp-ink-muted);">
            ${
              opp.hasPendingGuess && !isEnded
                ? lang === 'zh'
                  ? '✦ 对手本轮已锁定提交，等你落定即同步翻牌！'
                  : '✦ Rival locked their guess — submit yours to flip simultaneously!'
                : lang === 'zh'
                ? '仅显示对手破解你方等式的灯色进度（字符保密）。'
                : 'Live color-pattern progress on your formula (symbols concealed).'
            }
          </div>
          <div class="ftl-radar-rows">${radarRows}</div>
        </div>

        <div class="ftl-card" data-motion-key="ftl-legend-card">
          <div class="ftl-card-title">
            <span>🚦 ${lang === 'zh' ? '运算优先级与灯色' : 'PRECEDENCE & LIGHTS'}</span>
            <span>9^0 = 1</span>
          </div>
          <div style="font-size:12.5px;color:var(--dp-ink-muted);line-height:1.55;">
            <div><strong style="color:#10b981;">● ${lang === 'zh' ? '绿灯' : 'Green'}</strong>：${lang === 'zh' ? '符号与位置完全匹配' : 'Exact symbol & slot'}</div>
            <div><strong style="color:#f59e0b;">● ${lang === 'zh' ? '黄灯' : 'Yellow'}</strong>：${lang === 'zh' ? '存在于等式中但位置错误' : 'In formula, wrong slot'}</div>
            <div><strong style="color:#ef4444;">● ${lang === 'zh' ? '红灯' : 'Red'}</strong>：${lang === 'zh' ? '不存在（或超出出现次数）' : 'Absent (or count exceeded)'}</div>
            <div style="margin-top:6px;color:var(--dp-brass);">
              ${lang === 'zh' ? '优先级：^ (幂，右结合) > × ÷ > + -' : 'Order: ^ (right-assoc) > × ÷ > + -'}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  return {
    oppBestGreen,
    html: `
      <div class="ftl-arena ${state.isSolo ? 'is-solo' : ''}" data-motion-key="ftl-arena">
        <div class="ftl-tower-card" data-motion-key="ftl-tower-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span style="font-size:13px;font-weight:700;color:var(--dp-ink);">
              ${
                state.isSolo
                  ? lang === 'zh'
                    ? '总决赛 9 格盲盒等式破译塔'
                    : 'Championship 9-Slot Deduction Tower'
                  : lang === 'zh'
                  ? `破译 ${UI.escapeHtml(opp?.name || '对手')} 的 9 格秘密等式`
                  : `Crack ${UI.escapeHtml(opp?.name || 'Opponent')}'s Secret 9-Slot Formula`
              }
            </span>
            ${
              canInput
                ? `<div style="display:flex;gap:6px;">
                    <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="ftl-btn-random">🎲 ${lang === 'zh' ? '随机试探' : 'Suggest'}</button>
                    <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="ftl-btn-clear">✕</button>
                  </div>`
                : ''
            }
          </div>

          <div class="ftl-board-rows">${rowsHtml.join('')}</div>
          ${statusInfo.html}
          ${renderKeypad(
            keyStates,
            lang === 'zh' ? '提交猜想' : 'SUBMIT',
            statusInfo.ok,
            !canInput
          )}
        </div>
        ${oppRadarHtml}
      </div>
    `,
  };
}

function renderStage(container, ctx) {
  latestStageEl = container;
  latestCtx = ctx;
  setupDelegatedHandlers(container);

  const { state, lang } = ctx;
  let mainHtml = '';
  let oppBestGreen = null;

  if (state.phase === 'setup') {
    mainHtml = renderSetupPhase(ctx);
  } else {
    const res = renderGuessingPhase(ctx);
    mainHtml = res.html;
    oppBestGreen = res.oppBestGreen;
  }

  const html = `
    <div class="ftl-root" data-motion-key="ftl-root">
      <div class="ftl-header" data-motion-key="ftl-header">
        <div class="ftl-brand">
          <span class="ftl-traffic-icon" aria-hidden="true">
            <span class="ftl-lamp g"></span>
            <span class="ftl-lamp y"></span>
            <span class="ftl-lamp r"></span>
          </span>
          <div class="ftl-title-wrap">
            <h2>${lang === 'zh' ? '总决赛决胜局 · 等式红绿灯' : 'GRAND FINALE R3 · FORMULA TRAFFIC LIGHT'}</h2>
            <p>
              ${
                lang === 'zh'
                  ? '9 格精确有理数数学 Wordle · 支持 ^ 幂运算 (9^0=1) · 率先全 9 绿夺冠！'
                  : '9-Slot Exact Rational Math Wordle · Supports ^ Powers (9^0=1) · First to 9/9 Green wins!'
              }
            </p>
          </div>
        </div>
        <span class="ftl-round-pill">
          ${
            state.phase === 'setup'
              ? lang === 'zh'
                ? 'SETUP · 秘密设题'
                : 'SETUP PHASE'
              : `ROUND ${state.round} / ${state.maxRounds}`
          }
        </span>
      </div>
      ${mainHtml}
    </div>
  `;

  Motion.patchDOM(container, html);

  if (oppBestGreen !== null && oppBestGreen !== uiState.prevOppBestGreen) {
    const el = container.querySelector('#ftl-opp-best-green');
    if (el) {
      Motion.animateNumber(el, uiState.prevOppBestGreen, oppBestGreen, {
        duration: 240,
        format: (v) => `${Math.round(v)}/9`,
      });
    }
    const bar = container.querySelector('#ftl-opp-bar');
    if (bar) Motion.setProgress(bar, oppBestGreen / 9);
    uiState.prevOppBestGreen = oppBestGreen;
  }
}

function submitCurrentDraft(container) {
  if (!latestCtx || latestCtx.isSpectator) return;
  const { state, dispatch, sfx } = latestCtx;
  if (state.phase === 'ended') return;

  const check = validateEquation(uiState.draft);
  if (!check.ok) {
    sfx.play('error');
    Motion.shake(container.querySelector('#ftl-active-row'));
    Motion.shake(container.querySelector('#ftl-status-pill'));
    return;
  }

  const formula = check.normalized;
  uiState.draft = '';
  sfx.play('bid');
  if (state.phase === 'setup') {
    dispatch({ type: 'SUBMIT_SECRET', payload: { formula } });
  } else if (state.phase === 'guessing') {
    dispatch({ type: 'SUBMIT_GUESS', payload: { formula } });
  }
}

function setupDelegatedHandlers(container) {
  if (uiState.delegatedRoot === container) return;
  uiState.delegatedRoot = container;

  Motion.delegate(
    container,
    'click',
    'button',
    (_e, btn) => {
      if (!latestCtx) return;
      const { state, sfx, isSpectator } = latestCtx;

      if (btn.id === 'ftl-toggle-secret') {
        sfx.play('click');
        uiState.hideMySecret = !uiState.hideMySecret;
        renderStage(container, latestCtx);
        return;
      }

      if (isSpectator || state.phase === 'ended') return;

      if (btn.dataset.ftlKey) {
        if (uiState.draft.length >= FORMULA_LEN) {
          sfx.play('error');
          Motion.shake(container.querySelector('#ftl-active-row'));
          return;
        }
        sfx.play('click');
        uiState.draft += btn.dataset.ftlKey;
        renderStage(container, latestCtx);
        return;
      }

      if (btn.id === 'ftl-key-back') {
        if (!uiState.draft.length) return;
        sfx.play('click');
        uiState.draft = uiState.draft.slice(0, -1);
        renderStage(container, latestCtx);
        return;
      }

      if (btn.id === 'ftl-btn-clear') {
        sfx.play('click');
        uiState.draft = '';
        renderStage(container, latestCtx);
        return;
      }

      if (btn.id === 'ftl-btn-random') {
        sfx.play('cardFlip');
        const pool = generateValidEquations(createSeededRng(Date.now()), 120);
        uiState.draft = pool[Math.floor(Math.random() * pool.length)] || CURATED_EQUATIONS[0];
        renderStage(container, latestCtx);
        return;
      }

      if (btn.id === 'ftl-btn-pow0') {
        sfx.play('pieceGain');
        const pow0s = CURATED_EQUATIONS.filter((f) => f.includes('^0'));
        uiState.draft = pow0s[Math.floor(Math.random() * pow0s.length)] || '9^0+11=12';
        renderStage(container, latestCtx);
        return;
      }

      if (btn.id === 'ftl-key-submit') {
        submitCurrentDraft(container);
      }
    },
    'ftl-click'
  );
}

// Physical Keyboard Typing Support (0–9, + - * / × ÷ = ^, Backspace, Enter)
window.addEventListener('keydown', (e) => {
  if (!latestCtx || !latestStageEl || latestCtx.isSpectator) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const { state, mySeatId } = latestCtx;
  if (state.phase === 'ended') return;
  const me = state.players[mySeatId];
  if (state.phase === 'setup' && me?.hasSecret) return;
  if (state.phase === 'guessing' && me?.hasPendingGuess) return;

  if (e.key === 'Backspace' || e.key === 'Delete') {
    if (!uiState.draft.length) return;
    e.preventDefault();
    SFX.play('click');
    uiState.draft = uiState.draft.slice(0, -1);
    renderStage(latestStageEl, latestCtx);
    return;
  }

  if (e.key === 'Enter') {
    e.preventDefault();
    submitCurrentDraft(latestStageEl);
    return;
  }

  let mapped = null;
  if (/^[0-9]$/.test(e.key)) mapped = e.key;
  else if (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '^') mapped = e.key;
  else if (e.key === '*' || e.key === 'x' || e.key === 'X' || e.key === '×') mapped = '×';
  else if (e.key === '/' || e.key === '÷') mapped = '÷';

  if (mapped) {
    e.preventDefault();
    if (uiState.draft.length >= FORMULA_LEN) {
      SFX.play('error');
      Motion.shake(latestStageEl.querySelector('#ftl-active-row'));
      return;
    }
    SFX.play('click');
    uiState.draft += mapped;
    renderStage(latestStageEl, latestCtx);
  }
});

Theme.onChange(() => {
  if (latestStageEl && latestCtx) renderStage(latestStageEl, latestCtx);
});

mountGame({
  config: {
    id: 'formula-traffic-light',
    title: { zh: '等式红绿灯', en: 'Formula Traffic Light', ko: '수식 신호등' },
    category: 'FINAL',
    episode: 'EP 14',
    minPlayers: 1,
    maxPlayers: 2,
    defaultPlayers: 2,
    hasHiddenInfo: true,
    optionsSchema: [
      {
        key: 'maxRounds',
        label: { zh: '最大猜测轮数', en: 'Max Guess Rounds' },
        type: 'select',
        default: '8',
        choices: [
          { value: '6', label: { zh: '6 轮（经典 Wordle 硬核）', en: '6 Rounds (Hardcore)' } },
          { value: '8', label: { zh: '8 轮（总决赛标准）', en: '8 Rounds (Standard)' } },
          { value: '10', label: { zh: '10 轮（长盘推演）', en: '10 Rounds (Extended)' } },
        ],
      },
      {
        key: 'roundTimeSec',
        label: { zh: '每轮限时（双人对决）', en: 'Round Timer (1v1)' },
        type: 'select',
        default: '90',
        choices: [
          { value: '90', label: { zh: '90 秒（标准）', en: '90s (Standard)' } },
          { value: '300', label: { zh: '300 秒（原剧 5 分钟）', en: '300s (Original 5 Min)' } },
        ],
      },
      {
        key: 'tiebreakMode',
        label: { zh: '同轮双全绿破平规则', en: 'Simultaneous 9/9 Tie-Break' },
        type: 'select',
        default: 'speed',
        choices: [
          { value: 'speed', label: { zh: '提交更快者夺冠（竞速破平）', en: 'Faster Submission Wins' } },
          { value: 'sudden_death', label: { zh: '重设等式加时决胜（原剧加赛）', en: 'Sudden-Death Overtime' } },
        ],
      },
    ],
    rulesSummary: {
      zh: `### 总决赛第 3 场决胜局：等式红绿灯（EP 14 · 冠军诞生战）
- **核心玩法**：双人同步 **9 格数学 Wordle**（亦支持单人 1p 解码模式）。可用 16 种符号：数字 \`0–9\` 与运算符 \`+ - × ÷ = ^\`（均可重复使用）。
- **秘密设题（1v1）**：开局双方各自秘密编写一条恰好 **9 格**且数学上严格成立的目标等式，严禁前导零（如 \`05\`）、严禁连续符号、首尾须为数字、至少含 1 个 \`=\`（支持多等号如 \`9^0=1=5-4\`）。
- **精确运算优先级**：**\`^\`（幂运算，右结合，如名场面 \`9^0=1\`！）> \`× ÷\`（精确有理分数，零浮点误差）> \`+ -\`**；禁止除以 \`0\` 与 \`0^0\`。
- **交通灯反馈（精确多重计数）**：
  - 🟢 **绿灯**：该格符号与位置完全匹配；
  - 🟡 **黄灯**：该符号存在于目标等式中，但位置不对（严格遵守重复次数上限）；
  - 🔴 **红灯**：该符号不存在或已达出现上限。
- **冠军诞生**：率先在任意一轮亮出全部 **9/9 翡翠绿灯** 者，加冕《魔鬼的计谋》第三季总冠军！`,
      en: `### Grand Finale Match 3 Championship Decider: Formula Traffic Light (EP 14)
- **Core Game**: Simultaneous **9-slot Mathematical Wordle** (supports 1v1 Duel vs AI / Online / Pass & Play AND 1p Solo Wordle). Alphabet of 16 repeatable symbols: \`0–9\` and \`+ - × ÷ = ^\`.
- **Secret Setup (1v1)**: Both finalists secretly craft a valid **9-character** equation. Rules: at least one \`=\` (multi-equals like \`9^0=1=5-4\` allowed), digits at slots 1 & 9, no adjacent operators, no leading zeros (\`05\` forbidden; standalone \`0\` valid).
- **Exact Math Precedence**: **\`^\` (right-associative exponentiation — incl. iconic Finale \`9^0=1\`!) > \`× ÷\` (exact BigInt rationals) > \`+ -\`**. Division by zero & \`0^0\` forbidden.
- **Traffic Light Feedback (Exact Duplicate Counts)**:
  - 🟢 **Green**: Exact symbol & position;
  - 🟡 **Yellow**: Present in target at another slot (strict multiplicity cap);
  - 🔴 **Red**: Absent (or count already satisfied).
- **Championship**: First finalist to ignite all **9/9 Emerald Greens** wins the Season 3 Championship!`,
    },
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render(container, ctx) {
    const ev = ctx.lastEvent;
    const evKey = ev ? `${ev.type}-${ev.ts || ''}-${ctx.state.round}-${ctx.state.overtimeCount}` : null;
    if (ev && evKey !== uiState.lastEventKey) {
      uiState.lastEventKey = evKey;
      if (ev.type === 'MATCH_START' || ev.type === 'SUDDEN_DEATH') {
        uiState.draft = '';
        uiState.prevOppBestGreen = 0;
        if (ev.type === 'SUDDEN_DEATH') {
          ctx.sfx.play('reveal');
          ctx.log(
            ctx.lang === 'zh'
              ? '⚡ 双方同轮 9/9 全绿！进入总决赛加时决胜局！'
              : '⚡ Both finalists hit 9/9 Green simultaneously! Sudden-Death Overtime!',
            'alert'
          );
        }
      } else if (ev.type === 'GUESSING_START') {
        uiState.draft = '';
        ctx.sfx.play('reveal');
      } else if (ev.type === 'ROUND_EVALUATED') {
        uiState.draft = '';
        ctx.sfx.play('cardFlip');
      } else if (ev.type === 'MATCH_WIN') {
        uiState.draft = '';
        ctx.sfx.play('victory');
      }
    }

    renderStage(container, ctx);
  },
});
