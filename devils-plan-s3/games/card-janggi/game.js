/**
 * The Devil's Plan Season 3: Dead Again — Ep 14 Grand Finale Match 1
 * 卡牌将棋 (Card Janggi / 카드 장기) — Grand Finale Arena Renderer
 * Built natively with Motion.patchDOM, Motion.delegate, GPU translate3d piece glides, 3D card flips & Dual-Theme
 */

import { mountGame, SFX, I18n, UI, Motion } from '../../shared/sdk.js';
import {
  GameRules,
  COLS,
  ROWS,
  COL_LETTERS,
  ANIMAL_CARDS,
  PALACE,
  coordName,
  getLegalMovesForPiece,
} from './rules.js';

const ANIMAL_META = {
  mouse: {
    icon: '🐭',
    zh: '老鼠',
    en: 'Mouse',
    ko: '쥐',
    descZh: '上下左右正交 1 格',
    descEn: '1 step orthogonal',
    cells: [[-1, 0], [1, 0], [0, -1], [0, 1]],
    leaps: false,
  },
  horse: {
    icon: '🐴',
    zh: '马',
    en: 'Horse',
    ko: '말',
    descZh: 'L 形日字跃子',
    descEn: 'Knight L-jump (leaps)',
    cells: [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]],
    leaps: true,
  },
  baboon: {
    icon: '🐒',
    zh: '狒狒',
    en: 'Baboon',
    ko: '개코원숭이',
    descZh: '周围 8 方向任走 1 格',
    descEn: '1 step any 8 directions',
    cells: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
    leaps: false,
  },
  elephant: {
    icon: '🐘',
    zh: '大象',
    en: 'Elephant',
    ko: '코끼리',
    descZh: '斜向 1–2 格（不可越子）',
    descEn: '1–2 diagonal (blocked)',
    cells: [[-1, -1], [-1, 1], [1, -1], [1, 1], [-2, -2], [-2, 2], [2, -2], [2, 2]],
    leaps: false,
    slideDiag: true,
  },
  giraffe: {
    icon: '🦒',
    zh: '长颈鹿',
    en: 'Giraffe',
    ko: '기린',
    descZh: '正交恰好 2 格（可越子）',
    descEn: 'Exact 2 orthogonal (leaps)',
    cells: [[-2, 0], [2, 0], [0, -2], [0, 2]],
    leaps: true,
  },
};

/**
 * Render an embedded 5×5 vector movement diagram right on each Animal Card.
 */
function renderAnimalVectorSvg(cardKey) {
  const meta = ANIMAL_META[cardKey];
  if (!meta) return '';
  const hitSet = new Set(meta.cells.map(([dr, dc]) => `${2 + dr},${2 + dc}`));
  const rects = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const x = 4 + c * 12;
      const y = 4 + r * 12;
      const isCenter = r === 2 && c === 2;
      const isHit = hitSet.has(`${r},${c}`);
      const fill = isCenter
        ? 'var(--dp-brass-bright)'
        : isHit
        ? meta.leaps
          ? 'var(--dp-cyan)'
          : 'var(--dp-emerald)'
        : 'var(--dp-surface-row)';
      rects.push(
        `<rect x="${x}" y="${y}" width="10" height="10" rx="2" fill="${fill}" opacity="${isCenter || isHit ? '0.95' : '0.45'}" />`
      );
    }
  }
  const leapArcs = meta.leaps
    ? `<circle cx="33" cy="33" r="19" fill="none" stroke="var(--dp-cyan)" stroke-width="1" stroke-dasharray="2.5 2.5" opacity="0.55" />`
    : meta.slideDiag
    ? `<line x1="9" y1="9" x2="57" y2="57" stroke="var(--dp-emerald)" stroke-width="1.2" opacity="0.45" /><line x1="57" y1="9" x2="9" y2="57" stroke="var(--dp-emerald)" stroke-width="1.2" opacity="0.45" />`
    : '';
  return `<svg class="cj-vec-svg" viewBox="0 0 66 66" aria-hidden="true">${rects.join('')}${leapArcs}</svg>`;
}

const uiDraft = {
  key: '',
  draftQueue: [],
  selectedPieceId: null,
  lastEventSig: '',
  prevTurn: null,
  prevQueueCounts: new Map(),
  latestCtx: null,
  latestContainer: null,
};

function syncDraftKey(state, mySeatId) {
  const k = `${state.gameNumber}-${state.turn}-${state.phase}-${mySeatId || 'spec'}`;
  if (uiDraft.key !== k) {
    uiDraft.key = k;
    uiDraft.draftQueue = [];
    uiDraft.selectedPieceId = null;
  }
}

