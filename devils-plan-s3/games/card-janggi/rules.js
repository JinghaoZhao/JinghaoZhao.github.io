/**
 * The Devil's Plan Season 3: Dead Again — Ep 14 Grand Finale Match 1
 * 卡牌将棋 (Card Janggi / 카드 장기) — Pure Deterministic Rules Engine
 *
 * Authentic Rules (Ep 14 — Jang Dong-min vs Hyun Gyung-ryeol):
 *  - 5 cols (a–e) × 6 rows (rank 6 at top r=0, rank 1 at bottom r=5).
 *  - Each player has 1 King + 3 Small Pieces (all pieces move strictly by the revealed Animal Card):
 *      • P1 (First Player, Bottom): King at c1 (5,2); Small at b1 (5,1), c2 (4,2), d1 (5,3). Target palace: c6 (0,2).
 *      • P2 (Second Player, Top):   King at c6 (0,2); Small at b6 (0,1), c5 (1,2), d6 (0,3). Target palace: c1 (5,2).
 *  - 5 Identical Animal Action Cards:
 *      • mouse    — 1 step orthogonally (U/D/L/R)
 *      • horse    — Knight L-jump (±2,±1 or ±1,±2), leaps over pieces
 *      • baboon   — 1 step in ANY of the 8 directions
 *      • elephant — 1 or 2 steps diagonally, BLOCKED by any intervening piece on step 1!
 *      • giraffe  — EXACTLY 2 steps orthogonally, LEAPS over intervening step-1 piece!
 *  - Asymmetric Secret Programming & Staggered Rhythm:
 *      • Round 1 opening setup: P1 secretly programs ALL 5 cards; P2 secretly selects & programs 4 of 5 cards!
 *      • Whenever a player empties their queue, ONLY that player secretly reprograms all 5 cards!
 *        (Because P2 starts with 4 cards, P2 refills after Turn 4 while P1 still has 1 card left -> staggered asymmetry!)
 *  - Each turn: Both players simultaneously flip the front card of their queue. P1 moves first, then P2 moves.
 *  - Win instantly by:
 *      1) Capturing the enemy King with ANY friendly piece, OR
 *      2) Landing your own King on the enemy King's starting palace (P1 King -> c6, P2 King -> c1)!
 *  - Supports Single Duel (Best of 1) and Grand Finale Best of 3 series.
 */

export const COLS = 5;
export const ROWS = 6;
export const COL_LETTERS = ['a', 'b', 'c', 'd', 'e'];

export const ANIMAL_CARDS = ['mouse', 'horse', 'baboon', 'elephant', 'giraffe'];

