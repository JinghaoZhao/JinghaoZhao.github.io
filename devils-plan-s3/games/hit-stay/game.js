/**
 * HIT, STAY (要牌或停牌 / 힛, 스테이) — High-Stakes Semifinal Casino UI
 * Day 6 Main Match (EP 12–13 Semifinal) · The Devil's Plan Season 3: Dead Again
 * Built natively with Motion.patchDOM, Motion.delegate, 3D flips, animateNumber & Dual-Theme.
 */

import { mountGame, SFX, I18n, UI, Motion, Theme } from '../../shared/sdk.js';
import { GameRules, DECK_COMPOSITION } from './rules.js';

const RULES_SUMMARY = {
  zh: `### 游戏目标
Day 6 半决赛巅峰对决！融合德州扑克心理加注与黑杰克点数博弈，筹码归零即淘汰，成为筹码第 1 名直通总决赛！

### 35 张专属加权牌库（每回合重洗）
- **\`7\`×1、\`6\`×2、\`5\`×3、\`4\`×4、\`3\`×5、\`2\`×6、\`1\`×7**
- **\`-1\`×7 张（冰蓝救命降点牌！）** — 合计精确 35 张！

### 每回合流程
1. **强制底注 & 掷 8 面黄铜上限骰**：全员投入底注（起始 1 筹码，**每 10 回合 +1**）；掷出 8 面骰（**\`5 ~ 12\`**）决定本回合**上限数 (Limit)**！
2. **暗发 3 牌 & 选亮 1 牌**：每人发 3 张暗牌，各自挑选 **1 张翻开公开**，其余 2 张作为秘密底牌。
3. **第一轮下注（Betting R1）**：可选跟注/过牌、加注或弃牌。**筹码封顶铁律**：单轮最高下注额不得超过未弃牌玩家中**筹码最少者**的筹码数！
4. **要牌或停牌（HIT / STAY）**：
   - **HIT**：从牌库顶抽 1 张**明牌**；
   - **STAY**：锁定手牌不再要牌。
   - **🔥 爆牌可诈唬！**：即使手牌总和已超过 Limit（爆牌），也**不会强制暴露出局**——你仍可选择 STAY 并假装握着 \`-1\` 暗牌，在第二轮疯狂加注逼退对手！
5. **第二轮下注（Betting R2）**：巅峰心理博弈，逼退对手或诱敌全押！
6. **摊牌决胜（Showdown）**：翻开所有暗牌，**未爆牌（总和 ≤ Limit）且最接近 Limit 者通吃底池**（平分余数归最靠近庄家者；若全员爆牌则平分返还）。`,
  en: `### Objective
Day 6 Semifinal clash! Blend poker betting psychology with Blackjack-style limit tension. Zero chips means elimination — finish #1 in chips to advance to the Grand Finale!

### Exact 35-Card Weighted Deck (Reshuffled Every Round)
- **\`7\`×1, \`6\`×2, \`5\`×3, \`4\`×4, \`3\`×5, \`2\`×6, \`1\`×7**
- **\`-1\`×7 (Electric-Blue Lifesaver Cards!)** — 35 cards total!

### Round Flow
1. **Ante & 8-Sided Brass Limit Die**: All alive players ante (**1 chip**, increasing **+1 every 10 rounds**). The 8-sided brass die rolls **\`5 – 12\`** to set the round's **Limit Number**!
2. **Deal 3 & Reveal 1**: Receive 3 hole cards and pick **1 card to flip face-up** for the table; 2 stay hidden.
3. **Betting Round 1**: Check/Call, Raise, or Fold. **Shortest-Stack Cap**: Street bets are capped by the shortest remaining stack among active contenders!
4. **HIT or STAY**:
   - **HIT**: Draw 1 **face-up** card from the deck;
   - **STAY**: Lock your hand.
   - **🔥 Busted Hands Can Bluff!**: Exceeding the Limit does **NOT** expose or eliminate you — you may still STAY and bluff with heavy raises in Betting Round 2!
5. **Betting Round 2**: Final high-stakes psychological betting street.
6. **Showdown**: Reveal all hole cards. Highest **non-busted sum (\`≤ Limit\`)** sweeps the pot (split on ties; all-bust splits pot back).`,
};

const uiState = {
  lastRoundSeen: 0,
  lastPhaseSeen: '',
  lastLogSeqSeen: 0,
  dieDeg: 0,
  prevPot: null,
  prevChips: {},
  lastContainer: null,
  lastCtx: null,
  delegatedRoot: null,
};