function handleEventFeedback(lastEvent, sfx, log, lang) {
  if (!lastEvent) return;
  const sig = `${lastEvent.type}-${lastEvent.turn || ''}-${lastEvent.seatId || ''}-${lastEvent.pieceId || ''}-${lastEvent.ts || ''}`;
  if (sig === uiDraft.lastEventSig) return;
  uiDraft.lastEventSig = sig;

  if (lastEvent.type === 'CARDS_FLIPPED') {
    sfx.play('cardFlip');
    log(
      lang === 'zh'
        ? `第 ${lastEvent.turn} 回合：双方同步翻开动物行棋卡！`
        : `Turn ${lastEvent.turn}: Both Animal Action Cards flipped!`,
      'system'
    );
  } else if (lastEvent.type === 'PIECE_MOVED') {
    sfx.play(lastEvent.capturedKind ? 'bid' : 'tilePlace');
    const cMeta = ANIMAL_META[lastEvent.card];
    const cname = lang === 'zh' ? cMeta?.zh : cMeta?.en;
    log(
      lang === 'zh'
        ? `${lastEvent.seatName} 使用【${cname}】将${lastEvent.pieceKind === 'king' ? '大王' : '小棋'}移至 ${coordName(lastEvent.toR, lastEvent.toC)}${lastEvent.capturedKind ? '（吃子！）' : ''}`
        : `${lastEvent.seatName} played ${cname}: ${lastEvent.pieceKind === 'king' ? 'King' : 'Piece'} → ${coordName(lastEvent.toR, lastEvent.toC)}${lastEvent.capturedKind ? ' (CAPTURE!)' : ''}`,
      lastEvent.capturedKind ? 'alert' : 'system'
    );
  } else if (lastEvent.type === 'REFILL_PROGRAM') {
    sfx.play('reveal');
  } else if (lastEvent.type === 'MATCH_WON' || lastEvent.type === 'GAME_ROUND_WON') {
    sfx.play('victory');
  }
}

function bindDelegatedEvents(container) {
  // Programming: Pick Animal Card into secret queue
  Motion.delegate(
    container,
    'click',
    '[data-cj-add-card]',
    (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx || btn.disabled) return;
      const me = ctx.state.players[ctx.mySeatId];
      if (!me) return;
      const card = btn.dataset.cjAddCard;
      const reqLen = me.requiredQueueLen || 5;

      const idx = uiDraft.draftQueue.indexOf(card);
      if (idx >= 0) {
        ctx.sfx.play('click');
        uiDraft.draftQueue.splice(idx, 1);
      } else if (uiDraft.draftQueue.length < reqLen) {
        ctx.sfx.play('cardFlip');
        uiDraft.draftQueue.push(card);
      } else {
        ctx.sfx.play('error');
        Motion.shake(btn);
        return;
      }
      renderCardJanggi(uiDraft.latestContainer, ctx);
    },
    'cj-add-card'
  );

  // Programming: Click a filled slot to remove it
  Motion.delegate(
    container,
    'click',
    '[data-cj-rm-slot]',
    (e, slotEl) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      const idx = Number(slotEl.dataset.cjRmSlot);
      if (idx >= 0 && idx < uiDraft.draftQueue.length) {
        ctx.sfx.play('click');
        uiDraft.draftQueue.splice(idx, 1);
        renderCardJanggi(uiDraft.latestContainer, ctx);
      }
    },
    'cj-rm-slot'
  );

  // Programming: Quick Shuffle Fill
  Motion.delegate(
    container,
    'click',
    '#cj-btn-shuffle',
    () => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      const me = ctx.state.players[ctx.mySeatId];
      if (!me) return;
      const pool = [...ANIMAL_CARDS];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      uiDraft.draftQueue = pool.slice(0, me.requiredQueueLen || 5);
      ctx.sfx.play('cardFlip');
      renderCardJanggi(uiDraft.latestContainer, ctx);
    },
    'cj-shuffle'
  );

  // Programming: Clear Queue
  Motion.delegate(
    container,
    'click',
    '#cj-btn-clear-q',
    () => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      ctx.sfx.play('click');
      uiDraft.draftQueue = [];
      renderCardJanggi(uiDraft.latestContainer, ctx);
    },
    'cj-clear-q'
  );

  // Programming: Lock Secret Queue
  Motion.delegate(
    container,
    'click',
    '#cj-btn-lock-q',
    async (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      const me = ctx.state.players[ctx.mySeatId];
      const reqLen = me?.requiredQueueLen || 5;
      if (uiDraft.draftQueue.length !== reqLen) {
        ctx.sfx.play('error');
        Motion.shake(container.querySelector('[data-motion-key="cj-prog-slots"]') || btn);
        ctx.ui.toast(
          ctx.lang === 'zh' ? `请按顺序排满 ${reqLen} 张动物卡` : `Please select exactly ${reqLen} Animal Cards in order`,
          'error'
        );
        return;
      }
      const res = await ctx.dispatch({ type: 'PROGRAM_QUEUE', payload: { queue: [...uiDraft.draftQueue] } });
      if (!res.ok) {
        ctx.sfx.play('error');
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      } else {
        ctx.sfx.play('bid');
      }
    },
    'cj-lock-q'
  );

  // Movement: Select own piece OR click enemy piece to capture!
  Motion.delegate(
    container,
    'click',
    '[data-cj-piece]',
    async (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      const { state, mySeatId, sfx } = ctx;
      if ((state.phase !== 'MOVE_P1' && state.phase !== 'MOVE_P2') || state.currentTurnSeatId !== mySeatId) {
        return;
      }
      const pid = btn.dataset.cjPiece;
      const clicked = state.pieces.find((p) => p.id === pid && p.alive);
      if (!clicked) return;

      if (clicked.owner === mySeatId) {
        sfx.play('click');
        uiDraft.selectedPieceId = uiDraft.selectedPieceId === pid ? null : pid;
        renderCardJanggi(uiDraft.latestContainer, ctx);
        return;
      }

      // Clicked enemy piece -> attempt capture if a friendly piece is selected!
      if (uiDraft.selectedPieceId) {
        const res = await ctx.dispatch({
          type: 'MAKE_MOVE',
          payload: { pieceId: uiDraft.selectedPieceId, toR: clicked.r, toC: clicked.c },
        });
        if (!res.ok) {
          sfx.play('error');
          Motion.shake(btn);
        }
      }
    },
    'cj-piece-click'
  );

  // Movement: Click legal board cell to move/capture
  Motion.delegate(
    container,
    'click',
    '[data-cj-cell]',
    async (e, cellEl) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx || !uiDraft.selectedPieceId) return;
      const { state, mySeatId, sfx } = ctx;
      if ((state.phase !== 'MOVE_P1' && state.phase !== 'MOVE_P2') || state.currentTurnSeatId !== mySeatId) {
        return;
      }
      if (!cellEl.classList.contains('is-legal')) return;
      const toR = Number(cellEl.dataset.r);
      const toC = Number(cellEl.dataset.c);
      const res = await ctx.dispatch({
        type: 'MAKE_MOVE',
        payload: { pieceId: uiDraft.selectedPieceId, toR, toC },
      });
      if (!res.ok) {
        sfx.play('error');
        Motion.shake(cellEl);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'cj-cell-click'
  );

  // Best-of-3 Next Series Round
  Motion.delegate(
    container,
    'click',
    '#cj-next-game-round',
    async (e, btn) => {
      const ctx = uiDraft.latestCtx;
      if (!ctx) return;
      ctx.sfx.play('click');
      const res = await ctx.dispatch({ type: 'NEXT_GAME_ROUND' });
      if (!res.ok) {
        Motion.shake(btn);
        ctx.ui.toast(res.reason, 'error');
      }
    },
    'cj-next-series'
  );
}