export const PALACE = {
  p1: { r: 5, c: 2 }, // c1
  p2: { r: 0, c: 2 }, // c6
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

export function coordName(r, c) {
  return `${COL_LETTERS[c] || c}${ROWS - r}`;
}

function makeInitialPieces(p1SeatId, p2SeatId) {
  return [
    { id: 'p1-king', owner: p1SeatId, side: 'p1', kind: 'king', r: 5, c: 2, alive: true },
    { id: 'p1-s1', owner: p1SeatId, side: 'p1', kind: 'small', r: 5, c: 1, alive: true },
    { id: 'p1-s2', owner: p1SeatId, side: 'p1', kind: 'small', r: 4, c: 2, alive: true },
    { id: 'p1-s3', owner: p1SeatId, side: 'p1', kind: 'small', r: 5, c: 3, alive: true },

    { id: 'p2-king', owner: p2SeatId, side: 'p2', kind: 'king', r: 0, c: 2, alive: true },
    { id: 'p2-s1', owner: p2SeatId, side: 'p2', kind: 'small', r: 0, c: 1, alive: true },
    { id: 'p2-s2', owner: p2SeatId, side: 'p2', kind: 'small', r: 1, c: 2, alive: true },
    { id: 'p2-s3', owner: p2SeatId, side: 'p2', kind: 'small', r: 0, c: 3, alive: true },
  ];
}

function pieceAt(pieces, r, c) {
  return pieces.find((p) => p.alive && p.r === r && p.c === c) || null;
}

/**
 * Compute all legal destination cells { r, c, captureId } for `piece` using `card`.
 */
export function getLegalMovesForPiece(pieces, piece, card) {
  if (!piece || !piece.alive || !card) return [];
  const moves = [];
  const { r, c, owner } = piece;

  const tryLand = (nr, nc) => {
    if (!inBounds(nr, nc)) return;
    const occ = pieceAt(pieces, nr, nc);
    if (!occ) {
      moves.push({ r: nr, c: nc, captureId: null });
    } else if (occ.owner !== owner) {
      moves.push({ r: nr, c: nc, captureId: occ.id });
    }
  };

  if (card === 'mouse') {
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of dirs) tryLand(r + dr, c + dc);
  } else if (card === 'horse') {
    const jumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (const [dr, dc] of jumps) tryLand(r + dr, c + dc);
  } else if (card === 'baboon') {
    const dirs = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    for (const [dr, dc] of dirs) tryLand(r + dr, c + dc);
  } else if (card === 'elephant') {
    // 1 or 2 steps diagonally, BLOCKED by any piece on step 1!
    const diags = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (const [dr, dc] of diags) {
      const r1 = r + dr;
      const c1 = c + dc;
      if (!inBounds(r1, c1)) continue;
      const occ1 = pieceAt(pieces, r1, c1);
      if (occ1) {
        if (occ1.owner !== owner) {
          // Can capture enemy on step 1, CANNOT leap through to step 2!
          moves.push({ r: r1, c: c1, captureId: occ1.id });
        }
        continue;
      }
      // Step 1 is empty -> legal to stop at step 1 AND check step 2
      moves.push({ r: r1, c: c1, captureId: null });
      const r2 = r + dr * 2;
      const c2 = c + dc * 2;
      tryLand(r2, c2);
    }
  } else if (card === 'giraffe') {
    // EXACTLY 2 steps orthogonally, LEAPS over intervening step-1 piece!
    const leaps = [[-2, 0], [2, 0], [0, -2], [0, 2]];
    for (const [dr, dc] of leaps) tryLand(r + dr, c + dc);
  }

  return moves;
}

export function getAllLegalMoves(pieces, seatId, card) {
  const out = [];
  for (const p of pieces) {
    if (!p.alive || p.owner !== seatId) continue;
    const dests = getLegalMovesForPiece(pieces, p, card);
    for (const d of dests) {
      out.push({ pieceId: p.id, fromR: p.r, fromC: p.c, toR: d.r, toC: d.c, captureId: d.captureId });
    }
  }
  return out;
}

function checkWinCondition(state, moverSeatId) {
  const oppSeatId = state.seatOrder.find((id) => id !== moverSeatId);
  const oppKing = state.pieces.find((p) => p.owner === oppSeatId && p.kind === 'king');
  if (!oppKing || !oppKing.alive) {
    return { winnerSeatId: moverSeatId, reason: 'KING_CAPTURED' };
  }
  const myKing = state.pieces.find((p) => p.owner === moverSeatId && p.kind === 'king');
  const enemyPalace = myKing?.side === 'p1' ? PALACE.p2 : PALACE.p1;
  if (myKing && myKing.alive && myKing.r === enemyPalace.r && myKing.c === enemyPalace.c) {
    return { winnerSeatId: moverSeatId, reason: 'KING_INVASION' };
  }
  return null;
}