function renderDieSvg(limitNumber, isLight) {
  const stroke = isLight ? '#9a6e1f' : '#e5c47c';
  const fillTop = isLight ? '#faf4e3' : '#262015';
  const fillBot = isLight ? '#e8d7b0' : '#110e0a';
  const textFill = isLight ? '#b91c2c' : '#ff5868';
  return `
    <svg class="hs-die-svg" data-motion-key="hs-limit-die" viewBox="0 0 80 80" style="transform:rotate(${uiState.dieDeg}deg);" aria-hidden="true">
      <defs>
        <linearGradient id="hsDieGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${fillTop}" />
          <stop offset="100%" stop-color="${fillBot}" />
        </linearGradient>
      </defs>
      <polygon points="24,4 56,4 76,24 76,56 56,76 24,76 4,56 4,24" fill="url(#hsDieGrad)" stroke="${stroke}" stroke-width="2.6" />
      <polygon points="28,12 52,12 68,28 68,52 52,68 28,68 12,52 12,28" fill="none" stroke="${stroke}" stroke-opacity="0.45" stroke-width="1.2" />
      <line x1="24" y1="4" x2="28" y2="12" stroke="${stroke}" stroke-opacity="0.5" />
      <line x1="56" y1="4" x2="52" y2="12" stroke="${stroke}" stroke-opacity="0.5" />
      <line x1="76" y1="24" x2="68" y2="28" stroke="${stroke}" stroke-opacity="0.5" />
      <line x1="76" y1="56" x2="68" y2="52" stroke="${stroke}" stroke-opacity="0.5" />
      <line x1="4" y1="24" x2="12" y2="28" stroke="${stroke}" stroke-opacity="0.5" />
      <line x1="4" y1="56" x2="12" y2="52" stroke="${stroke}" stroke-opacity="0.5" />
      <text x="40" y="47" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="26" font-weight="800" fill="${textFill}">${limitNumber}</text>
    </svg>
  `;
}

function renderCardHtml(card, { seatId, idx, isMine, pickable, lang }) {
  const faceDown = Boolean(card.hidden);
  const isSave = !faceDown && card.value === -1;
  const isOwnHole = Boolean(isMine && !card.faceUp && !faceDown);
  const key = `card-${seatId}-${card.id}`;
  const valText = faceDown ? '?' : card.value > 0 ? `+${card.value}` : String(card.value);
  const tagText = faceDown
    ? ''
    : isSave
    ? lang === 'zh'
      ? '救命'
      : 'SAVE'
    : isOwnHole
    ? lang === 'zh'
      ? '🔒暗牌'
      : '🔒HOLE'
    : lang === 'zh'
    ? '明牌'
    : 'OPEN';

  // Always use <div> (never swap <button> <-> <div>) so Motion.patchDOM keeps .hs-card & .hs-card-inner connected!
  const pickAttr = pickable ? `role="button" tabindex="0" data-reveal-idx="${idx}"` : '';

  return `
    <div class="hs-card ${faceDown ? 'is-face-down' : ''} ${pickable ? 'is-pickable' : ''}" data-motion-key="${UI.escapeHtml(key)}" ${pickAttr}>
      <div class="hs-card-inner" data-motion-key="inner-${UI.escapeHtml(key)}">
        <div class="hs-card-face hs-card-front ${isSave ? 'is-save' : ''} ${isOwnHole ? 'is-hole-own' : ''}">
          <span class="hs-card-corner">${valText}</span>
          <span class="hs-card-num">${valText}</span>
          <span class="hs-card-tag">${UI.escapeHtml(tagText)}</span>
        </div>
        <div class="hs-card-face hs-card-back">◆</div>
      </div>
    </div>
  `;
}

