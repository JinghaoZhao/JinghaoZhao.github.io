/**
 * Hidden Word (隐藏词语 / 히든 워드) — Cyber-Intelligence Semantic Radar UI
 * Day 5 Main Match (EP 11) · The Devil's Plan Season 3: Dead Again
 * Built natively with Motion.patchDOM, Motion.delegate, FLIP, scaleX, animateNumber & Dual-Theme.
 */

import { mountGame, SFX, I18n, UI, Motion, Theme } from '../../shared/sdk.js';
import {
  GameRules,
  CATEGORIES,
  LEXICON,
  MAX_HINTS,
  OVERLOAD_THRESHOLD,
} from './rules.js';

const RULES_SUMMARY = {
  zh: `### 游戏目标
共进行 **2 大轮** 轮流出题语义推理战（**第 2 轮全部得分 ×2 倍率**），通过精准控温提示或敏锐语义破译夺得全场第 1 名！

### 每轮流程
1. **秘密选题**：每位玩家开局持有装有 **5 个普通名词** 的私密信封。轮到你担任**出题者 (Host)** 时，从中秘密选出 1 个「隐藏词语」。
2. **语义提示阶段（≤ 10 个名词）**：
   - 出题者依次提交关联名词提示（**严禁直接包含隐藏词本身或其子串**）。
   - 系统离线语义引擎立即计算并向全场公开 **0.0% ~ 99.9% 语义相似度**！
   - **≥ 95.0% 过载警报**：一旦任意提示词相似度达到 **≥ 95.0%**，提示阶段立即强制终止！
   - 若满 10 词均未达 95%，系统高亮公开最高相似度提示后进入猜词阶段。
3. **同步猜词阶段**：
   - 其余玩家根据提示词与语义热力雷达秘密提交 **1 个猜测词**（支持中/英双语自由输入或从词库雷达点选）。
   - **恶魔碎片特权**：可消耗 **1 枚碎片** 解锁 **第 2 猜测槽**（每轮限用 1 枚）。

### 计分规则
- **猜词成功**：每位猜中者获得 **+1 分**（第 2 轮 **+2 分**），出题者得 0 分。
- **防守成功（无人猜中）**：出题者独得 **+1 分**（第 2 轮 **+2 分**）！`,
  en: `### Objective
Outsmart rivals across **2 rotating-Host rounds** (**Round 2 scores 2×!**). Control semantic heat as Host or crack the hidden noun as Guesser to claim #1!

### Turn Flow
1. **Secret Envelope Pick**: Every player holds a private 5-noun envelope. As active **Host**, secretly pick 1 unused noun as the Hidden Word.
2. **Semantic Hint Phase (Up to 10 Nouns)**:
   - Submit associated noun clues (free text or Temperature Radar quick-pick; **exact matches and substrings are blocked**).
   - The offline bilingual semantic engine immediately broadcasts **0.0% – 99.9% similarity**!
   - **≥ 95.0% Overload Stop**: Any hint reaching **≥ 95.0%** immediately halts the Hint Phase!
   - Otherwise, after 10 hints (or Host lock-in), the peak similarity clue is highlighted and guessing begins.
3. **Simultaneous Guess Phase**:
   - All non-Hosts secretly submit **1 guess** (type ZH/EN or pick from the Lexicon Radar).
   - **Devil's Piece Privilege**: Spend **1 Piece** to unlock a **2nd backup guess slot** (max 1 Piece per turn).

### Scoring
- **Matched**: Each correct guesser scores **+1 pt** (**+2** in R2); Host scores 0.
- **Defended (0 matches)**: Host scores **+1 pt** (**+2** in R2)!`,
};

const GAUGE_RADIUS = 86;
const GAUGE_ARC_LEN = Math.PI * GAUGE_RADIUS * (240 / 180); // 240° sweep ≈ 360.2

const uiState = {
  turnKey: '',
  hintInput: '',
  guess1: '',
  guess2: '',
  usePiece: false,
  guessCat: 'all',
  guessFilter: '',
  radarTempFilter: 'all', // 'all' | 'cold' | 'warm' | 'hot'
  lastGaugePct: 0,
  lastHintCountSeen: 0,
  lastPhaseSeen: '',
  prevScores: {},
  lastContainer: null,
  lastCtx: null,
  delegatedRoot: null,
};

function heatColorFor(pct, isLight) {
  if (pct >= OVERLOAD_THRESHOLD) return isLight ? '#be123c' : '#ef4444';
  if (pct >= 80) return isLight ? '#c2410c' : '#f97316';
  if (pct >= 50) return isLight ? '#b45309' : '#f59e0b';
  return isLight ? '#0284c7' : '#38bdf8';
}

function heatZoneLabel(pct, lang) {
  if (pct >= OVERLOAD_THRESHOLD) return lang === 'zh' ? '过载警报 95%+' : 'OVERLOAD 95%+';
  if (pct >= 80) return lang === 'zh' ? '炽热核心' : 'BLAZING HOT';
  if (pct >= 50) return lang === 'zh' ? '温暖信号' : 'WARM SIGNAL';
  if (pct > 0) return lang === 'zh' ? '低温探测' : 'COLD PROBE';
  return lang === 'zh' ? '雷达待机' : 'STANDBY';
}

function catLabel(catId, lang) {
  const c = CATEGORIES.find((x) => x.id === catId);
  if (!c) return catId;
  return lang === 'en' ? c.en : c.zh;
}