function startNewGameRound(state, firstSeatId, events) {
  const secondSeatId = state.seatOrder.find((id) => id !== firstSeatId);
  state.firstSeatId = firstSeatId;
  state.secondSeatId = secondSeatId;
  state.turn = 1;
  state.pieces = makeInitialPieces(firstSeatId, secondSeatId);
  state.lastMove = null;
  state.roundWinner = null;
  state.winReason = null;

  // Opening asymmetric programming: P1 queues 5 cards, P2 queues 4 of 5 cards!
  for (const sid of state.seatOrder) {
    const isP1 = sid === firstSeatId;
    const pl = state.players[sid];
    pl.side = isP1 ? 'p1' : 'p2';
    pl.queue = [];
    pl.activeCard = null;
    pl.usedCards = [];
    pl.cycle = 1;
    pl.requiredQueueLen = isP1 ? 5 : 4;
    pl.needsProgramming = true;
  }

  state.phase = 'PROGRAM_CARDS';
  state.pendingSeatIds = [firstSeatId, secondSeatId];
  state.currentTurnSeatId = null;
  events.push({ type: 'GAME_ROUND_START', gameNumber: state.gameNumber, firstSeatId });
}

function flipNextTurnOrRequestRefill(state, events) {
  const p1Id = state.firstSeatId;
  const p2Id = state.secondSeatId;
  const p1 = state.players[p1Id];
  const p2 = state.players[p2Id];

  // Clear previous active cards
  p1.activeCard = null;
  p2.activeCard = null;

  const needRefill = [];
  for (const sid of [p1Id, p2Id]) {
    const pl = state.players[sid];
    if (pl.queue.length === 0) {
      pl.cycle += 1;
      pl.usedCards = [];
      pl.requiredQueueLen = 5; // All refills after opening R1 queue all 5 cards!
      pl.needsProgramming = true;
      needRefill.push(sid);
    } else {
      pl.needsProgramming = false;
    }
  }

  if (needRefill.length > 0) {
    state.phase = 'PROGRAM_CARDS';
    state.pendingSeatIds = needRefill;
    state.currentTurnSeatId = needRefill.length === 1 ? needRefill[0] : null;
    events.push({ type: 'REFILL_PROGRAM', seatIds: needRefill, turn: state.turn });
    return;
  }

  // Both players have queued cards -> flip front card simultaneously!
  p1.activeCard = p1.queue.shift();
  p2.activeCard = p2.queue.shift();
  events.push({
    type: 'CARDS_FLIPPED',
    turn: state.turn,
    cards: { [p1Id]: p1.activeCard, [p2Id]: p2.activeCard },
  });

  enterMovePhase(state, p1Id, events);
}

function enterMovePhase(state, moverSeatId, events) {
  const mover = state.players[moverSeatId];
  const isP1 = moverSeatId === state.firstSeatId;
  const legal = getAllLegalMoves(state.pieces, moverSeatId, mover.activeCard);

  if (legal.length === 0) {
    // No legal moves with this animal card -> skip gracefully
    state.moveLog.push({
      turn: state.turn,
      seatId: moverSeatId,
      seatName: mover.name,
      card: mover.activeCard,
      skipped: true,
    });
    events.push({ type: 'MOVE_SKIPPED', turn: state.turn, seatId: moverSeatId, card: mover.activeCard });
    afterSingleMove(state, moverSeatId, events);
    return;
  }

  state.phase = isP1 ? 'MOVE_P1' : 'MOVE_P2';
  state.currentTurnSeatId = moverSeatId;
  state.pendingSeatIds = [moverSeatId];
}