function bindDelegatedEvents(container) {
  if (uiState.delegatedRoot === container) return;
  uiState.delegatedRoot = container;

  const getCtx = () => uiState.lastCtx;

  // Choose 1 of 3 initial cards to reveal (click + keyboard Enter/Space on persistent <div>)
  const triggerReveal = async (btn) => {
    const ctx = getCtx();
    if (!ctx) return;
    ctx.sfx.play('cardFlip');
    const res = await ctx.dispatch({
      type: 'REVEAL_CARD',
      payload: { cardIndex: Number(btn.dataset.revealIdx) },
    });
    if (!res.ok) {
      Motion.shake(btn);
      ctx.ui.toast(res.reason, 'error');
    }
  };

  Motion.delegate(
    container,
    'click',
    '[data-reveal-idx]',
    (_e, btn) => {
      triggerReveal(btn);
    },
    'hs-reveal-card'
  );

  Motion.delegate(
    container,
    'keydown',
    '[data-reveal-idx]',
    (e, btn) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerReveal(btn);
      }
    },
    'hs-reveal-card-key'
  );

  // Check / Call
  Motion.delegate(
    container,
    'click',
    '#hs-btn-call',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('bid');
      const res = await ctx.dispatch({ type: 'CALL', payload: {} });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hs-call'
  );

  // Raise by quick chip amount
  Motion.delegate(
    container,
    'click',
    '[data-raise-by]',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      const raiseBy = Number(btn.dataset.raiseBy);
      const res = await ctx.dispatch({ type: 'RAISE', payload: { raiseBy } });
      if (res.ok) {
        ctx.sfx.play('pieceGain');
      } else {
        ctx.sfx.play('error');
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hs-raise'
  );

  // Fold
  Motion.delegate(
    container,
    'click',
    '#hs-btn-fold',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('click');
      const res = await ctx.dispatch({ type: 'FOLD', payload: {} });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hs-fold'
  );

  // HIT
  Motion.delegate(
    container,
    'click',
    '#hs-btn-hit',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('cardFlip');
      const res = await ctx.dispatch({ type: 'HIT', payload: {} });
      if (!res.ok) {
        ctx.sfx.play('error');
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hs-hit'
  );

  // STAY
  Motion.delegate(
    container,
    'click',
    '#hs-btn-stay',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('tilePlace');
      const res = await ctx.dispatch({ type: 'STAY', payload: {} });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hs-stay'
  );

  // Next Round / Conclude after Showdown
  Motion.delegate(
    container,
    'click',
    '#hs-btn-next',
    async (_e, btn) => {
      const ctx = getCtx();
      if (!ctx) return;
      ctx.sfx.play('bid');
      const res = await ctx.dispatch({ type: 'NEXT_ROUND', payload: {} });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'hs-next'
  );
}

function renderCasino(container, ctx) {
  const { state, mySeatId, lang, sfx, log } = ctx;
  uiState.lastContainer = container;
  uiState.lastCtx = ctx;
  bindDelegatedEvents(container);

  // Fresh rematch reset
  if (state.round === 1 && state.phase === 'choose_reveal' && uiState.lastRoundSeen > 1) {
    uiState.lastRoundSeen = 0;
    uiState.lastPhaseSeen = '';
    uiState.lastLogSeqSeen = 0;
    uiState.prevPot = null;
    uiState.prevChips = {};
  }

  // Trigger brass die spin on every new round
  if (state.round !== uiState.lastRoundSeen) {
    if (uiState.lastRoundSeen > 0) {
      uiState.dieDeg += 360;
      sfx.play('reveal');
    }
    uiState.lastRoundSeen = state.round;
    log(
      lang === 'zh'
        ? `🎲 第 ${state.round} 回合开局！8面骰掷出上限 LIMIT = ${state.limitNumber}（底注 ${state.ante} 筹码）`
        : `🎲 Round ${state.round}! 8-sided brass die sets LIMIT = ${state.limitNumber} (Ante ${state.ante})`,
      'system'
    );
  }

  // Action log SFX
  const latestLog = state.actionLog[state.actionLog.length - 1];
  if (latestLog && latestLog.seq > uiState.lastLogSeqSeen) {
    uiState.lastLogSeqSeen = latestLog.seq;
    if (latestLog.type === 'HIT') sfx.play('cardFlip');
    else if (latestLog.type === 'RAISE') sfx.play('pieceGain');
    else if (latestLog.type === 'CALL' || latestLog.type === 'CHECK') sfx.play('bid');
  }

  // Showdown SFX & feed
  const phaseSig = `${state.round}:${state.phase}`;
  if (phaseSig !== uiState.lastPhaseSeen) {
    uiState.lastPhaseSeen = phaseSig;
    if (state.phase === 'showdown' && state.roundResult) {
      const rr = state.roundResult;
      sfx.play(rr.newlyEliminated.length > 0 ? 'eliminate' : 'victory');
      const winNames = rr.winnerSeatIds
        .map((id) => state.players.find((p) => p.seatId === id)?.name || id)
        .join(', ');
      log(
        lang === 'zh'
          ? `🏆 第 ${rr.round} 回合结算：${winNames} 赢得 ${rr.potAwarded} 筹码底池！`
          : `🏆 Round ${rr.round} settled: ${winNames} claim the ${rr.potAwarded}-chip pot!`,
        'alert'
      );
    }
  }

  const isLight = Theme.get() === 'light';
  const me = state.players.find((p) => p.seatId === mySeatId) || null;
  const nameOf = (sid) => state.players.find((p) => p.seatId === sid)?.name || sid;
  const isBetting = state.phase === 'bet_1' || state.phase === 'bet_2';
  const isMyTurn = Boolean(mySeatId && state.currentTurnSeatId === mySeatId);
  const canPickReveal = Boolean(
    me && !me.eliminated && state.phase === 'choose_reveal' && state.pendingSeatIds.includes(mySeatId)
  );

  // Phase copy
  let phaseTitle = '';
  let phaseSub = '';
  if (state.phase === 'choose_reveal') {
    phaseTitle = lang === 'zh' ? '阶段 1 · 选择亮出 1 张明牌' : 'STEP 1 · REVEAL 1 OF 3 CARDS';
    phaseSub = canPickReveal
      ? lang === 'zh'
        ? '点击你手牌中的任意 1 张牌将其翻开公开，其余 2 张作为秘密暗牌！'
        : 'Click any 1 of your 3 cards to reveal publicly — 2 stay secret hole cards!'
      : lang === 'zh'
      ? '等待其余存活玩家选择要公开的明牌...'
      : 'Waiting for remaining players to choose their revealed card...';
  } else if (isBetting) {
    const streetNo = state.phase === 'bet_1' ? 1 : 2;
    phaseTitle =
      lang === 'zh'
        ? `阶段 ${streetNo === 1 ? '2' : '4'} · 第 ${streetNo} 轮筹码下注`
        : `STEP ${streetNo === 1 ? '2' : '4'} · BETTING ROUND ${streetNo}`;
    phaseSub = isMyTurn
      ? lang === 'zh'
        ? `轮到你下注！跟注需 ${state.myToCall} 筹码（本轮封顶上限：${state.streetCap} 筹码）。`
        : `YOUR TURN! ${state.myToCall} chips to call (shortest-stack street cap: ${state.streetCap}).`
      : lang === 'zh'
      ? `等待【${nameOf(state.currentTurnSeatId)}】下注决策...`
      : `Waiting for ${nameOf(state.currentTurnSeatId)} to act...`;
  } else if (state.phase === 'hit_stay') {
    phaseTitle = lang === 'zh' ? '阶段 3 · 要牌 (HIT) 或 停牌 (STAY)' : 'STEP 3 · HIT OR STAY';
    phaseSub = isMyTurn
      ? lang === 'zh'
        ? `轮到你抉择！当前总和 ${me?.exactSum ?? '?'} / 上限 ${state.limitNumber}（爆牌仍可 STAY 诈唬！）。`
        : `YOUR TURN! Hand sum ${me?.exactSum ?? '?'} / Limit ${state.limitNumber} (busted hands may STAY & bluff!).`
      : lang === 'zh'
      ? `等待【${nameOf(state.currentTurnSeatId)}】决定要牌或停牌...`
      : `Waiting for ${nameOf(state.currentTurnSeatId)} to HIT or STAY...`;
  } else {
    phaseTitle = lang === 'zh' ? '摊牌决胜 · SHOWDOWN' : 'SHOWDOWN · POT SETTLEMENT';
    phaseSub = lang === 'zh'
      ? '全部未弃牌暗牌已翻开，筹码归零者立即淘汰！'
      : 'All active hole cards revealed — zero chips means immediate elimination!';
  }

  // Format action label
  const fmtActionBadge = (act) => {
    if (!act) return '';
    if (act.type === 'FOLD') return `<span class="dp-badge dp-badge-crimson">FOLD</span>`;
    if (act.type === 'STAY') return `<span class="dp-badge dp-badge-cyan">STAY</span>`;
    if (act.type === 'HIT') return `<span class="dp-badge">HIT ${act.cardValue > 0 ? `+${act.cardValue}` : act.cardValue}</span>`;
    if (act.type === 'RAISE') return `<span class="dp-badge">RAISE → ${act.amount}</span>`;
    if (act.type === 'CHECK') return `<span class="dp-badge dp-badge-emerald">CHECK</span>`;
    if (act.type === 'CALL') return `<span class="dp-badge dp-badge-emerald">CALL ${act.amount}</span>`;
    return '';
  };

  // Build Seat Cards
  const winnersSet = new Set(state.roundResult?.winnerSeatIds || []);
  const seatsHtml = state.players
    .map((p) => {
      const isMe = p.seatId === mySeatId;
      const isWin = state.phase === 'showdown' && winnersSet.has(p.seatId);
      const cls = [
        'hs-seat-card',
        isMe ? 'is-me' : '',
        p.isCurrentTurn ? 'is-turn' : '',
        isWin ? 'is-winner' : '',
        p.folded ? 'is-folded' : '',
        p.eliminated ? 'is-eliminated' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const sumDisplay =
        p.exactSum !== null
          ? `<span style="color:${p.isBustedVisible ? 'var(--hs-bust)' : 'var(--hs-win)'};font-weight:800;">
              ${lang === 'zh' ? '总和' : 'SUM'} ${p.exactSum}${p.isBustedVisible ? ' (BUST!)' : ''}
            </span>`
          : `<span>${lang === 'zh' ? '明牌和' : 'OPEN'} ${p.publicSum} + ??</span>`;

      return `
        <div class="${cls}" data-motion-key="seat-${UI.escapeHtml(p.seatId)}">
          <div class="hs-seat-head">
            <span class="hs-seat-name">
              <span style="color:var(--dp-brass);">${UI.escapeHtml(p.avatar)}</span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${UI.escapeHtml(p.name)}</span>
              ${p.isDealer ? `<span class="dp-badge" style="padding:1px 6px;font-size:9.5px;">D</span>` : ''}
            </span>
            <span class="hs-chip-badge" id="hs-chips-${UI.escapeHtml(p.seatId)}">● ${p.chips}</span>
          </div>

          <div class="hs-hand-row">
            ${
              p.hand.length
                ? p.hand
                    .map((c, idx) =>
                      renderCardHtml(c, {
                        seatId: p.seatId,
                        idx,
                        isMine: isMe,
                        pickable: Boolean(isMe && canPickReveal && !c.faceUp),
                        lang,
                      })
                    )
                    .join('')
                : `<span style="font-size:12px;color:var(--dp-ink-faint);">${
                    p.eliminated ? (lang === 'zh' ? '✕ 已淘汰' : '✕ ELIMINATED') : '—'
                  }</span>`
            }
          </div>

          <div class="hs-seat-meta">
            <span>${p.eliminated ? (lang === 'zh' ? '筹码归零' : 'OUT') : sumDisplay}</span>
            <span style="display:flex;align-items:center;gap:6px;">
              ${p.roundBet > 0 ? `<span>${lang === 'zh' ? '已投入' : 'IN'} ${p.roundBet}</span>` : ''}
              ${fmtActionBadge(p.lastAction)}
            </span>
          </div>
        </div>
      `;
    })
    .join('');

  // Showdown Result Banner
  let showdownBannerHtml = '';
  if (state.phase === 'showdown' && state.roundResult) {
    const rr = state.roundResult;
    const winNames = rr.winnerSeatIds.map(nameOf).join(' & ');
    const myPendingNext = Boolean(mySeatId && state.pendingSeatIds.includes(mySeatId));
    const reasonLabel =
      rr.reason === 'uncontested'
        ? lang === 'zh'
          ? '全场弃牌 · 不战而胜！'
          : 'All rivals folded — uncontested sweep!'
        : rr.reason === 'all_bust_split'
        ? lang === 'zh'
          ? '全员爆牌 · 底池平分返还！'
          : 'ALL BUST — Pot split back evenly!'
        : lang === 'zh'
        ? `最接近上限 ${rr.limitNumber} · 赢取 ${rr.potAwarded} 筹码底池！`
        : `Closest to Limit ${rr.limitNumber} — wins ${rr.potAwarded}-chip pot!`;

    showdownBannerHtml = `
      <div class="hs-showdown-banner" data-motion-key="hs-sd-r${rr.round}">
        <div>
          <span class="dp-badge dp-badge-emerald">${lang === 'zh' ? `第 ${rr.round} 回合底池结算` : `ROUND ${rr.round} PAYOUT`}</span>
          <div style="font-size:18px;font-weight:800;color:var(--dp-brass-bright);margin-top:4px;">
            ♛ ${UI.escapeHtml(winNames)} — +${rr.potAwarded} ${lang === 'zh' ? '筹码' : 'Chips'}
          </div>
          <div style="font-size:12.5px;color:var(--dp-ink-muted);">${UI.escapeHtml(reasonLabel)}</div>
        </div>
        ${
          myPendingNext
            ? `<button type="button" class="dp-btn dp-btn-primary" id="hs-btn-next" style="min-height:44px;padding:0 22px;">
                ${
                  rr.matchWillEnd
                    ? lang === 'zh'
                      ? '公布半决赛最终裁决 →'
                      : 'Final Semifinal Verdict →'
                    : lang === 'zh'
                    ? `下一回合 (R${state.round + 1}) →`
                    : `Next Round (R${state.round + 1}) →`
                }
              </button>`
            : `<span class="dp-badge">${lang === 'zh' ? '等待其余玩家确认...' : 'Waiting for others...'}</span>`
        }
      </div>
    `;
  }

  // Interactive Action Dock
  let dockInnerHtml = '';
  if (canPickReveal) {
    dockInnerHtml = `
      <div style="font-size:13.5px;font-weight:600;color:var(--dp-brass-bright);">
        👆 ${lang === 'zh' ? '点击上方你手牌中的 1 张牌将其翻开公开！（建议隐藏 -1 救命牌制造信息差）' : 'Click 1 of your 3 cards above to flip face-up! (Tip: hide -1 cards to disguise your sum!)'}
      </div>
    `;
  } else if (isBetting && isMyTurn) {
    const toCall = state.myToCall;
    const maxR = state.myMaxRaiseBy;
    const raiseSteps = [1, 2, 5].filter((v) => v <= maxR);
    if (maxR > 0 && !raiseSteps.includes(maxR)) raiseSteps.push(maxR);

    dockInnerHtml = `
      ${
        me?.isBustedVisible
          ? `<div class="hs-bluff-callout">🔥 ${
              lang === 'zh'
                ? `你的当前总和 (${me.exactSum}) 已超过上限 ${state.limitNumber}！但对手看不到你的暗牌——你仍可大胆加注诈唬，或果断弃牌止损！`
                : `Your sum (${me.exactSum}) is OVER Limit ${state.limitNumber}! Rivals can't see your hole cards — bluff big or fold cleanly!`
            }</div>`
          : ''
      }
      <div class="hs-controls-row">
        <button type="button" class="dp-btn dp-btn-primary" id="hs-btn-call" style="min-width:140px;min-height:42px;">
          ${
            toCall === 0
              ? lang === 'zh'
                ? '过牌 (CHECK)'
                : 'CHECK'
              : lang === 'zh'
              ? `跟注 CALL (${toCall})`
              : `CALL (${toCall})`
          }
        </button>

        ${
          maxR >= 1
            ? `<div class="hs-raise-group">
                <span style="font-size:11px;font-family:var(--dp-font-mono);color:var(--dp-brass);padding:0 4px;">${lang === 'zh' ? '加注' : 'RAISE'}</span>
                ${raiseSteps
                  .map(
                    (amt) => `
                    <button type="button" class="hs-chip-btn" data-raise-by="${amt}">
                      ${amt === maxR && maxR > 5 ? `MAX +${amt}` : `+${amt}`}
                    </button>
                  `
                  )
                  .join('')}
              </div>`
            : `<span class="dp-badge">${lang === 'zh' ? '已达最短筹码封顶上限' : 'AT SHORTEST-STACK CAP'}</span>`
        }

        <button type="button" class="dp-btn dp-btn-crimson" id="hs-btn-fold" style="margin-left:auto;">
          ${lang === 'zh' ? '弃牌 (FOLD)' : 'FOLD'}
        </button>
      </div>
    `;
  } else if (state.phase === 'hit_stay' && isMyTurn) {
    dockInnerHtml = `
      ${
        me?.isBustedVisible
          ? `<div class="hs-bluff-callout">🔥 ${
              lang === 'zh'
                ? `当前已爆牌 (${me.exactSum} > ${state.limitNumber})！你可以点击 STAY 假装完美点数诈唬，或点击 HIT 赌抽中 7 张「-1」救命牌之一！`
                : `Currently BUSTED (${me.exactSum} > ${state.limitNumber})! STAY to set up a Round 2 bluff, or HIT hoping to draw one of the seven -1 lifesavers!`
            }</div>`
          : ''
      }
      <div class="hs-controls-row">
        <button type="button" class="dp-btn dp-btn-primary" id="hs-btn-hit" style="min-width:170px;min-height:44px;" ${
          state.deckRemaining > 0 ? '' : 'disabled'
        }>
          🃏 ${lang === 'zh' ? '要牌 · HIT（抽 1 明牌）' : 'HIT (Draw Face-Up)'}
        </button>
        <button type="button" class="dp-btn" id="hs-btn-stay" style="min-width:170px;min-height:44px;">
          ✋ ${lang === 'zh' ? '停牌 · STAY（锁定手牌）' : 'STAY (Lock Hand)'}
        </button>
      </div>
    `;
  } else if (state.phase !== 'showdown') {
    dockInnerHtml = `
      <div style="font-size:13px;color:var(--dp-ink-muted);">
        ${
          me?.eliminated
            ? lang === 'zh'
              ? '你已筹码归零淘汰，正在观战剩余半决赛选手。'
              : 'You are eliminated — watching remaining semifinalists.'
            : me?.folded
            ? lang === 'zh'
              ? '本回合已弃牌，等待摊牌结算...'
              : 'Folded this round — awaiting showdown...'
            : lang === 'zh'
            ? '等待其他玩家完成操作...'
            : 'Waiting for other players to act...'
        }
      </div>
    `;
  }

  // Recent action pills
  const logHtml = state.actionLog.length
    ? state.actionLog
        .map((a) => {
          const nm = nameOf(a.seatId);
          const desc =
            a.type === 'HIT'
              ? `HIT (${a.cardValue > 0 ? `+${a.cardValue}` : a.cardValue})`
              : a.type === 'RAISE'
              ? `RAISE → ${a.amount}`
              : a.type === 'CALL'
              ? `CALL ${a.amount}`
              : a.type;
          return `<span class="hs-log-pill" data-motion-key="act-${a.seq}">${UI.escapeHtml(nm)}: ${UI.escapeHtml(desc)}</span>`;
        })
        .join('')
    : `<span style="font-size:11.5px;color:var(--dp-ink-faint);">${
        lang === 'zh' ? '等待本轮首个下注/要牌动作...' : 'Awaiting first action this round...'
      }</span>`;

  const html = `
    <div class="hs-arena" data-motion-key="hs-root">
      <div class="hs-header-strip" data-motion-key="hs-header">
        <div class="hs-card-box" data-motion-key="hs-phase-box">
          <div class="hs-kicker">
            <span class="dp-tabular">${
              state.maxRounds
                ? lang === 'zh'
                  ? `第 ${state.round} / ${state.maxRounds} 回合`
                  : `ROUND ${state.round} / ${state.maxRounds}`
                : lang === 'zh'
                ? `生存战 · 第 ${state.round} 回合`
                : `SURVIVAL · ROUND ${state.round}`
            }</span>
            <span class="dp-badge dp-tabular">${lang === 'zh' ? `底注 ${state.ante}` : `ANTE ${state.ante}`}</span>
          </div>
          <div class="hs-phase-title">${UI.escapeHtml(phaseTitle)}</div>
          <div class="hs-phase-sub">${UI.escapeHtml(phaseSub)}</div>
        </div>

        <div class="hs-card-box" data-motion-key="hs-deck-box">
          <div class="hs-kicker">
            <span>${lang === 'zh' ? '35 张加权牌库余量' : '35-CARD WEIGHTED DECK'}</span>
            <span class="dp-tabular" style="color:var(--dp-brass-bright);">${state.deckRemaining} / 35</span>
          </div>
          <div class="hs-deck-bar"><div class="hs-deck-fill" id="hs-deck-fill" data-motion-key="hs-deck-fill"></div></div>
          <div class="hs-phase-sub" style="font-size:11.5px;margin-top:4px;">
            ${lang === 'zh' ? '每回合全牌库重洗 · 含 7 张「-1」救命牌' : 'Reshuffled every round · includes seven -1 cards'}
          </div>
        </div>

        <div class="hs-card-box" data-motion-key="hs-me-box">
          <div class="hs-kicker">
            <span>${lang === 'zh' ? '我的筹码与手牌' : 'MY STACK & HAND'}</span>
            <span class="dp-tabular" style="color:var(--dp-brass-bright);">${me ? `● ${me.chips}` : 'SPEC'}</span>
          </div>
          <div class="dp-tabular" style="font-family:var(--dp-font-mono);font-size:20px;font-weight:800;color:${
            me?.isBustedVisible ? 'var(--hs-bust)' : 'var(--hs-win)'
          };">
            ${
              me && me.exactSum !== null
                ? `${lang === 'zh' ? '总和' : 'SUM'} ${me.exactSum} / ${state.limitNumber}${me.isBustedVisible ? ' (BUST)' : ''}`
                : '—'
            }
          </div>
          <div class="hs-phase-sub" style="font-size:11.5px;">
            ${
              state.streetCap > 0 && isBetting
                ? lang === 'zh'
                  ? `本轮最短筹码封顶上限：${state.streetCap} 筹码`
                  : `Shortest-stack street cap: ${state.streetCap} chips`
                : lang === 'zh'
                ? '总和 ≤ 上限且最接近上限者通吃底池'
                : 'Highest sum ≤ Limit sweeps the pot'
            }
          </div>
        </div>
      </div>

      <div class="hs-table-felt" data-motion-key="hs-felt">
        <div class="hs-center-stage" data-motion-key="hs-center">
          <div class="hs-die-wrap">
            ${renderDieSvg(state.limitNumber, isLight)}
            <div>
              <div style="font-size:10.5px;font-family:var(--dp-font-mono);letter-spacing:0.12em;color:var(--dp-brass);">
                ${lang === 'zh' ? '8面骰上限数' : '8-SIDED LIMIT DIE'}
              </div>
              <div class="hs-limit-num">LIMIT ${state.limitNumber}</div>
              <div style="font-size:11px;color:var(--dp-ink-muted);">
                ${lang === 'zh' ? '范围 5–12 · 超过即爆牌' : 'Range 5–12 · Over = Bust'}
              </div>
            </div>
          </div>

          <div class="hs-pot-center">
            <div style="font-size:10.5px;font-family:var(--dp-font-mono);letter-spacing:0.14em;color:var(--dp-brass);">
              ${lang === 'zh' ? '当前中央底池 (TOTAL POT)' : 'CENTER POT'}
            </div>
            <div class="hs-pot-val" id="hs-pot-val">● ${state.pot}</div>
            <div class="hs-pot-meta">
              <span>${lang === 'zh' ? `底注 ${state.ante}` : `Ante ${state.ante}`}</span>
              ${
                isBetting
                  ? `<span>·</span><span>${lang === 'zh' ? `当前注额 ${state.currentStreetBet}` : `Street Bet ${state.currentStreetBet}`}</span>
                     <span>·</span><span>${lang === 'zh' ? `封顶 ${state.streetCap}` : `Cap ${state.streetCap}`}</span>`
                  : ''
              }
            </div>
          </div>

          <div class="hs-deck-weights">
            <span>${lang === 'zh' ? '35张牌库权重分布' : '35-CARD WEIGHTS'}</span>
            <div class="hs-weight-pills">
              ${DECK_COMPOSITION.map(
                (d) =>
                  `<span class="hs-weight-pill ${d.value === -1 ? 'is-save' : ''}">${
                    d.value > 0 ? `+${d.value}` : d.value
                  }×${d.count}</span>`
              ).join('')}
            </div>
          </div>
        </div>

        <div class="hs-seats-grid" data-motion-key="hs-seats">${seatsHtml}</div>
      </div>

      <section class="hs-action-dock" data-motion-key="hs-dock">
        <div data-motion-key="hs-dock-main">${showdownBannerHtml || dockInnerHtml}</div>
        <div class="hs-log-strip" data-motion-key="hs-log-strip">${logHtml}</div>
      </section>
    </div>
  `;

  Motion.patchDOM(container, html);

  // GPU scaleX deck progress bar
  const deckFill = container.querySelector('#hs-deck-fill');
  if (deckFill) Motion.setProgress(deckFill, state.deckRemaining / 35);

  // Animate pot & player chips with directional tint
  if (uiState.prevPot !== null && uiState.prevPot !== state.pot) {
    Motion.animateNumber(container.querySelector('#hs-pot-val'), uiState.prevPot, state.pot, {
      duration: 260,
      format: (v) => `● ${Math.round(v)}`,
      flash: true,
    });
  }
  uiState.prevPot = state.pot;

  for (const p of state.players) {
    const prevC = uiState.prevChips[p.seatId];
    if (prevC !== undefined && prevC !== p.chips) {
      Motion.animateNumber(container.querySelector(`#hs-chips-${CSS.escape(p.seatId)}`), prevC, p.chips, {
        duration: 280,
        format: (v) => `● ${Math.round(v)}`,
        flash: true,
      });
    }
    uiState.prevChips[p.seatId] = p.chips;
  }
}

Theme.onChange(() => {
  if (uiState.lastContainer && uiState.lastCtx) {
    renderCasino(uiState.lastContainer, uiState.lastCtx);
  }
});

mountGame({
  config: {
    id: 'hit-stay',
    title: { zh: '要牌或停牌', en: 'HIT, STAY', ko: '힛, 스테이' },
    category: 'MAIN MATCH',
    episode: 'EP 12–13',
    minPlayers: 2,
    maxPlayers: 6,
    defaultPlayers: 5,
    hasHiddenInfo: true,
    optionsSchema: [
      {
        key: 'matchFormat',
        label: { zh: '赛制模式', en: 'Match Format' },
        type: 'select',
        default: 'quick15',
        choices: [
          { value: 'quick15', label: { zh: '15 回合筹码王（标准快节奏）', en: '15-Round Chip King' } },
          { value: 'survival', label: { zh: '极限生存战（淘汰至最后 1 人）', en: 'Last Survivor' } },
        ],
      },
      {
        key: 'startingChips',
        label: { zh: '初始筹码 (30基础+碎片)', en: 'Starting Chips (30 + Pieces)' },
        type: 'select',
        default: '35',
        choices: [
          { value: '30', label: { zh: '30 筹码（纯基础）', en: '30 Chips (Base)' } },
          { value: '35', label: { zh: '35 筹码（30 + 5碎片）', en: '35 Chips (30 + 5 Pieces)' } },
          { value: '40', label: { zh: '40 筹码（30 + 10碎片）', en: '40 Chips (30 + 10 Pieces)' } },
        ],
      },
      {
        key: 'turnTimer',
        label: { zh: '决策限时', en: 'Turn Timer' },
        type: 'select',
        default: '45',
        choices: [
          { value: '45', label: { zh: '45 秒', en: '45s' } },
          { value: '30', label: { zh: '30 秒（快节奏）', en: '30s (Fast)' } },
          { value: '0', label: { zh: '不限时', en: 'Untimed' } },
        ],
      },
    ],
    rulesSummary: RULES_SUMMARY,
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render: renderCasino,
});