function bindDelegatedEvents(container) {
  if (uiState.delegatedRoot === container) return;
  uiState.delegatedRoot = container;

  const getCtx = () => uiState.lastCtx;
  const rerender = () => {
    if (uiState.lastContainer && uiState.lastCtx) {
      renderLab(uiState.lastContainer, uiState.lastCtx);
    }
  };

  // Host picks a secret word from envelope
  Motion.delegate(
    container,
    'click',
    '[data-pick-word]',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('cardFlip');
      const res = await ctx.dispatch({
        type: 'SELECT_WORD',
        payload: { wordId: btn.dataset.pickWord },
      });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hw-pick-word'
  );

  // Sync free-text inputs without triggering re-render on every keystroke
  Motion.delegate(
    container,
    'input',
    '#hw-hint-input',
    (_e, inp) => {
      uiState.hintInput = inp.value;
    },
    'hw-hint-input'
  );

  Motion.delegate(
    container,
    'input',
    '#hw-guess-1',
    (_e, inp) => {
      uiState.guess1 = inp.value;
    },
    'hw-guess-1'
  );

  Motion.delegate(
    container,
    'input',
    '#hw-guess-2',
    (_e, inp) => {
      uiState.guess2 = inp.value;
    },
    'hw-guess-2'
  );

  // Submit free-text hint form
  Motion.delegate(
    container,
    'submit',
    '#hw-hint-form',
    async (e, form) => {
      e.preventDefault();
      const ctx = getCtx();
      if (!ctx) return;
      const inp = form.querySelector('#hw-hint-input');
      const val = (inp?.value ?? uiState.hintInput).trim();
      const res = await ctx.dispatch({ type: 'SUBMIT_HINT', payload: { text: val } });
      if (res.ok) {
        uiState.hintInput = '';
        if (inp) inp.value = '';
        ctx.sfx.play('bid');
      } else {
        ctx.sfx.play('error');
        Motion.shake(inp || form);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hw-hint-submit'
  );

  // Host quick-pick Temperature Radar chip
  Motion.delegate(
    container,
    'click',
    '[data-radar-hint]',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      const text = ctx.lang === 'en' ? btn.dataset.radarEn : btn.dataset.radarZh;
      const alt = ctx.lang === 'en' ? btn.dataset.radarZh : btn.dataset.radarEn;
      const res = await ctx.dispatch({
        type: 'SUBMIT_HINT',
        payload: { text, en: alt },
      });
      if (res.ok) {
        ctx.sfx.play('bid');
      } else {
        ctx.sfx.play('error');
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hw-radar-hint'
  );

  // Host temperature filter
  Motion.delegate(
    container,
    'click',
    '[data-temp-filter]',
    (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('click');
      uiState.radarTempFilter = btn.dataset.tempFilter;
      rerender();
    },
    'hw-temp-filter'
  );

  // Host finish hints early
  Motion.delegate(
    container,
    'click',
    '#hw-finish-hints',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('reveal');
      const res = await ctx.dispatch({ type: 'FINISH_HINTS', payload: {} });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hw-finish-hints'
  );

  // Guesser Piece extra-guess toggle
  Motion.delegate(
    container,
    'change',
    '#hw-use-piece',
    (_e, chk) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('click');
      uiState.usePiece = Boolean(chk.checked);
      rerender();
    },
    'hw-use-piece'
  );

  // Guesser category filter tab
  Motion.delegate(
    container,
    'click',
    '[data-guess-cat]',
    (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('click');
      uiState.guessCat = btn.dataset.guessCat;
      rerender();
    },
    'hw-guess-cat'
  );

  // Guesser click lexicon candidate chip -> fills Guess 1 (or Guess 2 if Guess 1 filled & usePiece on)
  Motion.delegate(
    container,
    'click',
    '[data-lex-pick]',
    (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('click');
      const word = ctx.lang === 'en' ? btn.dataset.lexEn : btn.dataset.lexZh;
      const inp1 = container.querySelector('#hw-guess-1');
      const inp2 = container.querySelector('#hw-guess-2');
      if (uiState.usePiece && uiState.guess1.trim() && !uiState.guess2.trim()) {
        uiState.guess2 = word;
        if (inp2) inp2.value = word;
      } else {
        uiState.guess1 = word;
        if (inp1) inp1.value = word;
      }
    },
    'hw-lex-pick'
  );

  // Guesser submit guess form
  Motion.delegate(
    container,
    'submit',
    '#hw-guess-form',
    async (e, form) => {
      e.preventDefault();
      const ctx = getCtx();
      if (!ctx) return;
      const g1 = (form.querySelector('#hw-guess-1')?.value ?? uiState.guess1).trim();
      const g2 = (form.querySelector('#hw-guess-2')?.value ?? uiState.guess2).trim();
      const res = await ctx.dispatch({
        type: 'SUBMIT_GUESS',
        payload: { guess1: g1, guess2: g2, usePiece: uiState.usePiece },
      });
      if (res.ok) {
        ctx.sfx.play(uiState.usePiece ? 'pieceGain' : 'bid');
      } else {
        ctx.sfx.play('error');
        Motion.shake(form);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hw-guess-submit'
  );

  // Advance turn after reveal
  Motion.delegate(
    container,
    'click',
    '#hw-advance-turn',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('click');
      const res = await ctx.dispatch({ type: 'ADVANCE_TURN', payload: {} });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hw-advance-turn'
  );
}

function renderLab(container, ctx) {
  const { state, mySeatId, lang, sfx, log } = ctx;
  uiState.lastContainer = container;
  uiState.lastCtx = ctx;
  bindDelegatedEvents(container);

  const turnKey = `${state.round}:${state.hostCursor}:${mySeatId || 'spec'}`;
  if (uiState.turnKey !== turnKey) {
    uiState.turnKey = turnKey;
    uiState.hintInput = '';
    uiState.guess1 = '';
    uiState.guess2 = '';
    uiState.usePiece = false;
    uiState.lastGaugePct = 0;
    uiState.lastHintCountSeen = 0;
  }

  if (state.round === 1 && state.hostCursor === 0 && state.phase === 'select_word' && state.turnHistoryCount === 0) {
    uiState.prevScores = {};
  }

  // Contextual SFX on new hints & phase changes
  if (state.hints.length > uiState.lastHintCountSeen) {
    uiState.lastHintCountSeen = state.hints.length;
    const lastH = state.hints[state.hints.length - 1];
    if (lastH?.overload) {
      sfx.play('eliminate');
      log(
        lang === 'zh'
          ? `🚨 提示词「${lastH.text}」相似度 ${lastH.similarity.toFixed(1)}% ≥ 95%！触发过载警报！`
          : `🚨 Hint "${lastH.text}" hit ${lastH.similarity.toFixed(1)}% (≥95%)! OVERLOAD STOP!`,
        'alert'
      );
    } else if (lastH) {
      sfx.play('tick');
    }
  }

  const phaseSig = `${state.round}:${state.hostCursor}:${state.phase}`;
  if (phaseSig !== uiState.lastPhaseSeen) {
    uiState.lastPhaseSeen = phaseSig;
    if (state.phase === 'turn_reveal' && state.turnReveal) {
      sfx.play(state.turnReveal.hostDefended ? 'reveal' : 'pieceGain');
      log(
        lang === 'zh'
          ? `🔍 隐藏词语揭晓：【${state.turnReveal.target.zh} / ${state.turnReveal.target.en}】 — ${
              state.turnReveal.hostDefended ? '出题者防守成功！' : '猜词者成功破译！'
            }`
          : `🔍 Hidden Word revealed: [${state.turnReveal.target.en}] — ${
              state.turnReveal.hostDefended ? 'Host DEFENDED!' : 'MATCH cracked!'
            }`,
        'system'
      );
    }
  }

  const isLight = Theme.get() === 'light';
  const me = state.players.find((p) => p.seatId === mySeatId) || null;
  const hostPl = state.players.find((p) => p.seatId === state.hostSeatId) || null;
  const isHost = Boolean(mySeatId && mySeatId === state.hostSeatId);
  const nameOf = (sid) => state.players.find((p) => p.seatId === sid)?.name || sid;

  // Capture FLIP rects on clue list before patching DOM so newly sorted hot clues glide smoothly!
  const clueListEl = container.querySelector('#hw-clue-list');
  const prevClueRects = clueListEl ? Motion.captureFlip(clueListEl, '[data-motion-key]') : null;

  // Compute gauge reading (peak similarity or latest hint similarity)
  const latestHint = state.hints[state.hints.length - 1] || null;
  const peakHint = state.maxHintIndex >= 0 ? state.hints[state.maxHintIndex] : null;
  const maxSim = state.hints.reduce((m, h) => Math.max(m, h.similarity), 0);
  const displayPct =
    state.phase === 'hint_phase'
      ? latestHint
        ? latestHint.similarity
        : 0
      : peakHint
      ? peakHint.similarity
      : maxSim;
  const gaugeColor = heatColorFor(displayPct, isLight);
  const dashOffset = GAUGE_ARC_LEN * (1 - Math.max(0, Math.min(100, displayPct)) / 100);

  // Sort hints descending by similarity for Sonar Radar list
  const sortedHints = state.hints
    .map((h, origIdx) => ({ ...h, origIdx }))
    .sort((a, b) => b.similarity - a.similarity || b.index - a.index);

  // Phase header text
  let phaseHeadline = '';
  let phaseSub = '';
  if (state.phase === 'select_word') {
    phaseHeadline = lang === 'zh' ? '阶段一 · 秘密抽取隐藏词' : 'PHASE 1 · SECRET ENVELOPE PICK';
    phaseSub = isHost
      ? lang === 'zh'
        ? '轮到你担任出题者！从下方 5 个私密词卡中挑选 1 个设为本轮隐藏词语。'
        : 'You are the Host! Pick 1 unused word from your private 5-word envelope.'
      : lang === 'zh'
      ? `等待出题者【${hostPl?.name || ''}】从信封中选定隐藏词语...`
      : `Waiting for Host ${hostPl?.name || ''} to select a secret word...`;
  } else if (state.phase === 'hint_phase') {
    phaseHeadline = lang === 'zh' ? `阶段二 · 语义提示控温 (${state.hints.length}/${MAX_HINTS})` : `PHASE 2 · SEMANTIC HINTS (${state.hints.length}/${MAX_HINTS})`;
    phaseSub = isHost
      ? lang === 'zh'
        ? '输入名词或点选雷达词条引导/误导全场。警惕：一旦相似度 ≥ 95.0% 将立即过载终止！'
        : 'Submit noun hints to steer the table. Warning: hitting ≥ 95.0% triggers immediate overload stop!'
      : lang === 'zh'
      ? `出题者【${hostPl?.name || ''}】正在发送语义提示，实时观察声呐热力雷达！`
      : `Host ${hostPl?.name || ''} is broadcasting clues — monitor the semantic radar!`;
  } else if (state.phase === 'guess_phase') {
    phaseHeadline = lang === 'zh' ? '阶段三 · 同步秘密猜词' : 'PHASE 3 · SIMULTANEOUS GUESSING';
    phaseSub = isHost
      ? lang === 'zh'
        ? '提示阶段已锁定！等待所有猜词者提交最终答案——若无人猜中，你将独得防守分！'
        : 'Hints locked! Waiting for guessers — defend against everyone to score!'
      : lang === 'zh'
      ? '结合左侧语义相似度雷达推理真实隐藏词！可花 1 碎片开启第 2 猜测槽。'
      : 'Deduce the hidden word from the semantic radar! Spend 1 Piece for a 2nd backup guess.';
  } else {
    phaseHeadline = lang === 'zh' ? '本轮裁决 · 隐藏词语揭晓' : 'TURN VERDICT · HIDDEN WORD REVEALED';
    phaseSub = lang === 'zh'
      ? '核对匹配与防守得分，准备轮换下一位出题者！'
      : 'Review MATCH & DEFENDED verdicts before rotating to the next Host!';
  }

  // Build Right-Side Interactive Action Panel
  let actionPanelHtml = '';
  if (state.phase === 'select_word') {
    if (isHost) {
      actionPanelHtml = `
        <section class="hw-panel" data-motion-key="hw-action-select">
          <div class="hw-panel-head">
            <span class="hw-panel-title">✉ ${lang === 'zh' ? '你的 5 词秘密信封 (仅你可见)' : 'YOUR SECRET 5-WORD ENVELOPE'}</span>
            <span class="dp-badge">${lang === 'zh' ? '出题者专属' : 'HOST ONLY'}</span>
          </div>
          <div class="hw-envelope-grid">
            ${state.myEnvelope
              .map(
                (w) => `
                <button type="button" class="hw-word-card ${w.used ? 'is-used' : ''}" data-pick-word="${UI.escapeHtml(w.wordId)}" data-motion-key="env-${UI.escapeHtml(w.wordId)}" ${w.used ? 'disabled' : ''}>
                  <span style="font-size:10px;font-family:var(--dp-font-mono);color:var(--dp-brass);text-transform:uppercase;">
                    ${UI.escapeHtml(catLabel(w.cat, lang))}${w.used ? (lang === 'zh' ? ' · 已用' : ' · USED') : ''}
                  </span>
                  <span class="hw-word-main">${UI.escapeHtml(lang === 'en' ? w.en : w.zh)}</span>
                  <span class="hw-word-sub">${UI.escapeHtml(lang === 'en' ? w.zh : w.en)}</span>
                </button>
              `
              )
              .join('')}
          </div>
        </section>
      `;
    } else {
      actionPanelHtml = `
        <section class="hw-panel" data-motion-key="hw-action-wait-select">
          <div class="hw-panel-head">
            <span class="hw-panel-title">◌ ${lang === 'zh' ? '情报侦听中' : 'SIGNAL STANDBY'}</span>
          </div>
          <p style="margin:0;font-size:13.5px;color:var(--dp-ink-muted);">
            ${
              lang === 'zh'
                ? `出题者【${UI.escapeHtml(hostPl?.name || '')}】正在拆阅信封并挑选本轮隐藏词语，请准备分析即将到来的语义雷达信号...`
                : `Host ${UI.escapeHtml(hostPl?.name || '')} is picking a secret target from their envelope...`
            }
          </p>
        </section>
      `;
    }
  } else if (state.phase === 'hint_phase') {
    if (isHost && state.secretTarget) {
      const filteredRadar = state.hostRadarOptions.filter((opt) => {
        if (uiState.radarTempFilter === 'cold') return opt.sim < 55;
        if (uiState.radarTempFilter === 'warm') return opt.sim >= 55 && opt.sim < 80;
        if (uiState.radarTempFilter === 'hot') return opt.sim >= 80;
        return true;
      });
      actionPanelHtml = `
        <section class="hw-panel" data-motion-key="hw-action-hint">
          <div class="hw-secret-banner">
            <div>
              <div style="font-size:10.5px;font-family:var(--dp-font-mono);color:var(--dp-brass);letter-spacing:0.1em;">
                ${lang === 'zh' ? '本轮隐藏词语 (严禁泄露字根)' : 'SECRET TARGET WORD (NO SUBSTRING LEAKS)'}
              </div>
              <div style="font-size:21px;font-weight:800;color:var(--dp-ink);">
                ${UI.escapeHtml(lang === 'en' ? state.secretTarget.en : state.secretTarget.zh)}
                <span style="font-size:13px;font-weight:500;color:var(--dp-ink-muted);margin-left:6px;">
                  ${UI.escapeHtml(lang === 'en' ? state.secretTarget.zh : state.secretTarget.en)} · ${UI.escapeHtml(catLabel(state.secretTarget.cat, lang))}
                </span>
              </div>
            </div>
            <button type="button" class="dp-btn dp-btn-sm dp-btn-primary" id="hw-finish-hints" ${state.hints.length >= 1 ? '' : 'disabled'}>
              ${lang === 'zh' ? '结束提示 · 开启猜词 →' : 'Lock Hints & Open Guessing →'}
            </button>
          </div>

          <form class="hw-form-row" id="hw-hint-form">
            <input class="dp-input" id="hw-hint-input" type="text" maxlength="24" autocomplete="off" value="${UI.escapeHtml(uiState.hintInput)}" placeholder="${
              lang === 'zh' ? '自由输入任意中/英名词提示（如：岩浆、火焰、火山口...）' : 'Type any noun clue (ZH or EN)...'
            }" />
            <button type="submit" class="dp-btn dp-btn-primary">${lang === 'zh' ? '发射提示' : 'Send Clue'}</button>
          </form>

          <div>
            <div class="hw-panel-head" style="margin-bottom:7px;">
              <span class="hw-panel-title">${lang === 'zh' ? '温区速选雷达 (不透剧分数·凭直觉控温)' : 'TEMPERATURE RADAR QUICK-PICK'}</span>
              <div style="display:flex;gap:4px;">
                ${[
                  ['all', { zh: '全部', en: 'All' }],
                  ['cold', { zh: '冷区', en: 'Cold' }],
                  ['warm', { zh: '温区', en: 'Warm' }],
                  ['hot', { zh: '热区', en: 'Hot' }],
                ]
                  .map(
                    ([k, lbl]) => `
                    <button type="button" class="hw-cat-tab ${uiState.radarTempFilter === k ? 'is-active' : ''}" data-temp-filter="${k}">
                      ${UI.escapeHtml(I18n.t(lbl))}
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </div>
            <div class="hw-radar-chips">
              ${filteredRadar
                .map((opt) => {
                  const dotCol = heatColorFor(opt.sim, isLight);
                  const risky = opt.sim >= OVERLOAD_THRESHOLD;
                  return `
                    <button type="button" class="hw-radar-chip ${risky ? 'is-risky' : ''}" data-radar-hint="1" data-radar-zh="${UI.escapeHtml(opt.zh)}" data-radar-en="${UI.escapeHtml(opt.en)}">
                      <span class="hw-radar-dot" style="background:${dotCol};"></span>
                      <span>${UI.escapeHtml(lang === 'en' ? opt.en : opt.zh)}</span>
                      ${risky ? '<span style="font-size:10px;">⚠</span>' : ''}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        </section>
      `;
    } else {
      actionPanelHtml = `
        <section class="hw-panel" data-motion-key="hw-action-watch-hints">
          <div class="hw-panel-head">
            <span class="hw-panel-title">📡 ${lang === 'zh' ? '实时接收提示流' : 'LIVE CLUE STREAM'}</span>
            <span class="dp-badge">${state.hints.length}/${MAX_HINTS}</span>
          </div>
          <p style="margin:0;font-size:13.5px;color:var(--dp-ink-muted);">
            ${
              lang === 'zh'
                ? `出题者【${UI.escapeHtml(hostPl?.name || '')}】正在逐条发射名词提示。观察左侧相似度排序与热力表盘，提示满 10 条、达到 ≥95% 过载或出题者锁定时将立即开启猜词！`
                : `Host ${UI.escapeHtml(hostPl?.name || '')} is sending hints. Study the similarity radar — guessing opens on 10 hints, ≥95% overload, or Host lock-in!`
            }
          </p>
        </section>
      `;
    }
  } else if (state.phase === 'guess_phase') {
    const canGuess = Boolean(me && !isHost && state.pendingSeatIds.includes(mySeatId));
    const filteredLex = LEXICON.filter((w) => uiState.guessCat === 'all' || w.cat === uiState.guessCat);

    if (isHost) {
      const doneGuessers = state.players.filter((p) => !p.isHost && p.submittedGuess).length;
      const totalGuessers = state.players.length - 1;
      actionPanelHtml = `
        <section class="hw-panel" data-motion-key="hw-action-host-wait">
          <div class="hw-secret-banner">
            <div>
              <div style="font-size:10.5px;font-family:var(--dp-font-mono);color:var(--dp-brass);">${lang === 'zh' ? '你的隐藏词语' : 'YOUR HIDDEN WORD'}</div>
              <div style="font-size:21px;font-weight:800;">
                ${state.secretTarget ? UI.escapeHtml(lang === 'en' ? `${state.secretTarget.en} (${state.secretTarget.zh})` : `${state.secretTarget.zh} (${state.secretTarget.en})`) : '—'}
              </div>
            </div>
            <span class="dp-badge dp-tabular">${doneGuessers}/${totalGuessers} ${lang === 'zh' ? '已提交' : 'LOCKED'}</span>
          </div>
          <p style="margin:0;font-size:13px;color:var(--dp-ink-muted);">
            ${
              lang === 'zh'
                ? `猜词者正在根据你的线索破译答案！若全部 ${totalGuessers} 人均未猜中，你将斩获 +${state.multiplier} 防守分！`
                : `Guessers are decoding your clues! Defend against all ${totalGuessers} rivals to earn +${state.multiplier} pts!`
            }
          </p>
        </section>
      `;
    } else if (!canGuess) {
      actionPanelHtml = `
        <section class="hw-panel" data-motion-key="hw-action-guess-locked">
          <div style="padding:14px;border-radius:11px;background:var(--hw-match-soft);border:1px solid var(--hw-match-border);text-align:center;">
            <div style="font-weight:800;color:var(--hw-match);margin-bottom:4px;">✓ ${lang === 'zh' ? '猜测答案已加密锁定' : 'GUESS ENCRYPTED & LOCKED'}</div>
            <div style="font-size:12.5px;color:var(--dp-ink-muted);">
              ${
                state.myGuess
                  ? `${lang === 'zh' ? '你的提交' : 'Submitted'}: <strong>${UI.escapeHtml(state.myGuess.guess1)}</strong>${
                      state.myGuess.usedPiece && state.myGuess.guess2 ? ` / <strong>${UI.escapeHtml(state.myGuess.guess2)}</strong> (◆1)` : ''
                    }`
                  : lang === 'zh'
                  ? '观战模式 · 等待揭晓...'
                  : 'Spectating · awaiting reveal...'
              }
            </div>
          </div>
        </section>
      `;
    } else {
      actionPanelHtml = `
        <section class="hw-panel" data-motion-key="hw-action-guess">
          <div class="hw-panel-head">
            <span class="hw-panel-title">🎯 ${lang === 'zh' ? '提交秘密猜测' : 'SUBMIT SECRET GUESS'}</span>
            ${me ? UI.renderPieceBadge(me.pieces) : ''}
          </div>

          <form id="hw-guess-form" style="display:flex;flex-direction:column;gap:10px;">
            <div class="hw-form-row">
              <input class="dp-input" id="hw-guess-1" type="text" maxlength="24" autocomplete="off" value="${UI.escapeHtml(uiState.guess1)}" placeholder="${
                lang === 'zh' ? '输入你的猜测名词（中文或英文），或点击下方词库速填' : 'Type your guess (EN or ZH), or click lexicon below...'
              }" />
            </div>

            ${
              me && me.pieces >= 1
                ? `<label class="hw-piece-toggle">
                    <span style="display:flex;align-items:center;gap:8px;">
                      <input type="checkbox" id="hw-use-piece" ${uiState.usePiece ? 'checked' : ''} />
                      <span><strong>◆1 ${lang === 'zh' ? '碎片特权' : 'Piece Privilege'}</strong> · ${
                        lang === 'zh' ? '额外多猜 1 个词（双保险！）' : 'Unlock a 2nd backup guess!'
                      }</span>
                    </span>
                    <span class="dp-badge">${lang === 'zh' ? '每题限1枚' : 'MAX 1'}</span>
                  </label>`
                : ''
            }

            ${
              uiState.usePiece && me && me.pieces >= 1
                ? `<div class="hw-form-row">
                    <input class="dp-input" id="hw-guess-2" type="text" maxlength="24" autocomplete="off" value="${UI.escapeHtml(uiState.guess2)}" placeholder="${
                      lang === 'zh' ? '第 2 猜测词（碎片特权槽）...' : '2nd backup guess word (Piece slot)...'
                    }" />
                  </div>`
                : ''
            }

            <button type="submit" class="dp-btn dp-btn-primary" style="min-height:44px;">
              ${lang === 'zh' ? '锁定秘密猜测 →' : 'Lock In Secret Guess →'}
            </button>
          </form>

          <div>
            <div class="hw-panel-head" style="margin-bottom:6px;">
              <span class="hw-panel-title">${lang === 'zh' ? '64 词双语词库参考 (点击填入)' : '64-WORD BILINGUAL LEXICON (CLICK TO FILL)'}</span>
            </div>
            <div class="hw-cat-tabs" id="hw-cat-tabs" data-motion-key="hw-cat-tabs">
              <button type="button" class="hw-cat-tab ${uiState.guessCat === 'all' ? 'is-active' : ''}" data-guess-cat="all" data-motion-key="cat-all">
                ${lang === 'zh' ? '全部' : 'All'}
              </button>
              ${CATEGORIES.map(
                (c) => `
                <button type="button" class="hw-cat-tab ${uiState.guessCat === c.id ? 'is-active' : ''}" data-guess-cat="${c.id}" data-motion-key="cat-${c.id}">
                  ${UI.escapeHtml(lang === 'en' ? c.en : c.zh)}
                </button>
              `
              ).join('')}
            </div>
            <div class="hw-radar-chips" style="margin-top:8px;">
              ${filteredLex
                .map(
                  (w) => `
                  <button type="button" class="hw-radar-chip" data-lex-pick="1" data-lex-zh="${UI.escapeHtml(w.zh)}" data-lex-en="${UI.escapeHtml(w.en)}">
                    ${UI.escapeHtml(lang === 'en' ? w.en : w.zh)}
                  </button>
                `
                )
                .join('')}
            </div>
          </div>
        </section>
      `;
    }
  } else if (state.turnReveal) {
    const rev = state.turnReveal;
    const myPendingAdv = Boolean(mySeatId && state.pendingSeatIds.includes(mySeatId));
    actionPanelHtml = `
      <section class="hw-panel" data-motion-key="hw-action-reveal">
        <div class="hw-reveal-hero">
          <div>
            <div style="font-size:10.5px;font-family:var(--dp-font-mono);color:var(--dp-brass);letter-spacing:0.1em;">
              ${lang === 'zh' ? `隐藏词语揭晓 · ${catLabel(rev.target.cat, lang)}` : `HIDDEN WORD REVEALED · ${catLabel(rev.target.cat, lang)}`}
            </div>
            <div class="hw-reveal-word">
              ${UI.escapeHtml(lang === 'en' ? rev.target.en : rev.target.zh)}
              <span style="font-size:15px;font-weight:500;color:var(--dp-ink-muted);margin-left:6px;">
                ${UI.escapeHtml(lang === 'en' ? rev.target.zh : rev.target.en)}
              </span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="hw-stamp ${rev.hostDefended ? 'is-defended' : 'is-match'}">
              ${
                rev.hostDefended
                  ? lang === 'zh'
                    ? `🛡 DEFENDED · 出题者 +${rev.hostDelta}`
                    : `🛡 DEFENDED · HOST +${rev.hostDelta}`
                  : lang === 'zh'
                  ? `✓ BREACHED · 破译成功`
                  : `✓ BREACHED · CRACKED`
              }
            </span>
            ${
              myPendingAdv && state.phase === 'turn_reveal'
                ? `<button type="button" class="dp-btn dp-btn-primary" id="hw-advance-turn">
                    ${lang === 'zh' ? '下一位出题者 →' : 'Next Host →'}
                  </button>`
                : ''
            }
          </div>
        </div>

        <div class="hw-results-grid">
          ${rev.results
            .map(
              (r) => `
              <div class="hw-res-card ${r.matched ? 'is-match' : ''}" data-motion-key="rev-${UI.escapeHtml(r.seatId)}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <strong>${UI.escapeHtml(nameOf(r.seatId))}</strong>
                  <span class="hw-stamp ${r.matched ? 'is-match' : 'is-missed'}">
                    ${r.matched ? `MATCH +${r.delta}` : 'MISSED'}
                  </span>
                </div>
                <div style="font-size:13px;color:var(--dp-ink);">
                  #1: <strong>${UI.escapeHtml(r.guess1)}</strong>
                  ${r.usedPiece ? `<br/>#2 (◆1): <strong>${UI.escapeHtml(r.guess2 || '—')}</strong>` : ''}
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      </section>
    `;
  }

  const html = `
    <div class="hw-lab" data-motion-key="hw-root">
      <div class="hw-top-bar" data-motion-key="hw-top">
        <div class="hw-stat-card" data-motion-key="hw-phase-card">
          <div class="hw-stat-label">
            <span>${lang === 'zh' ? `第 ${state.round}/${state.totalRounds} 大轮` : `ROUND ${state.round}/${state.totalRounds}`}</span>
            <span class="dp-badge ${state.multiplier > 1 ? 'dp-badge-crimson' : ''}">
              ${state.multiplier > 1 ? (lang === 'zh' ? '🔥 R2 双倍积分 ×2' : '🔥 R2 DOUBLE ×2') : '×1 PTS'}
            </span>
          </div>
          <div class="hw-stat-title">${UI.escapeHtml(phaseHeadline)}</div>
          <div class="hw-stat-sub">${UI.escapeHtml(phaseSub)}</div>
        </div>

        <div class="hw-stat-card" data-motion-key="hw-host-card">
          <div class="hw-stat-label"><span>${lang === 'zh' ? '当前出题者 (HOST)' : 'ACTIVE HOST'}</span></div>
          <div style="font-size:19px;font-weight:800;color:var(--dp-ink);">
            <span style="color:var(--dp-brass);margin-right:6px;">${UI.escapeHtml(hostPl?.avatar || '◆')}</span>
            ${UI.escapeHtml(hostPl?.name || '—')}
          </div>
          <div class="hw-stat-sub dp-tabular">
            ${lang === 'zh' ? `顺位 ${state.hostCursor + 1} / ${state.players.length}` : `Turn ${state.hostCursor + 1} / ${state.players.length}`}
          </div>
        </div>

        <div class="hw-stat-card" data-motion-key="hw-me-card">
          <div class="hw-stat-label">
            <span>${lang === 'zh' ? '我的情报积分' : 'MY STANDING'}</span>
            ${me ? UI.renderPieceBadge(me.pieces) : ''}
          </div>
          <div class="dp-tabular" id="hw-my-score" style="font-family:var(--dp-font-mono);font-size:22px;font-weight:800;color:var(--dp-brass-bright);">
            ${me ? `${me.score} ${lang === 'zh' ? '分' : 'pts'}` : '—'}
          </div>
          <div class="hw-stat-sub dp-tabular">
            ${
              me
                ? lang === 'zh'
                  ? `猜中 ${me.correctGuesses} 次 · 防守成功 ${me.successfulDefenses} 次`
                  : `${me.correctGuesses} matches · ${me.successfulDefenses} defenses`
                : lang === 'zh'
                ? '观战视角'
                : 'Spectator'
            }
          </div>
        </div>
      </div>

      <div class="hw-standings-strip" data-motion-key="hw-standings">
        ${state.players
          .map(
            (p) => `
            <div class="hw-player-pill ${p.isHost ? 'is-host' : ''} ${p.submittedGuess ? 'is-locked' : ''}" data-motion-key="pl-${UI.escapeHtml(p.seatId)}">
              <span style="color:var(--dp-brass);">${UI.escapeHtml(p.avatar)}</span>
              <span>${UI.escapeHtml(p.name)}</span>
              ${p.isHost ? `<span class="dp-badge" style="padding:1px 6px;font-size:9.5px;">HOST</span>` : ''}
              ${p.submittedGuess ? `<span style="color:var(--hw-match);font-size:11px;">✓</span>` : ''}
              <span class="hw-player-score" id="hw-score-${UI.escapeHtml(p.seatId)}">${p.score}</span>
            </div>
          `
          )
          .join('')}
      </div>

      <div class="hw-main-grid" data-motion-key="hw-main-grid">
        <section class="hw-panel" data-motion-key="hw-radar-panel">
          <div class="hw-panel-head">
            <span class="hw-panel-title">◈ ${lang === 'zh' ? '语义热力雷达 (SEMANTIC HEAT)' : 'SEMANTIC HEAT RADAR'}</span>
            <span class="dp-tabular" style="font-family:var(--dp-font-mono);font-size:11.5px;color:var(--dp-ink-muted);">
              ${state.hints.length}/${MAX_HINTS} ${lang === 'zh' ? '提示' : 'CLUES'}
            </span>
          </div>

          <div class="hw-gauge-wrap" data-motion-key="hw-gauge">
            <svg class="hw-gauge-svg" viewBox="0 0 240 170" aria-hidden="true">
              <path class="hw-gauge-bg" d="M 45.5 148 A 86 86 0 1 1 194.5 148" />
              <path
                class="hw-gauge-arc"
                d="M 45.5 148 A 86 86 0 1 1 194.5 148"
                stroke="${gaugeColor}"
                stroke-dasharray="${GAUGE_ARC_LEN.toFixed(1)}"
                stroke-dashoffset="${dashOffset.toFixed(1)}"
              />
            </svg>
            <div class="hw-gauge-readout">
              <div class="hw-gauge-pct" id="hw-gauge-pct">${displayPct.toFixed(1)}%</div>
              <div class="hw-gauge-zone" style="color:${gaugeColor};">${UI.escapeHtml(heatZoneLabel(displayPct, lang))}</div>
            </div>
          </div>

          ${
            state.overloadTriggered
              ? `<div class="hw-overload-banner" data-motion-key="hw-overload-banner">
                  🚨 ${lang === 'zh' ? '相似度突破 ≥ 95.0% 过载阈值！提示阶段立即强制终止！' : '≥ 95.0% OVERLOAD BREACHED! Hint phase halted immediately!'}
                </div>`
              : ''
          }

          <div class="hw-panel-head">
            <span class="hw-panel-title">${lang === 'zh' ? '声呐排序提示列表 (高 → 低)' : 'SONAR-SORTED CLUES (HIGH → LOW)'}</span>
          </div>

          <div class="hw-clue-list" id="hw-clue-list" data-motion-key="hw-clue-list">
            ${
              sortedHints.length
                ? sortedHints
                    .map((h) => {
                      const col = heatColorFor(h.similarity, isLight);
                      const isPeak = h.origIdx === state.maxHintIndex;
                      return `
                        <div class="hw-clue-row ${isPeak ? 'is-peak' : ''} ${h.overload ? 'is-overload' : ''}" data-motion-key="clue-${h.index}">
                          <div class="hw-clue-top">
                            <span class="hw-clue-word">
                              <span class="hw-clue-idx">#${h.index}</span>
                              <span>${UI.escapeHtml(h.text)}</span>
                              ${h.alt ? `<span style="font-size:11.5px;color:var(--dp-ink-faint);font-weight:500;">${UI.escapeHtml(h.alt)}</span>` : ''}
                              ${h.overload ? `<span class="dp-badge dp-badge-crimson">≥95% OVERLOAD</span>` : isPeak ? `<span class="dp-badge">★ PEAK</span>` : ''}
                            </span>
                            <span class="hw-clue-pct" style="color:${col};">${h.similarity.toFixed(1)}%</span>
                          </div>
                          <div class="hw-sim-track">
                            <div class="hw-sim-fill" data-sim-ratio="${(h.similarity / 100).toFixed(4)}" style="background:${col};"></div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')
                : `<div style="font-size:12.5px;color:var(--dp-ink-faint);text-align:center;padding:14px 0;">
                    ${lang === 'zh' ? '尚未发射语义提示词。' : 'No semantic clues broadcast yet.'}
                  </div>`
            }
          </div>
        </section>

        <div data-motion-key="hw-right-col">${actionPanelHtml}</div>
      </div>
    </div>
  `;

  Motion.patchDOM(container, html);

  // Play FLIP glide when a hotter clue leaps up the sonar list!
  const nextClueList = container.querySelector('#hw-clue-list');
  if (prevClueRects && prevClueRects.size > 0 && nextClueList) {
    Motion.playFlip(nextClueList, prevClueRects, { duration: 220 });
  }

  // GPU scaleX similarity bars via Motion.setProgress
  container.querySelectorAll('.hw-sim-fill[data-sim-ratio]').forEach((bar) => {
    Motion.setProgress(bar, Number(bar.dataset.simRatio));
  });

  // Sliding indicator on Guesser category tabs
  const catTrack = container.querySelector('#hw-cat-tabs');
  const activeCat = catTrack?.querySelector('.hw-cat-tab.is-active');
  if (catTrack && activeCat) {
    Motion.slidingIndicator(catTrack, activeCat);
  }

  // Animate radial gauge percentage readout
  if (Math.abs(displayPct - uiState.lastGaugePct) > 0.05) {
    Motion.animateNumber(container.querySelector('#hw-gauge-pct'), uiState.lastGaugePct, displayPct, {
      duration: 320,
      format: (v) => `${v.toFixed(1)}%`,
      flash: false,
    });
    uiState.lastGaugePct = displayPct;
  }

  // Animate player score increments
  for (const p of state.players) {
    const prevS = uiState.prevScores[p.seatId];
    if (prevS !== undefined && prevS !== p.score) {
      Motion.animateNumber(container.querySelector(`#hw-score-${CSS.escape(p.seatId)}`), prevS, p.score, {
        duration: 260,
        format: (v) => String(Math.round(v)),
        flash: true,
      });
      if (p.seatId === mySeatId) {
        const unit = lang === 'zh' ? '分' : 'pts';
        Motion.animateNumber(container.querySelector('#hw-my-score'), prevS, p.score, {
          duration: 260,
          format: (v) => `${Math.round(v)} ${unit}`,
          flash: true,
        });
      }
    }
    uiState.prevScores[p.seatId] = p.score;
  }
}

Theme.onChange(() => {
  if (uiState.lastContainer && uiState.lastCtx) {
    renderLab(uiState.lastContainer, uiState.lastCtx);
  }
});

mountGame({
  config: {
    id: 'hidden-word',
    title: { zh: '隐藏词语', en: 'Hidden Word', ko: '히든 워드' },
    category: 'MAIN MATCH',
    episode: 'EP 11',
    minPlayers: 2,
    maxPlayers: 8,
    defaultPlayers: 5,
    hasHiddenInfo: true,
    optionsSchema: [
      {
        key: 'totalRounds',
        label: { zh: '比赛大轮数', en: 'Total Rounds' },
        type: 'select',
        default: '2',
        choices: [
          { value: '2', label: { zh: '2 大轮（R2 双倍积分）', en: '2 Rounds (R2 2× Pts)' } },
          { value: '1', label: { zh: '1 大轮（快速局）', en: '1 Round (Quick)' } },
        ],
      },
      {
        key: 'hintTimer',
        label: { zh: '提示阶段限时', en: 'Hint Timer' },
        type: 'select',
        default: '90',
        choices: [
          { value: '90', label: { zh: '90 秒', en: '90s' } },
          { value: '120', label: { zh: '120 秒', en: '120s' } },
          { value: '0', label: { zh: '不限时', en: 'Untimed' } },
        ],
      },
      {
        key: 'guessTimer',
        label: { zh: '猜词阶段限时', en: 'Guess Timer' },
        type: 'select',
        default: '60',
        choices: [
          { value: '60', label: { zh: '60 秒', en: '60s' } },
          { value: '90', label: { zh: '90 秒', en: '90s' } },
          { value: '0', label: { zh: '不限时', en: 'Untimed' } },
        ],
      },
    ],
    rulesSummary: RULES_SUMMARY,
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render: renderLab,
});