function afterSingleMove(state, moverSeatId, events) {
  const isP1 = moverSeatId === state.firstSeatId;
  const mover = state.players[moverSeatId];

  // Check immediate victory!
  const win = checkWinCondition(state, moverSeatId);
  if (win) {
    const winner = state.players[win.winnerSeatId];
    winner.roundWins += 1;
    state.roundWinner = win.winnerSeatId;
    state.winReason = win.reason;
    state.pendingSeatIds = [];
    state.currentTurnSeatId = null;

    const neededWins = Math.ceil(state.options.bestOf / 2);
    if (winner.roundWins >= neededWins) {
      state.phase = 'FINISHED';
      state.winnerSeatIds = [win.winnerSeatId];
      events.push({ type: 'MATCH_WON', winnerSeatId: win.winnerSeatId, reason: win.reason });
    } else {
      state.phase = 'ROUND_RESULT';
      events.push({ type: 'GAME_ROUND_WON', winnerSeatId: win.winnerSeatId, reason: win.reason, gameNumber: state.gameNumber });
    }
    return;
  }

  if (isP1) {
    // Move on to P2's move in this same turn
    enterMovePhase(state, state.secondSeatId, events);
  } else {
    // End of full turn -> archive both active cards into usedCards & advance turn
    const p1 = state.players[state.firstSeatId];
    const p2 = state.players[state.secondSeatId];
    if (p1.activeCard) p1.usedCards.push(p1.activeCard);
    if (p2.activeCard) p2.usedCards.push(p2.activeCard);
    state.turn += 1;
    flipNextTurnOrRequestRefill(state, events);
  }
}

// =========================================================================
// Sharp Lookahead AI (Move Evaluation + Secret Card Queue Programming)
// =========================================================================

function applyMoveOnPieces(pieces, move) {
  const next = pieces.map((p) => ({ ...p }));
  if (move.captureId) {
    const cap = next.find((p) => p.id === move.captureId);
    if (cap) cap.alive = false;
  }
  const actor = next.find((p) => p.id === move.pieceId);
  if (actor) {
    actor.r = move.toR;
    actor.c = move.toC;
  }
  return next;
}

function evaluateBoardPosition(pieces, mySeatId, oppSeatId) {
  const myKing = pieces.find((p) => p.owner === mySeatId && p.kind === 'king');
  const oppKing = pieces.find((p) => p.owner === oppSeatId && p.kind === 'king');
  if (!oppKing || !oppKing.alive) return 1000000;
  if (!myKing || !myKing.alive) return -1000000;

  const targetPalace = myKing.side === 'p1' ? PALACE.p2 : PALACE.p1;
  const myPalace = myKing.side === 'p1' ? PALACE.p1 : PALACE.p2;

  if (myKing.r === targetPalace.r && myKing.c === targetPalace.c) return 1000000;
  if (oppKing.r === myPalace.r && oppKing.c === myPalace.c) return -1000000;

  let score = 0;

  // Material count (Small Pieces are precious — only 3 per player!)
  const mySmall = pieces.filter((p) => p.owner === mySeatId && p.kind === 'small' && p.alive);
  const oppSmall = pieces.filter((p) => p.owner === oppSeatId && p.kind === 'small' && p.alive);
  score += (mySmall.length - oppSmall.length) * 320;

  // King advancement toward enemy palace
  const myKingDist = Math.abs(myKing.r - targetPalace.r) + Math.abs(myKing.c - targetPalace.c);
  const oppKingDist = Math.abs(oppKing.r - myPalace.r) + Math.abs(oppKing.c - myPalace.c);
  score += (7 - myKingDist) * 42;
  score -= (7 - oppKingDist) * 48;

  // Center & forward piece presence
  for (const p of mySmall) {
    const centerBonus = 2 - Math.abs(p.c - 2);
    const adv = p.side === 'p1' ? (5 - p.r) : p.r;
    score += centerBonus * 14 + adv * 12;
  }
  for (const p of oppSmall) {
    const centerBonus = 2 - Math.abs(p.c - 2);
    const adv = p.side === 'p1' ? (5 - p.r) : p.r;
    score -= centerBonus * 12 + adv * 12;
  }

  return score;
}