mountGame({
  config: {
    id: 'card-janggi',
    title: { zh: '卡牌将棋', en: 'Card Janggi', ko: '카드 장기' },
    category: 'FINAL',
    episode: 'EP 14 · GRAND FINALE R1',
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    hasHiddenInfo: true,
    optionsSchema: [
      {
        key: 'bestOf',
        label: { zh: '赛制局数', en: 'Series Format' },
        type: 'select',
        default: '1',
        choices: [
          { value: '1', label: { zh: '单局决胜 (BO1)', en: 'Single Duel (BO1)' } },
          { value: '3', label: { zh: '总决赛三局两胜 (BO3)', en: 'Grand Finale Best of 3' } },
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
      zh: `### 游戏目标（Ep 14 总决赛第一战）
在 **5×6 棋盘（a–e × 1–6）** 上，双方各率 **1 枚大王 + 3 枚小棋** 展开暗排预约对决。满足以下任意条件立即获胜：
- **斩首**：用任意己方棋子**吃掉敌方大王**；
- **入宫**：将己方大王平安移入**敌方大王的初始王宫格**（先手大王入 \`c6\`，后手大王入 \`c1\`）。

### 5 张动物行棋卡（棋子本身无固定走法，严格按当回合翻开的动物卡走子！）
- 🐭 **老鼠 (Mouse)**：上下左右正交 **1 格**。
- 🐴 **马 (Horse)**：国际象棋 L 形日字跳跃（**可越子**）。
- 🐒 **狒狒 (Baboon)**：周围 **8 方向**任走 **1 格**。
- 🐘 **大象 (Elephant)**：斜向 **1 或 2 格**（**不可越子**！第 1 格有子则阻挡，敌子仅可停在第 1 格吃掉）。
- 🦒 **长颈鹿 (Giraffe)**：上下左右正交恰好 **2 格**（**可越过中间第 1 格上的任何棋子**）。

### 首轮不对称排卡 & 错位节奏（剧集精髓！）
- **首轮秘密排卡**：先手（P1）将全部 **5 张卡** 暗排成序列；后手（P2）仅从 5 张中挑选 **4 张** 暗排成序列！
- **每回合**：双方同步翻开队列最前 1 张卡，**先手先走、后手后走**（每步 90 秒）。
- **错位重排**：任意一方打空当前队列时，立即单独将全部 **5 张卡** 重新秘密排入新序列（因此后手在第 4 回合末抢先重排 5 张，而先手还剩第 5 张卡未打，形成极致信息博弈！）。`,
      en: `### Objective (Ep 14 Grand Finale Match 1)
Command **1 King + 3 Small Pieces** on a **5×6 board (a–e × 1–6)**. Win immediately via either path:
- **King Capture**: Capture the opponent's King with any friendly piece;
- **King Palace Invasion**: Land your own King on the opponent King's starting palace (\`c6\` for P1, \`c1\` for P2).

### The 5 Animal Action Cards (All pieces move strictly by your revealed card!)
- 🐭 **Mouse**: 1 step orthogonally (Up / Down / Left / Right).
- 🐴 **Horse**: Chess Knight L-jump (**leaps over pieces**).
- 🐒 **Baboon**: 1 step in **any of the 8 directions**.
- 🐘 **Elephant**: 1 or 2 steps diagonally (**blocked by intervening piece** on step 1; may capture step-1 enemy and stop).
- 🦒 **Giraffe**: **Exact 2 steps** orthogonally (**leaps over** any piece on step 1).

### Asymmetric Round 1 Programming & Staggered Refills
- **Opening Setup**: P1 secretly queues all **5 cards** face-down; P2 secretly picks & queues **4 of 5 cards**!
- **Each Turn**: Both players flip their top card simultaneously; **P1 moves first, then P2** (90s/move).
- **Staggered Refill**: Whenever your queue empties, you secretly reprogram all **5 cards** — so P2 refills after Turn 4 while P1 still has their 5th card queued, creating intense tempo & memory play!`,
    },
  },
  rules: GameRules,
  root: document.getElementById('game-root'),
  render: renderCardJanggi,
});

function renderCardJanggi(container, ctx) {
  const { state, mySeatId, lang, lastEvent, sfx, log } = ctx;
  if (!state) return;

  uiDraft.latestCtx = ctx;
  uiDraft.latestContainer = container;

  syncDraftKey(state, mySeatId);
  handleEventFeedback(lastEvent, sfx, log, lang);
  bindDelegatedEvents(container);

  const t = (zh, en) => (lang === 'zh' ? zh : en);
  const me = mySeatId ? state.players[mySeatId] : null;
  const isMyMove =
    (state.phase === 'MOVE_P1' || state.phase === 'MOVE_P2') && state.currentTurnSeatId === mySeatId;
  const needsMyProgram = state.phase === 'PROGRAM_CARDS' && state.pendingSeatIds.includes(mySeatId);

  const stepIdx =
    state.phase === 'PROGRAM_CARDS'
      ? 1
      : state.phase === 'MOVE_P1'
      ? 2
      : state.phase === 'MOVE_P2'
      ? 3
      : 4;

  // Compute legal destinations for currently selected piece
  let legalMap = new Map(); // "r,c" -> { captureId, isWin }
  const selectedPiece = isMyMove && uiDraft.selectedPieceId
    ? state.pieces.find((p) => p.id === uiDraft.selectedPieceId && p.alive && p.owner === mySeatId)
    : null;
  if (selectedPiece && me?.activeCard) {
    const dests = getLegalMovesForPiece(state.pieces, selectedPiece, me.activeCard);
    const enemyPalace = selectedPiece.side === 'p1' ? PALACE.p2 : PALACE.p1;
    for (const d of dests) {
      const capPiece = d.captureId ? state.pieces.find((x) => x.id === d.captureId) : null;
      const isWin =
        (capPiece && capPiece.kind === 'king') ||
        (selectedPiece.kind === 'king' && d.r === enemyPalace.r && d.c === enemyPalace.c);
      legalMap.set(`${d.r},${d.c}`, { captureId: d.captureId, isWin });
    }
  }

  const animalLabel = (card) => {
    const m = ANIMAL_META[card];
    return m ? `${m.icon} ${lang === 'zh' ? m.zh : m.en}` : '—';
  };

  const renderBoard = () => {
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const isAlt = (r + c) % 2 === 1;
        const isP1Palace = r === PALACE.p1.r && c === PALACE.p1.c;
        const isP2Palace = r === PALACE.p2.r && c === PALACE.p2.c;
        const isLastFrom = state.lastMove && state.lastMove.fromR === r && state.lastMove.fromC === c;
        const isLastTo = state.lastMove && state.lastMove.toR === r && state.lastMove.toC === c;
        const legal = legalMap.get(`${r},${c}`);

        const cls = [
          'cj-cell',
          isAlt ? 'is-alt' : '',
          isP1Palace ? 'is-palace-p1' : '',
          isP2Palace ? 'is-palace-p2' : '',
          isLastFrom ? 'is-last-from' : '',
          isLastTo ? 'is-last-to' : '',
          legal ? 'is-legal' : '',
          legal?.captureId ? 'is-legal-capture' : '',
          legal?.isWin ? 'is-legal-win' : '',
        ]
          .filter(Boolean)
          .join(' ');

        cells.push(`
          <button
            type="button"
            class="${cls}"
            data-motion-key="cj-cell-${r}-${c}"
            data-cj-cell="1"
            data-r="${r}"
            data-c="${c}"
            aria-label="${coordName(r, c)}"
          >
            ${isP1Palace ? `<span class="cj-palace-mark">♛ c1</span>` : ''}
            ${isP2Palace ? `<span class="cj-palace-mark">♚ c6</span>` : ''}
          </button>
        `);
      }
    }

    // Persistent keyed GPU piece layer (smooth 240ms translate3d glides!)
    const piecesHtml = state.pieces
      .map((p) => {
        const isMine = p.owner === mySeatId;
        const selectable = isMyMove && isMine && p.alive;
        const isSel = selectedPiece && selectedPiece.id === p.id;
        const canBeCaptured = legalMap.has(`${p.r},${p.c}`) && !isMine && p.alive;
        const icon = p.kind === 'king' ? (p.side === 'p1' ? '♛' : '♚') : '◆';

        return `
          <div
            class="cj-piece-slot ${p.alive ? '' : 'is-dead'}"
            data-motion-key="cj-piece-${p.id}"
            style="transform: translate3d(${p.c * 100}%, ${p.r * 100}%, 0);"
          >
            <button
              type="button"
              class="cj-piece-btn is-${p.side} is-${p.kind} ${selectable ? 'is-selectable' : ''} ${isSel ? 'is-selected' : ''} ${canBeCaptured ? 'is-target-capture' : ''}"
              data-cj-piece="${p.id}"
              title="${p.kind === 'king' ? t('大王', 'King') : t('小棋', 'Small Piece')} (${coordName(p.r, p.c)})"
            >
              <span>${icon}</span>
            </button>
          </div>
        `;
      })
      .join('');

    return `
      <div class="cj-board-shell" data-motion-key="cj-board-shell">
        <div class="cj-board-coord-top">
          ${COL_LETTERS.map((l) => `<span>${l}</span>`).join('')}
        </div>
        <div class="cj-board-body">
          <div class="cj-board-coord-left">
            ${[6, 5, 4, 3, 2, 1].map((n) => `<span>${n}</span>`).join('')}
          </div>
          <div class="cj-grid-stage" data-motion-key="cj-grid-stage">
            <div class="cj-grid" data-motion-key="cj-grid">${cells.join('')}</div>
            <div class="cj-pieces-layer" data-motion-key="cj-pieces-layer">${piecesHtml}</div>
          </div>
        </div>
      </div>
    `;
  };

  const renderActiveDuelCards = () => {
    const order = [state.firstSeatId, state.secondSeatId];
    return `
      <div class="cj-duel-cards" data-motion-key="cj-duel-cards">
        ${order
          .map((sid) => {
            const p = state.players[sid];
            const isP1 = sid === state.firstSeatId;
            const isTurn = state.currentTurnSeatId === sid && (state.phase === 'MOVE_P1' || state.phase === 'MOVE_P2');
            const card = p.activeCard;
            const meta = card ? ANIMAL_META[card] : null;
            const isFaceUp = Boolean(card);
            const isMe = sid === mySeatId;

            return `
              <div class="cj-player-box ${isP1 ? 'is-p1-side' : 'is-p2-side'} ${isTurn ? 'is-turn' : ''}" data-motion-key="cj-pbox-${sid}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12.5px;font-weight:700;">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    <span style="color:${isP1 ? 'var(--dp-brass-bright)' : 'var(--dp-crimson-bright)'};margin-right:4px;">${isP1 ? '♛ P1' : '♚ P2'}</span>
                    ${UI.escapeHtml(p.name)}
                  </span>
                  <span class="dp-tabular" style="font-size:11px;color:var(--dp-ink-muted);">
                    ${
                      state.options.bestOf > 1
                        ? `★${p.roundWins} · `
                        : ''
                    }${t('余 ', '')}<span data-cj-qcount="${UI.escapeHtml(sid)}" data-dp-num>${p.queueRemainingCount}</span>${t(' 卡', ' left')}
                  </span>
                </div>

                <div class="cj-card-3d-wrap">
                  <div class="cj-card-3d-inner ${isFaceUp ? 'is-face-up' : ''}" data-motion-key="cj-active-card-${sid}">
                    <div class="cj-card-face cj-card-back">
                      <span style="font-size:20px;">${p.needsProgramming ? '✍' : '🂠'}</span>
                      <span style="font-size:11.5px;font-weight:700;">
                        ${
                          p.needsProgramming
                            ? t(`暗排 ${p.requiredQueueLen} 张卡中...`, `Programming ${p.requiredQueueLen} cards...`)
                            : t(`队列待翻 (${p.queueRemainingCount})`, `Queued Face-Down (${p.queueRemainingCount})`)
                        }
                      </span>
                    </div>
                    <div class="cj-card-face cj-card-front">
                      ${card ? renderAnimalVectorSvg(card) : ''}
                      <div class="cj-card-info">
                        <div class="cj-card-name">${meta ? `${meta.icon} ${lang === 'zh' ? meta.zh : meta.en}` : ''}</div>
                        <div class="cj-card-desc">${meta ? (lang === 'zh' ? meta.descZh : meta.descEn) : ''}</div>
                        ${
                          isTurn
                            ? `<span style="font-size:10.5px;font-weight:800;color:var(--dp-brass-bright);margin-top:2px;">▶ ${t('当前行动方', 'ACTIVE TURN')}</span>`
                            : ''
                        }
                      </div>
                    </div>
                  </div>
                </div>

                <div class="cj-queue-pips">
                  ${
                    isMe && Array.isArray(p.queue) && p.queue.length
                      ? `<span style="font-size:10.5px;color:var(--dp-ink-faint);">${t('后续队列:', 'Next:')}</span>` +
                        p.queue
                          .map(
                            (c, i) =>
                              `<span class="cj-q-pip is-mine" data-motion-key="cj-myq-${i}-${c}">${i + 1}.${ANIMAL_META[c]?.icon || ''}</span>`
                          )
                          .join('')
                      : p.usedCards.length
                      ? `<span style="font-size:10.5px;color:var(--dp-ink-faint);">${t('本轮已用:', 'Used:')}</span>` +
                        p.usedCards
                          .map((c, i) => `<span class="cj-q-pip is-used" data-motion-key="cj-used-${sid}-${i}">${ANIMAL_META[c]?.icon || ''}</span>`)
                          .join('')
                      : `<span style="font-size:11px;color:var(--dp-ink-faint);">${t(`第 ${p.cycle} 轮序列`, `Cycle ${p.cycle}`)}</span>`
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const renderActionArea = () => {
    if (needsMyProgram && me) {
      const reqLen = me.requiredQueueLen || 5;
      const isAsymP2 = me.cycle === 1 && reqLen === 4;

      return `
        <div class="cj-panel" data-motion-key="cj-action-panel">
          <div class="cj-panel-head">
            <h3 class="cj-panel-title">
              ✍ ${t(`秘密排定 ${reqLen} 张动物行棋序列`, `PROGRAM YOUR SECRET ${reqLen}-CARD QUEUE`)}
            </h3>
            <span class="dp-tabular" style="font-size:12px;color:var(--dp-brass-bright);font-weight:700;">
              ${uiDraft.draftQueue.length} / ${reqLen}
            </span>
          </div>
          <p style="margin:0 0 10px;font-size:12.5px;color:var(--dp-ink-muted);">
            ${
              isAsymP2
                ? t(
                    '首轮后手不对称规则：请从 5 张卡中精选 4 张排入序列（弃用 1 张），第 4 回合结束后你将抢先重排 5 张制造错位！',
                    'Asymmetric Round 1 Rule (P2): Pick 4 of 5 Animal Cards in order — you will refill 5 cards after Turn 4 while P1 is still locked!'
                  )
                : t(
                    `按出牌先后顺序点击下方动物卡填满 ${reqLen} 个卡槽（点击已填卡槽可撤回）。`,
                    `Click Animal Cards below in execution order to fill all ${reqLen} slots (click any slot to remove).`
                  )
            }
          </p>

          <div class="cj-prog-bar-track">
            <div class="cj-prog-bar-fill" id="cj-prog-bar-fill" data-motion-key="cj-prog-bar-fill"></div>
          </div>

          <div class="cj-prog-slots" data-motion-key="cj-prog-slots">
            ${Array.from({ length: reqLen }, (_, i) => {
              const c = uiDraft.draftQueue[i];
              const m = c ? ANIMAL_META[c] : null;
              return `
                <button
                  type="button"
                  class="cj-prog-slot ${c ? 'is-filled' : ''}"
                  data-motion-key="cj-slot-${i}"
                  ${c ? `data-cj-rm-slot="${i}"` : 'disabled'}
                >
                  <span class="dp-tabular" style="font-size:10.5px;font-weight:700;opacity:0.75;">#${i + 1}</span>
                  ${c ? `<strong style="font-size:13px;">${m.icon} ${lang === 'zh' ? m.zh : m.en}</strong>` : `<span>—</span>`}
                </button>
              `;
            }).join('')}
          </div>

          <div class="cj-animal-picker" data-motion-key="cj-animal-picker">
            ${ANIMAL_CARDS.map((card) => {
              const m = ANIMAL_META[card];
              const pos = uiDraft.draftQueue.indexOf(card);
              const queued = pos >= 0;
              return `
                <button
                  type="button"
                  class="cj-animal-btn ${queued ? 'is-queued' : ''}"
                  data-motion-key="cj-pick-${card}"
                  data-cj-add-card="${card}"
                >
                  ${renderAnimalVectorSvg(card)}
                  <div class="cj-card-info">
                    <div class="cj-card-name" style="font-size:13.5px;">
                      ${m.icon} ${lang === 'zh' ? m.zh : m.en}
                      ${queued ? `<span style="color:var(--dp-brass-bright);font-size:11px;"> (#${pos + 1})</span>` : ''}
                    </div>
                    <div class="cj-card-desc">${lang === 'zh' ? m.descZh : m.descEn}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="dp-btn dp-btn-sm" id="cj-btn-shuffle">🔀 ${t('随机排卡', 'Shuffle')}</button>
            <button type="button" class="dp-btn dp-btn-sm dp-btn-ghost" id="cj-btn-clear-q">${t('清空', 'Clear')}</button>
            <button type="button" class="dp-btn dp-btn-primary" id="cj-btn-lock-q" style="flex:1;">
              🔒 ${t(`锁定秘密序列 (${uiDraft.draftQueue.length}/${reqLen})`, `Lock Secret Queue (${uiDraft.draftQueue.length}/${reqLen})`)}
            </button>
          </div>
        </div>
      `;
    }

    if (state.phase === 'PROGRAM_CARDS') {
      return `
        <div class="cj-panel" data-motion-key="cj-action-panel">
          <div class="cj-panel-head"><h3 class="cj-panel-title">⏳ ${t('等待对手秘密排卡...', 'WAITING FOR OPPONENT QUEUE...')}</h3></div>
          <p style="margin:0;font-size:13px;color:var(--dp-ink-muted);">
            ${t('你的秘密队列已就绪，对手排卡完成后双方将同步翻开各自首张动物卡！', 'Your secret queue is locked. Once opponent finishes programming, both top cards flip simultaneously!')}
          </p>
        </div>
      `;
    }

    if (state.phase === 'ROUND_RESULT') {
      const winP = state.players[state.roundWinner];
      return `
        <div class="cj-panel" data-motion-key="cj-action-panel" style="text-align:center;">
          <div style="font-size:12px;letter-spacing:0.12em;color:var(--dp-brass);font-weight:700;">♛ GAME ${state.gameNumber} COMPLETE</div>
          <div style="font-size:18px;font-weight:800;color:var(--dp-brass-bright);margin:6px 0;">
            ${t(`${UI.escapeHtml(winP?.name || '')} 拿下第 ${state.gameNumber} 小局！`, `${UI.escapeHtml(winP?.name || '')} wins Game ${state.gameNumber}!`)}
          </div>
          <button type="button" class="dp-btn dp-btn-primary" id="cj-next-game-round">
            ${t(`开启第 ${state.gameNumber + 1} 小局（败者先手）→`, `Start Game ${state.gameNumber + 1} →`)}
          </button>
        </div>
      `;
    }

    if (state.phase === 'MOVE_P1' || state.phase === 'MOVE_P2') {
      const actor = state.players[state.currentTurnSeatId];
      return `
        <div class="cj-panel" data-motion-key="cj-action-panel">
          <div class="cj-panel-head">
            <h3 class="cj-panel-title">
              ${isMyMove ? `⚔ ${t('轮到你走子！', 'YOUR TURN TO MOVE!')}` : `⏳ ${t(`等待 ${actor?.name || ''} 走子...`, `WAITING FOR ${actor?.name || ''}...`)}`}
            </h3>
            <span style="font-size:12px;color:var(--dp-brass-bright);font-weight:700;">
              ${animalLabel(actor?.activeCard)}
            </span>
          </div>
          <p style="margin:0;font-size:13px;color:var(--dp-ink-muted);">
            ${
              isMyMove
                ? selectedPiece
                  ? t(
                      `已选中 ${selectedPiece.kind === 'king' ? '大王' : '小棋'}（${coordName(selectedPiece.r, selectedPiece.c)}），点击棋盘高亮格落子或吃子！`,
                      `Selected ${selectedPiece.kind === 'king' ? 'King' : 'Small Piece'} (${coordName(selectedPiece.r, selectedPiece.c)}). Click a highlighted square to move!`
                    )
                  : t(
                      `请点击棋盘上任意一枚己方棋子，按【${animalLabel(me?.activeCard)}】规则移动！`,
                      `Click any of your pieces on the board to see legal ${animalLabel(me?.activeCard)} destinations!`
                    )
                : t(
                    `对手正在按【${animalLabel(actor?.activeCard)}】规则思考着法...`,
                    `Opponent is choosing a move with ${animalLabel(actor?.activeCard)}...`
                  )
            }
          </p>
        </div>
      `;
    }

    return '';
  };

  const renderMoveLog = () => {
    if (!state.moveLog.length) return '';
    return `
      <div class="cj-panel" data-motion-key="cj-log-panel">
        <div class="cj-panel-head"><h3 class="cj-panel-title">${t('对局棋谱实况', 'MATCH NOTATION')}</h3></div>
        <div class="cj-log-list" data-motion-key="cj-log-list">
          ${[...state.moveLog]
            .reverse()
            .map(
              (m, idx) => `
              <div class="cj-log-row" data-motion-key="cj-mlog-${m.turn}-${m.seatId}-${idx}">
                <span>
                  <strong>T${m.turn}</strong> · ${UI.escapeHtml(m.seatName)} (${ANIMAL_META[m.card]?.icon || ''})
                </span>
                <span style="font-family:var(--dp-font-mono);color:${m.capturedKind ? 'var(--dp-crimson-bright)' : 'var(--dp-ink-muted)'};">
                  ${
                    m.skipped
                      ? t('无合法步跳过', 'Skipped')
                      : `${m.pieceKind === 'king' ? '♛' : '◆'} ${coordName(m.fromR, m.fromC)}→${coordName(m.toR, m.toC)}${m.capturedKind ? ' ✕' : ''}`
                  }
                </span>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `;
  };

  const html = `
    <div class="cj-stage" data-motion-key="cj-stage">
      <div class="cj-header" data-motion-key="cj-header">
        <div class="cj-header-left">
          <span class="cj-turn-pill dp-tabular">
            ${state.options.bestOf > 1 ? `G${state.gameNumber} · ` : ''}TURN <span id="cj-turn-num" data-dp-num>${state.turn}</span>
          </span>
          <div class="cj-phase-track" id="cj-phase-track" data-motion-key="cj-phase-track" data-motion-preserve>
            <span class="cj-phase-step ${stepIdx === 1 ? 'is-active' : ''}">1. ${t('暗排卡序', 'Program')}</span>
            <span class="cj-phase-step ${stepIdx === 2 ? 'is-active' : ''}">2. ${t('P1 行棋', 'P1 Move')}</span>
            <span class="cj-phase-step ${stepIdx === 3 ? 'is-active' : ''}">3. ${t('P2 行棋', 'P2 Move')}</span>
          </div>
        </div>
        <span class="cj-win-hint">
          ♛ ${t('胜负：吃掉敌王 或 己王入敌宫 (c6/c1)', 'Win: Capture Enemy King OR Invade c6/c1')}
        </span>
      </div>

      <div class="cj-arena" data-motion-key="cj-arena">
        <div>${renderBoard()}</div>
        <div style="display:flex;flex-direction:column;gap:14px;" data-motion-key="cj-right-col">
          ${renderActiveDuelCards()}
          ${renderActionArea()}
          ${renderMoveLog()}
        </div>
      </div>
    </div>
  `;

  Motion.patchDOM(container, html);

  // Post-patch Apple Motion Choreography: Sliding indicator on phase track
  const track = container.querySelector('#cj-phase-track');
  if (track) {
    const labels = [
      `1. ${t('暗排卡序', 'Program')}`,
      `2. ${t('P1 行棋', 'P1 Move')}`,
      `3. ${t('P2 行棋', 'P2 Move')}`,
    ];
    let activeEl = null;
    track.querySelectorAll('.cj-phase-step').forEach((el, i) => {
      if (el.textContent !== labels[i]) el.textContent = labels[i];
      const on = i + 1 === stepIdx;
      el.classList.toggle('is-active', on);
      if (on) activeEl = el;
    });
    if (activeEl) Motion.slidingIndicator(track, activeEl);
  }

  // GPU scaleX programming progress bar
  if (needsMyProgram && me) {
    const bar = container.querySelector('#cj-prog-bar-fill');
    const reqLen = me.requiredQueueLen || 5;
    if (bar) Motion.setProgress(bar, uiDraft.draftQueue.length / reqLen);
  }

  // Animate turn counter & remaining queue counts
  const turnEl = container.querySelector('#cj-turn-num');
  if (turnEl && uiDraft.prevTurn !== null && uiDraft.prevTurn !== state.turn) {
    Motion.animateNumber(turnEl, uiDraft.prevTurn, state.turn, { duration: 200 });
  }
  uiDraft.prevTurn = state.turn;

  for (const sid of state.seatOrder) {
    const cnt = state.players[sid]?.queueRemainingCount ?? 0;
    const prev = uiDraft.prevQueueCounts.get(sid);
    const el = container.querySelector(`[data-cj-qcount="${CSS.escape ? CSS.escape(sid) : sid}"]`);
    if (el && prev !== undefined && prev !== cnt) {
      Motion.animateNumber(el, prev, cnt, { duration: 180 });
    }
    uiDraft.prevQueueCounts.set(sid, cnt);
  }
}