function computeAIMove(state, botSeatId, rng) {
  const me = state.players[botSeatId];
  const oppSeatId = state.seatOrder.find((id) => id !== botSeatId);
  const opp = state.players[oppSeatId];
  const myCard = me.activeCard;
  const moves = getAllLegalMoves(state.pieces, botSeatId, myCard);
  if (!moves.length) return null;

  const isP1Turn = state.phase === 'MOVE_P1' && botSeatId === state.firstSeatId;
  const oppKnownCard = isP1Turn ? opp.activeCard : null;

  let bestScore = -Infinity;
  let bestMoves = [];

  for (const mv of moves) {
    const afterPieces = applyMoveOnPieces(state.pieces, mv);
    const immediate = evaluateBoardPosition(afterPieces, botSeatId, oppSeatId);
    if (immediate >= 900000) {
      return { type: 'MAKE_MOVE', payload: { pieceId: mv.pieceId, toR: mv.toR, toC: mv.toC } };
    }

    let score = immediate;

    if (oppKnownCard) {
      // Exact 2-ply minimax against opponent's ALREADY-REVEALED active card!
      const oppReplies = getAllLegalMoves(afterPieces, oppSeatId, oppKnownCard);
      if (oppReplies.length > 0) {
        let worstReply = Infinity;
        for (const rMv of oppReplies) {
          const afterReply = applyMoveOnPieces(afterPieces, rMv);
          const replyScore = evaluateBoardPosition(afterReply, botSeatId, oppSeatId);
          if (replyScore < worstReply) worstReply = replyScore;
        }
        score = worstReply;
      }
    } else {
      // Opponent's next card is unknown -> penalize leaving King exposed to common next-turn threats
      let threatPenalty = 0;
      const unseenOppCards = ANIMAL_CARDS.filter((c) => !opp.usedCards.includes(c));
      const pool = unseenOppCards.length ? unseenOppCards : ANIMAL_CARDS;
      for (const c of pool) {
        const oppReplies = getAllLegalMoves(afterPieces, oppSeatId, c);
        const canKillKing = oppReplies.some((rm) => {
          const cap = afterPieces.find((x) => x.id === rm.captureId);
          return cap && cap.kind === 'king';
        });
        if (canKillKing) threatPenalty += 280 / pool.length;
      }
      score -= threatPenalty;
    }

    score += (rng() - 0.5) * 14;
    if (score > bestScore + 0.5) {
      bestScore = score;
      bestMoves = [mv];
    } else if (Math.abs(score - bestScore) <= 0.5) {
      bestMoves.push(mv);
    }
  }

  const chosen = bestMoves[Math.floor(rng() * bestMoves.length)] || moves[0];
  return { type: 'MAKE_MOVE', payload: { pieceId: chosen.pieceId, toR: chosen.toR, toC: chosen.toC } };
}

function computeAICardQueue(state, botSeatId, rng) {
  const me = state.players[botSeatId];
  const oppSeatId = state.seatOrder.find((id) => id !== botSeatId);
  const reqLen = me.requiredQueueLen || 5;

  // Score each card's immediate tactical potency on current board
  const scored = ANIMAL_CARDS.map((card) => {
    const moves = getAllLegalMoves(state.pieces, botSeatId, card);
    let bestVal = -Infinity;
    for (const mv of moves) {
      const nextP = applyMoveOnPieces(state.pieces, mv);
      const ev = evaluateBoardPosition(nextP, botSeatId, oppSeatId);
      if (ev > bestVal) bestVal = ev;
    }
    // Versatile cards (baboon, horse, elephant) shine in opening & midgame
    const versatility =
      card === 'baboon' ? 36 : card === 'horse' ? 32 : card === 'elephant' ? 28 : card === 'giraffe' ? 22 : 16;
    return {
      card,
      score: (bestVal === -Infinity ? 0 : bestVal) * 0.25 + versatility + rng() * 45,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, reqLen).map((x) => x.card);
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx.rng;
    const rawBestOf = Number(ctx.options?.bestOf || 1);
    const bestOf = rawBestOf === 3 ? 3 : 1;
    const options = {
      bestOf,
      fastTimers: Boolean(ctx.options?.fastTimers),
    };

    const seatOrder = seats.slice(0, 2).map((s) => s.seatId);
    const firstIdx = Math.floor(rng() * seatOrder.length);
    const firstSeatId = seatOrder[firstIdx];
    const secondSeatId = seatOrder[1 - firstIdx];

    const players = {};
    seatOrder.forEach((sid, idx) => {
      const s = seats[idx];
      players[sid] = {
        seatId: sid,
        name: s.name,
        avatar: s.avatar || (idx === 0 ? '♛' : '♚'),
        isBot: Boolean(s.isBot),
        side: sid === firstSeatId ? 'p1' : 'p2',
        roundWins: 0,
        queue: [],
        activeCard: null,
        usedCards: [],
        cycle: 1,
        requiredQueueLen: sid === firstSeatId ? 5 : 4,
        needsProgramming: true,
      };
    });

    return {
      options,
      gameNumber: 1,
      turn: 1,
      phase: 'PROGRAM_CARDS', // 'PROGRAM_CARDS' | 'MOVE_P1' | 'MOVE_P2' | 'ROUND_RESULT' | 'FINISHED'
      seatOrder,
      firstSeatId,
      secondSeatId,
      players,
      pieces: makeInitialPieces(firstSeatId, secondSeatId),
      lastMove: null,
      moveLog: [],
      roundWinner: null,
      winReason: null,
      winnerSeatIds: [],
      pendingSeatIds: [firstSeatId, secondSeatId],
      currentTurnSeatId: null,
    };
  },

  validateAction(fullState, seatId, action) {
    if (!fullState || !action || !action.type) return { ok: false, reason: 'Invalid action' };
    const player = fullState.players[seatId];
    if (!player) return { ok: false, reason: 'Unknown seat' };

    if (action.type === 'PROGRAM_QUEUE') {
      if (fullState.phase !== 'PROGRAM_CARDS') return { ok: false, reason: 'Not in card programming phase' };
      if (!fullState.pendingSeatIds.includes(seatId)) return { ok: false, reason: 'Your card queue is already programmed' };
      const q = action.payload?.queue;
      const reqLen = player.requiredQueueLen || 5;
      if (!Array.isArray(q) || q.length !== reqLen) {
        return { ok: false, reason: `Must program exactly ${reqLen} distinct Animal Cards` };
      }
      const unique = new Set(q);
      if (unique.size !== reqLen) return { ok: false, reason: 'Cards in queue must be distinct' };
      for (const c of q) {
        if (!ANIMAL_CARDS.includes(c)) return { ok: false, reason: `Unknown card: ${c}` };
      }
      return { ok: true };
    }

    if (action.type === 'MAKE_MOVE') {
      if (fullState.phase !== 'MOVE_P1' && fullState.phase !== 'MOVE_P2') {
        return { ok: false, reason: 'Not in piece movement phase' };
      }
      if (fullState.currentTurnSeatId !== seatId) return { ok: false, reason: 'Not your turn to move' };
      const { pieceId, toR, toC } = action.payload || {};
      const piece = fullState.pieces.find((p) => p.id === pieceId && p.alive && p.owner === seatId);
      if (!piece) return { ok: false, reason: 'Invalid or unavailable piece' };
      const legal = getLegalMovesForPiece(fullState.pieces, piece, player.activeCard);
      const matched = legal.find((m) => m.r === Number(toR) && m.c === Number(toC));
      if (!matched) return { ok: false, reason: 'Illegal destination for active Animal Card' };
      return { ok: true };
    }

    if (action.type === 'NEXT_GAME_ROUND') {
      if (fullState.phase !== 'ROUND_RESULT') return { ok: false, reason: 'Not at series round break' };
      return { ok: true };
    }

    return { ok: false, reason: 'Unknown action' };
  },

  applyAction(fullState, seatId, action, ctx) {
    const state = clone(fullState);
    const events = [];
    const player = state.players[seatId];

    if (action.type === 'PROGRAM_QUEUE') {
      player.queue = [...action.payload.queue];
      player.needsProgramming = false;
      state.pendingSeatIds = state.pendingSeatIds.filter((id) => id !== seatId);
      events.push({ type: 'QUEUE_LOCKED', seatId, len: player.queue.length });

      if (state.pendingSeatIds.length === 0) {
        flipNextTurnOrRequestRefill(state, events);
      } else if (state.pendingSeatIds.length === 1) {
        state.currentTurnSeatId = state.pendingSeatIds[0];
      }
      return { state, events };
    }

    if (action.type === 'MAKE_MOVE') {
      const { pieceId, toR, toC } = action.payload;
      const nr = Number(toR);
      const nc = Number(toC);
      const piece = state.pieces.find((p) => p.id === pieceId && p.alive && p.owner === seatId);
      const captured = pieceAt(state.pieces, nr, nc);
      const fromR = piece.r;
      const fromC = piece.c;

      if (captured && captured.owner !== seatId) {
        captured.alive = false;
      }
      piece.r = nr;
      piece.c = nc;

      const moveRec = {
        turn: state.turn,
        seatId,
        seatName: player.name,
        card: player.activeCard,
        pieceId: piece.id,
        pieceKind: piece.kind,
        fromR,
        fromC,
        toR: nr,
        toC: nc,
        capturedKind: captured ? captured.kind : null,
      };
      state.lastMove = moveRec;
      state.moveLog.push(moveRec);
      if (state.moveLog.length > 30) state.moveLog.shift();

      events.push({ type: 'PIECE_MOVED', ...moveRec });
      afterSingleMove(state, seatId, events);
      return { state, events };
    }

    if (action.type === 'NEXT_GAME_ROUND') {
      state.gameNumber += 1;
      // Show rule: Loser of the previous round gets First Player advantage in next round!
      const prevLoser = state.seatOrder.find((id) => id !== state.roundWinner) || state.secondSeatId;
      startNewGameRound(state, prevLoser, events);
      return { state, events };
    }

    return { state, events };
  },

  onPhaseTimeout(fullState, ctx) {
    const state = clone(fullState);
    const rng = ctx.rng;
    const events = [];

    if (state.phase === 'PROGRAM_CARDS') {
      for (const sid of [...state.pendingSeatIds]) {
        state.players[sid].queue = computeAICardQueue(state, sid, rng);
        state.players[sid].needsProgramming = false;
      }
      state.pendingSeatIds = [];
      flipNextTurnOrRequestRefill(state, events);
      return { state, events };
    }

    if (state.phase === 'MOVE_P1' || state.phase === 'MOVE_P2') {
      const sid = state.currentTurnSeatId;
      const aiMv = computeAIMove(state, sid, rng);
      if (aiMv) {
        return GameRules.applyAction(state, sid, aiMv, ctx);
      }
      afterSingleMove(state, sid, events);
      return { state, events };
    }

    if (state.phase === 'ROUND_RESULT') {
      state.gameNumber += 1;
      const prevLoser = state.seatOrder.find((id) => id !== state.roundWinner) || state.secondSeatId;
      startNewGameRound(state, prevLoser, events);
      return { state, events };
    }

    return null;
  },

  getPhaseTimer(fullState) {
    if (!fullState || fullState.phase === 'FINISHED') return null;
    const fast = Boolean(fullState.options?.fastTimers);
    if (fullState.phase === 'PROGRAM_CARDS') {
      return { phaseKey: `g${fullState.gameNumber}-t${fullState.turn}-prog`, durationMs: fast ? 40000 : 90000 };
    }
    if (fullState.phase === 'MOVE_P1' || fullState.phase === 'MOVE_P2') {
      return { phaseKey: `g${fullState.gameNumber}-t${fullState.turn}-${fullState.phase}`, durationMs: fast ? 35000 : 90000 };
    }
    if (fullState.phase === 'ROUND_RESULT') {
      return { phaseKey: `g${fullState.gameNumber}-result`, durationMs: fast ? 7000 : 12000 };
    }
    return null;
  },

  computeBotAction(fullState, botSeatId, ctx) {
    if (!fullState || !fullState.players[botSeatId]) return null;

    if (fullState.phase === 'PROGRAM_CARDS' && fullState.pendingSeatIds.includes(botSeatId)) {
      return {
        type: 'PROGRAM_QUEUE',
        payload: { queue: computeAICardQueue(fullState, botSeatId, ctx.rng) },
      };
    }

    if (
      (fullState.phase === 'MOVE_P1' || fullState.phase === 'MOVE_P2') &&
      fullState.currentTurnSeatId === botSeatId
    ) {
      return computeAIMove(fullState, botSeatId, ctx.rng);
    }

    return null;
  },

  /**
   * STRICT SECRET PROJECTION:
   * - Opponent's face-down `queue` is STRICTLY STRIPPED (set to `null`)!
   * - Only exposes `queueRemainingCount`, public `activeCard` (current turn), and `usedCards` (already revealed).
   */
  projectState(fullState, viewerSeatId) {
    const projectedPlayers = {};
    for (const sid of fullState.seatOrder) {
      const p = fullState.players[sid];
      const isViewer = sid === viewerSeatId;
      projectedPlayers[sid] = {
        seatId: p.seatId,
        name: p.name,
        avatar: p.avatar,
        isBot: p.isBot,
        side: p.side,
        roundWins: p.roundWins,
        cycle: p.cycle,
        requiredQueueLen: p.requiredQueueLen,
        needsProgramming: p.needsProgramming,
        queueRemainingCount: p.queue.length,
        activeCard: p.activeCard,
        usedCards: [...p.usedCards],
        // Private face-down queue ONLY visible to owner!
        queue: isViewer ? [...p.queue] : null,
      };
    }

    return {
      options: { ...fullState.options },
      gameNumber: fullState.gameNumber,
      turn: fullState.turn,
      phase: fullState.phase,
      seatOrder: [...fullState.seatOrder],
      firstSeatId: fullState.firstSeatId,
      secondSeatId: fullState.secondSeatId,
      players: projectedPlayers,
      pieces: clone(fullState.pieces),
      lastMove: fullState.lastMove ? clone(fullState.lastMove) : null,
      moveLog: clone(fullState.moveLog.slice(-10)),
      roundWinner: fullState.roundWinner,
      winReason: fullState.winReason,
      winnerSeatIds: [...(fullState.winnerSeatIds || [])],
      pendingSeatIds: [...fullState.pendingSeatIds],
      currentTurnSeatId: fullState.currentTurnSeatId,
    };
  },

  getResult(fullState) {
    if (!fullState || fullState.phase !== 'FINISHED') return null;
    const winners = fullState.winnerSeatIds || [];
    const winP = fullState.players[winners[0]];
    const sorted = fullState.seatOrder
      .map((id) => fullState.players[id])
      .sort((a, b) => b.roundWins - a.roundWins);

    const reasonZh = fullState.winReason === 'KING_INVASION' ? '大王御驾亲征直入敌宫' : '精准斩首捕获敌方大王';
    const reasonEn = fullState.winReason === 'KING_INVASION' ? 'King Palace Invasion' : 'Enemy King Capture';

    return {
      winnerSeatIds: winners,
      rankings: sorted.map((p) => ({
        seatId: p.seatId,
        score: p.roundWins,
        label:
          fullState.options.bestOf > 1
            ? `${p.roundWins} / ${Math.ceil(fullState.options.bestOf / 2)} Wins`
            : winners.includes(p.seatId)
            ? `♛ ${reasonEn}`
            : 'Defeated',
      })),
      summary: {
        zh: `总决赛第一战落幕！${winP?.name || ''} 以「${reasonZh}」在第 ${fullState.turn} 回合夺得卡牌将棋胜利！`,
        en: `Grand Finale Match 1 Concluded! ${winP?.name || ''} claims victory via ${reasonEn} on Turn ${fullState.turn}!`,
      },
    };
  },
};
