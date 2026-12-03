/**
 * HIT, STAY (要牌或停牌 / 힛, 스테이) — Pure Deterministic Semifinal Rules & Bluff AI
 * Day 6 Main Match (EP 12–13 Semifinal) · The Devil's Plan Season 3: Dead Again
 *
 * Pure ES module: zero DOM dependencies, deterministic via ctx.rng.
 */

export const QUICK_MAX_ROUNDS = 15;
export const LIMIT_DIE_FACES = [5, 6, 7, 8, 9, 10, 11, 12];

/**
 * Exact 35-card weighted deck from Ep 12–13:
 * 7×1, 6×2, 5×3, 4×4, 3×5, 2×6, 1×7, -1×7  (sum = 35 cards!)
 */
export const DECK_COMPOSITION = [
  { value: 7, count: 1 },
  { value: 6, count: 2 },
  { value: 5, count: 3 },
  { value: 4, count: 4 },
  { value: 3, count: 5 },
  { value: 2, count: 6 },
  { value: 1, count: 7 },
  { value: -1, count: 7 },
];

export function buildWeightedDeck() {
  const deck = [];
  let seq = 0;
  for (const { value, count } of DECK_COMPOSITION) {
    for (let i = 0; i < count; i++) {
      deck.push({ id: `c-${seq++}`, value, faceUp: false });
    }
  }
  return deck;
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

export function handSum(hand) {
  return (hand || []).reduce((acc, c) => acc + c.value, 0);
}

function getClockwiseOrder(seatOrder, startIdx) {
  const n = seatOrder.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(seatOrder[(startIdx + i) % n]);
  }
  return out;
}

function getAliveSeats(state) {
  return state.seatOrder.filter((sid) => !state.players[sid].eliminated && state.players[sid].chips > 0);
}

function getActiveContenders(state) {
  return state.seatOrder.filter((sid) => !state.players[sid].eliminated && !state.players[sid].folded);
}

function distributePot(state, winnerIds, reason) {
  const s = cloneState(state);
  const pot = s.pot;
  const order = getClockwiseOrder(s.seatOrder, s.dealerIdx);
  const orderedWinners = order.filter((sid) => winnerIds.includes(sid));
  const count = Math.max(1, orderedWinners.length);
  const baseShare = Math.floor(pot / count);
  let rem = pot % count;

  const payouts = {};
  for (const sid of orderedWinners) {
    const gain = baseShare + (rem > 0 ? 1 : 0);
    if (rem > 0) rem -= 1;
    s.players[sid].chips += gain;
    payouts[sid] = gain;
  }

  // Eliminate any player whose chip stack hit 0
  const newlyEliminated = [];
  for (const sid of s.seatOrder) {
    const pl = s.players[sid];
    if (!pl.eliminated && pl.chips <= 0) {
      pl.eliminated = true;
      newlyEliminated.push(sid);
    }
  }

  const remainingAlive = s.seatOrder.filter((sid) => !s.players[sid].eliminated);
  const matchWillEnd =
    remainingAlive.length <= 1 ||
    (s.matchFormat === 'quick15' && s.round >= QUICK_MAX_ROUNDS);

  const contenderBreakdown = {};
  for (const sid of s.seatOrder) {
    const pl = s.players[sid];
    if (pl.eliminated && !newlyEliminated.includes(sid) && pl.hand.length === 0) continue;
    const sum = handSum(pl.hand);
    contenderBreakdown[sid] = {
      seatId: sid,
      folded: pl.folded,
      hand: pl.hand.slice(),
      sum,
      busted: !pl.folded && sum > s.limitNumber,
      payout: payouts[sid] || 0,
      chipsAfter: pl.chips,
      eliminatedNow: newlyEliminated.includes(sid),
    };
  }

  s.pot = 0;
  s.phase = 'showdown';
  s.currentTurnSeatId = null;
  s.pendingSeatIds = s.seatOrder.filter((sid) => !s.players[sid].eliminated || newlyEliminated.includes(sid));
  if (s.pendingSeatIds.length === 0) s.pendingSeatIds = s.seatOrder.slice();
  s.roundResult = {
    round: s.round,
    limitNumber: s.limitNumber,
    potAwarded: pot,
    reason, // 'showdown' | 'uncontested' | 'all_bust_split'
    winnerSeatIds: orderedWinners,
    payouts,
    newlyEliminated,
    matchWillEnd,
    breakdown: contenderBreakdown,
  };
  return s;
}

function resolveShowdown(state) {
  const s = cloneState(state);
  const contenders = getActiveContenders(s);
  // Flip all active contenders' hole cards face-up!
  for (const sid of contenders) {
    for (const c of s.players[sid].hand) c.faceUp = true;
  }

  const valid = contenders
    .map((sid) => ({ sid, sum: handSum(s.players[sid].hand) }))
    .filter((x) => x.sum <= s.limitNumber);

  if (valid.length === 0) {
    // All contenders busted -> split pot back evenly among showdown contenders
    return distributePot(s, contenders, 'all_bust_split');
  }

  const bestSum = Math.max(...valid.map((x) => x.sum));
  const winners = valid.filter((x) => x.sum === bestSum).map((x) => x.sid);
  return distributePot(s, winners, 'showdown');
}

function startHitStayPhase(state) {
  const s = cloneState(state);
  const contenders = getActiveContenders(s);
  if (contenders.length <= 1) {
    return distributePot(s, contenders, 'uncontested');
  }
  if (s.deck.length === 0) {
    return startBettingStreet(s, 'bet_2');
  }

  for (const sid of s.seatOrder) {
    s.players[sid].stayed = s.players[sid].folded || s.players[sid].eliminated;
  }

  const order = getClockwiseOrder(s.seatOrder, s.dealerIdx);
  const firstActor = order.find((sid) => !s.players[sid].eliminated && !s.players[sid].folded && !s.players[sid].stayed);
  s.phase = 'hit_stay';
  s.currentTurnSeatId = firstActor || null;
  s.pendingSeatIds = firstActor ? [firstActor] : [];
  return s;
}

function startBettingStreet(state, streetPhase) {
  const s = cloneState(state);
  const contenders = getActiveContenders(s);
  if (contenders.length <= 1) {
    return distributePot(s, contenders, 'uncontested');
  }

  // Exact show rule: cap street bets by shortest active contender's remaining chips!
  const streetCap = Math.min(...contenders.map((sid) => s.players[sid].chips));
  s.streetCap = streetCap;
  s.currentStreetBet = 0;
  s.raisesThisStreet = 0;
  for (const sid of s.seatOrder) {
    s.players[sid].streetBet = 0;
    s.players[sid].actedThisStreet = false;
  }

  // If shortest active contender is already all-in (0 chips), skip betting street cleanly
  if (streetCap <= 0) {
    return streetPhase === 'bet_1' ? startHitStayPhase(s) : resolveShowdown(s);
  }

  const order = getClockwiseOrder(s.seatOrder, s.dealerIdx);
  const firstActor = order.find((sid) => !s.players[sid].eliminated && !s.players[sid].folded);
  s.phase = streetPhase;
  s.currentTurnSeatId = firstActor || null;
  s.pendingSeatIds = firstActor ? [firstActor] : [];
  return s;
}

function advanceBettingTurn(state, afterSeatId) {
  const s = cloneState(state);
  const contenders = getActiveContenders(s);
  if (contenders.length <= 1) {
    return distributePot(s, contenders, 'uncontested');
  }

  const n = s.seatOrder.length;
  const startIdx = (s.seatOrder.indexOf(afterSeatId) + 1) % n;
  for (let i = 0; i < n; i++) {
    const sid = s.seatOrder[(startIdx + i) % n];
    const pl = s.players[sid];
    if (pl.eliminated || pl.folded) continue;
    const needsToAct = !pl.actedThisStreet || pl.streetBet < s.currentStreetBet;
    if (needsToAct) {
      s.currentTurnSeatId = sid;
      s.pendingSeatIds = [sid];
      return s;
    }
  }

  // Street complete!
  return s.phase === 'bet_1' ? startHitStayPhase(s) : resolveShowdown(s);
}

function advanceHitStayTurn(state, afterSeatId) {
  const s = cloneState(state);
  if (s.deck.length === 0) {
    return startBettingStreet(s, 'bet_2');
  }
  const n = s.seatOrder.length;
  const startIdx = (s.seatOrder.indexOf(afterSeatId) + 1) % n;
  for (let i = 0; i < n; i++) {
    const sid = s.seatOrder[(startIdx + i) % n];
    const pl = s.players[sid];
    if (pl.eliminated || pl.folded || pl.stayed) continue;
    s.currentTurnSeatId = sid;
    s.pendingSeatIds = [sid];
    return s;
  }

  // Everyone stayed -> Betting Round 2!
  return startBettingStreet(s, 'bet_2');
}

function dealNewRound(state, rng) {
  const s = cloneState(state);
  const deck = shuffle(buildWeightedDeck(), rng);
  const ante = 1 + Math.floor((s.round - 1) / 10);
  const limitNumber = LIMIT_DIE_FACES[Math.floor(rng() * LIMIT_DIE_FACES.length)];

  s.ante = ante;
  s.limitNumber = limitNumber;
  s.pot = 0;
  s.streetCap = 0;
  s.currentStreetBet = 0;
  s.raisesThisStreet = 0;
  s.roundResult = null;
  s.actionLog = [];

  const alive = getAliveSeats(s);
  for (const sid of s.seatOrder) {
    const pl = s.players[sid];
    pl.hand = [];
    pl.folded = pl.eliminated;
    pl.stayed = pl.eliminated;
    pl.streetBet = 0;
    pl.roundBet = 0;
    pl.actedThisStreet = false;
    pl.lastAction = null;
  }

  // Collect ante & deal 3 face-down cards to each alive seat
  for (const sid of alive) {
    const pl = s.players[sid];
    const paid = Math.min(ante, pl.chips);
    pl.chips -= paid;
    pl.roundBet = paid;
    s.pot += paid;
    pl.hand = [deck.pop(), deck.pop(), deck.pop()];
  }

  s.deck = deck;
  s.phase = 'choose_reveal';
  s.currentTurnSeatId = null;
  s.pendingSeatIds = alive.slice();
  return s;
}

/**
 * Bluff-capable strategic Semifinal AI.
 */
function decideBotAction(fullState, botSeatId, ctx) {
  const rng = ctx?.rng || Math.random;
  const pl = fullState.players[botSeatId];
  if (!pl) return null;

  if (fullState.phase === 'choose_reveal' && fullState.pendingSeatIds.includes(botSeatId)) {
    // Prefer revealing a medium positive card, hiding -1 lifesavers & extreme 6/7 bombs!
    let bestIdx = 0;
    let bestScore = -999;
    pl.hand.forEach((c, idx) => {
      let sc = 0;
      if (c.value === -1) sc = -4; // hide -1 so opponents misread our bust/sum!
      else if (c.value >= 2 && c.value <= 4) sc = 5;
      else sc = 1;
      sc += rng() * 1.5;
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = idx;
      }
    });
    return { type: 'REVEAL_CARD', payload: { cardIndex: bestIdx } };
  }

  if (
    (fullState.phase === 'bet_1' || fullState.phase === 'bet_2') &&
    fullState.currentTurnSeatId === botSeatId
  ) {
    const mySum = handSum(pl.hand);
    const limit = fullState.limitNumber;
    const busted = mySum > limit;
    const diff = limit - mySum; // 0 is perfect!
    const toCall = Math.max(0, fullState.currentStreetBet - pl.streetBet);
    const maxRaiseBy = Math.max(0, fullState.streetCap - fullState.currentStreetBet);
    const canRaise = maxRaiseBy >= 1 && fullState.raisesThisStreet < 3;

    // Evaluate hand strength
    if (!busted) {
      // Strong hand (exact Limit or Limit - 1)
      if (diff <= 1) {
        if (canRaise && rng() < 0.62) {
          const raiseBy = Math.min(maxRaiseBy, Math.max(1, Math.min(4, Math.ceil(maxRaiseBy * 0.4))));
          return { type: 'RAISE', payload: { raiseBy } };
        }
        return { type: 'CALL', payload: {} };
      }
      // Decent hand (Limit - 2 or Limit - 3, or bet_1 with room to HIT)
      if (diff <= 3 || fullState.phase === 'bet_1') {
        if (canRaise && toCall === 0 && rng() < 0.25) {
          return { type: 'RAISE', payload: { raiseBy: Math.min(maxRaiseBy, 2) } };
        }
        if (toCall <= Math.max(4, Math.floor(pl.chips * 0.35))) {
          return { type: 'CALL', payload: {} };
        }
        return rng() < 0.55 ? { type: 'CALL', payload: {} } : { type: 'FOLD', payload: {} };
      }
      // Weak non-busted hand in bet_2
      if (toCall === 0) return { type: 'CALL', payload: {} };
      if (toCall <= 2 && rng() < 0.55) return { type: 'CALL', payload: {} };
      return { type: 'FOLD', payload: {} };
    }

    // Busted hand! In bet_1 (can still fish for -1) or bold bluff in bet_2!
    if (fullState.phase === 'bet_1' && mySum <= limit + 2) {
      if (toCall <= 2) return { type: 'CALL', payload: {} };
      return rng() < 0.35 ? { type: 'CALL', payload: {} } : { type: 'FOLD', payload: {} };
    }

    // Dramatic busted-hand bluff!
    if (canRaise && toCall === 0 && rng() < 0.22) {
      const bluffRaise = Math.min(maxRaiseBy, Math.max(2, Math.min(5, Math.ceil(maxRaiseBy * 0.45))));
      return { type: 'RAISE', payload: { raiseBy: bluffRaise } };
    }
    if (toCall === 0) return { type: 'CALL', payload: {} };
    if (toCall <= 2 && rng() < 0.2) return { type: 'CALL', payload: {} };
    return { type: 'FOLD', payload: {} };
  }

  if (fullState.phase === 'hit_stay' && fullState.currentTurnSeatId === botSeatId) {
    const mySum = handSum(pl.hand);
    const limit = fullState.limitNumber;
    const gap = limit - mySum;

    if (fullState.deck.length === 0) return { type: 'STAY', payload: {} };

    // If busted by 1 or 2, occasionally fish for one of the seven -1 lifesavers!
    if (gap < 0) {
      if (gap >= -1 && pl.hand.length <= 4 && rng() < 0.35) {
        return { type: 'HIT', payload: {} };
      }
      // Otherwise STAY while busted to bluff in Betting Round 2!
      return { type: 'STAY', payload: {} };
    }

    if (gap === 0) return { type: 'STAY', payload: {} };
    if (gap === 1) return rng() < 0.12 ? { type: 'HIT', payload: {} } : { type: 'STAY', payload: {} };
    if (gap === 2) return rng() < 0.48 ? { type: 'HIT', payload: {} } : { type: 'STAY', payload: {} };
    // Gap >= 3: high probability a draw improves hand without busting (avg card in 35-card deck is ~2.0!)
    return { type: 'HIT', payload: {} };
  }

  if (fullState.phase === 'showdown' && fullState.pendingSeatIds.includes(botSeatId)) {
    return { type: 'NEXT_ROUND', payload: {} };
  }

  return null;
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx?.rng || Math.random;
    const opts = ctx?.options || {};
    const matchFormat = opts.matchFormat === 'survival' ? 'survival' : 'quick15';
    const startingChips = Math.max(15, Math.min(60, Number(opts.startingChips) || 35));
    const turnTimerSec = opts.turnTimer === '0' ? 0 : Number(opts.turnTimer) || 45;

    const seatOrder = seats.map((s) => s.seatId);
    const players = {};
    seats.forEach((s) => {
      players[s.seatId] = {
        seatId: s.seatId,
        name: s.name,
        avatar: s.avatar || '◆',
        isBot: Boolean(s.isBot),
        chips: startingChips,
        eliminated: false,
        hand: [],
        folded: false,
        stayed: false,
        streetBet: 0,
        roundBet: 0,
        actedThisStreet: false,
        lastAction: null,
      };
    });

    const base = {
      phase: 'choose_reveal', // 'choose_reveal' | 'bet_1' | 'hit_stay' | 'bet_2' | 'showdown' | 'ended'
      round: 1,
      matchFormat,
      maxRounds: matchFormat === 'quick15' ? QUICK_MAX_ROUNDS : null,
      startingChips,
      turnTimerSec,
      seatOrder,
      dealerIdx: Math.floor(rng() * seatOrder.length),
      players,
      ante: 1,
      limitNumber: 9,
      pot: 0,
      streetCap: 0,
      currentStreetBet: 0,
      raisesThisStreet: 0,
      deck: [],
      currentTurnSeatId: null,
      pendingSeatIds: [],
      actionLog: [],
      roundResult: null,
    };

    return dealNewRound(base, rng);
  },

  validateAction(fullState, seatId, action) {
    if (!fullState || !action || !action.type) return { ok: false, reason: 'Invalid action' };
    const pl = fullState.players[seatId];
    if (!pl) return { ok: false, reason: 'Unknown seat' };

    if (action.type === 'REVEAL_CARD') {
      if (fullState.phase !== 'choose_reveal') return { ok: false, reason: 'Not in card reveal step' };
      if (!fullState.pendingSeatIds.includes(seatId)) return { ok: false, reason: 'Already revealed a card' };
      const idx = Number(action.payload?.cardIndex);
      if (![0, 1, 2].includes(idx) || !pl.hand[idx]) return { ok: false, reason: 'Invalid card index' };
      return { ok: true };
    }

    if (action.type === 'CALL' || action.type === 'FOLD' || action.type === 'RAISE') {
      if (fullState.phase !== 'bet_1' && fullState.phase !== 'bet_2') {
        return { ok: false, reason: 'Not in betting phase' };
      }
      if (fullState.currentTurnSeatId !== seatId) return { ok: false, reason: 'Not your turn' };
      if (action.type === 'RAISE') {
        const raiseBy = Math.trunc(Number(action.payload?.raiseBy));
        if (!Number.isFinite(raiseBy) || raiseBy < 1) return { ok: false, reason: 'Raise must be ≥ 1 chip' };
        const newStreetBet = fullState.currentStreetBet + raiseBy;
        if (newStreetBet > fullState.streetCap) {
          return {
            ok: false,
            reason: `Exceeds shortest-stack cap (max street bet: ${fullState.streetCap} chips)`,
          };
        }
        const needed = newStreetBet - pl.streetBet;
        if (needed > pl.chips) return { ok: false, reason: 'Not enough chips' };
      }
      return { ok: true };
    }

    if (action.type === 'HIT' || action.type === 'STAY') {
      if (fullState.phase !== 'hit_stay') return { ok: false, reason: 'Not in HIT/STAY phase' };
      if (fullState.currentTurnSeatId !== seatId) return { ok: false, reason: 'Not your turn' };
      if (action.type === 'HIT' && fullState.deck.length === 0) {
        return { ok: false, reason: 'Deck is empty — must STAY' };
      }
      return { ok: true };
    }

    if (action.type === 'NEXT_ROUND') {
      if (fullState.phase !== 'showdown') return { ok: false, reason: 'Not in showdown phase' };
      if (!fullState.pendingSeatIds.includes(seatId)) return { ok: false, reason: 'Already ready' };
      return { ok: true };
    }

    return { ok: false, reason: `Unknown action: ${action.type}` };
  },

  applyAction(fullState, seatId, action, ctx) {
    const rng = ctx?.rng || Math.random;

    if (action.type === 'REVEAL_CARD') {
      const next = cloneState(fullState);
      const idx = Number(action.payload.cardIndex);
      next.players[seatId].hand[idx].faceUp = true;
      next.pendingSeatIds = next.pendingSeatIds.filter((id) => id !== seatId);
      if (next.pendingSeatIds.length === 0) {
        return {
          state: startBettingStreet(next, 'bet_1'),
          events: [{ type: 'BETTING_START', street: 1 }],
        };
      }
      return { state: next, events: [{ type: 'CARD_REVEALED', seatId }] };
    }

    if (action.type === 'FOLD') {
      const next = cloneState(fullState);
      const pl = next.players[seatId];
      pl.folded = true;
      pl.actedThisStreet = true;
      pl.lastAction = { type: 'FOLD' };
      next.actionLog.push({ seq: next.actionLog.length + 1, seatId, type: 'FOLD' });
      return {
        state: advanceBettingTurn(next, seatId),
        events: [{ type: 'PLAYER_FOLD', seatId }],
      };
    }

    if (action.type === 'CALL') {
      const next = cloneState(fullState);
      const pl = next.players[seatId];
      const toCall = Math.min(Math.max(0, next.currentStreetBet - pl.streetBet), pl.chips);
      pl.chips -= toCall;
      pl.streetBet += toCall;
      pl.roundBet += toCall;
      next.pot += toCall;
      pl.actedThisStreet = true;
      const labelType = toCall === 0 ? 'CHECK' : 'CALL';
      pl.lastAction = { type: labelType, amount: toCall };
      next.actionLog.push({ seq: next.actionLog.length + 1, seatId, type: labelType, amount: toCall });
      return {
        state: advanceBettingTurn(next, seatId),
        events: [{ type: labelType, seatId, amount: toCall }],
      };
    }

    if (action.type === 'RAISE') {
      const next = cloneState(fullState);
      const pl = next.players[seatId];
      const raiseBy = Math.trunc(Number(action.payload.raiseBy));
      const newStreetBet = next.currentStreetBet + raiseBy;
      const needed = newStreetBet - pl.streetBet;
      pl.chips -= needed;
      pl.streetBet = newStreetBet;
      pl.roundBet += needed;
      next.pot += needed;
      next.currentStreetBet = newStreetBet;
      next.raisesThisStreet += 1;

      for (const sid of next.seatOrder) {
        if (sid !== seatId && !next.players[sid].folded && !next.players[sid].eliminated) {
          next.players[sid].actedThisStreet = false;
        }
      }
      pl.actedThisStreet = true;
      pl.lastAction = { type: 'RAISE', amount: newStreetBet, raiseBy };
      next.actionLog.push({ seq: next.actionLog.length + 1, seatId, type: 'RAISE', amount: newStreetBet, raiseBy });
      return {
        state: advanceBettingTurn(next, seatId),
        events: [{ type: 'RAISE', seatId, amount: newStreetBet }],
      };
    }

    if (action.type === 'HIT') {
      const next = cloneState(fullState);
      const pl = next.players[seatId];
      const drawn = next.deck.pop();
      drawn.faceUp = true;
      pl.hand.push(drawn);
      pl.lastAction = { type: 'HIT', cardValue: drawn.value };
      next.actionLog.push({ seq: next.actionLog.length + 1, seatId, type: 'HIT', cardValue: drawn.value });
      return {
        state: advanceHitStayTurn(next, seatId),
        events: [{ type: 'HIT', seatId, cardValue: drawn.value }],
      };
    }

    if (action.type === 'STAY') {
      const next = cloneState(fullState);
      const pl = next.players[seatId];
      pl.stayed = true;
      pl.lastAction = { type: 'STAY' };
      next.actionLog.push({ seq: next.actionLog.length + 1, seatId, type: 'STAY' });
      return {
        state: advanceHitStayTurn(next, seatId),
        events: [{ type: 'STAY', seatId }],
      };
    }

    if (action.type === 'NEXT_ROUND') {
      const next = cloneState(fullState);
      next.pendingSeatIds = next.pendingSeatIds.filter((id) => id !== seatId);
      if (next.pendingSeatIds.length > 0) {
        return { state: next, events: [{ type: 'READY_NEXT', seatId }] };
      }

      if (next.roundResult?.matchWillEnd) {
        next.phase = 'ended';
        next.currentTurnSeatId = null;
        return { state: next, events: [{ type: 'MATCH_ENDED' }] };
      }

      // Advance round and rotate dealer clockwise to next alive seat
      next.round += 1;
      const n = next.seatOrder.length;
      for (let i = 1; i <= n; i++) {
        const idx = (next.dealerIdx + i) % n;
        if (!next.players[next.seatOrder[idx]].eliminated) {
          next.dealerIdx = idx;
          break;
        }
      }
      return {
        state: dealNewRound(next, rng),
        events: [{ type: 'ROUND_DEALT', round: next.round }],
      };
    }

    return { state: fullState };
  },

  onPhaseTimeout(fullState, ctx) {
    const rng = ctx?.rng || Math.random;
    if (fullState.phase === 'choose_reveal') {
      let s = cloneState(fullState);
      for (const sid of s.pendingSeatIds.slice()) {
        s = GameRules.applyAction(s, sid, { type: 'REVEAL_CARD', payload: { cardIndex: 0 } }, ctx).state;
      }
      return { state: s, events: [{ type: 'REVEAL_TIMEOUT' }] };
    }
    if (fullState.phase === 'bet_1' || fullState.phase === 'bet_2') {
      const sid = fullState.currentTurnSeatId;
      const pl = fullState.players[sid];
      const toCall = fullState.currentStreetBet - pl.streetBet;
      const act = toCall === 0 ? { type: 'CALL', payload: {} } : { type: 'FOLD', payload: {} };
      return GameRules.applyAction(fullState, sid, act, ctx);
    }
    if (fullState.phase === 'hit_stay') {
      return GameRules.applyAction(fullState, fullState.currentTurnSeatId, { type: 'STAY', payload: {} }, ctx);
    }
    if (fullState.phase === 'showdown') {
      const next = cloneState(fullState);
      next.pendingSeatIds = [];
      if (next.roundResult?.matchWillEnd) {
        next.phase = 'ended';
        return { state: next, events: [{ type: 'MATCH_ENDED' }] };
      }
      next.round += 1;
      const n = next.seatOrder.length;
      for (let i = 1; i <= n; i++) {
        const idx = (next.dealerIdx + i) % n;
        if (!next.players[next.seatOrder[idx]].eliminated) {
          next.dealerIdx = idx;
          break;
        }
      }
      return { state: dealNewRound(next, rng), events: [{ type: 'ROUND_DEALT', round: next.round }] };
    }
    return null;
  },

  getPhaseTimer(fullState) {
    if (fullState.turnTimerSec <= 0) return null;
    if (fullState.phase === 'choose_reveal') {
      return { phaseKey: `rev-r${fullState.round}`, durationMs: 30000 };
    }
    if (fullState.phase === 'bet_1' || fullState.phase === 'bet_2' || fullState.phase === 'hit_stay') {
      return {
        phaseKey: `${fullState.phase}-r${fullState.round}-${fullState.currentTurnSeatId}-${fullState.actionLog.length}`,
        durationMs: fullState.turnTimerSec * 1000,
      };
    }
    if (fullState.phase === 'showdown') {
      return { phaseKey: `sd-r${fullState.round}`, durationMs: 35000 };
    }
    return null;
  },

  /**
   * STRICT SECRET PROJECTION:
   * - Strips deck order (only deckRemaining count exposed).
   * - Strips other players' face-down hole cards (`{ id, hidden: true, faceUp: false }`) until showdown/ended!
   * - Exposes viewer's own hole cards & exact sum to viewer only.
   */
  projectState(fullState, viewerSeatId) {
    const isShowdown = fullState.phase === 'showdown' || fullState.phase === 'ended';

    const playersView = fullState.seatOrder.map((sid, idx) => {
      const pl = fullState.players[sid];
      const isMe = sid === viewerSeatId;
      const visibleHand = pl.hand.map((c) => {
        if (c.faceUp || isMe) {
          return { id: c.id, value: c.value, faceUp: c.faceUp, hidden: false };
        }
        return { id: c.id, value: null, faceUp: false, hidden: true };
      });
      const publicSum = pl.hand.filter((c) => c.faceUp).reduce((acc, c) => acc + c.value, 0);
      const exactSum = isMe || (isShowdown && !pl.folded && !pl.eliminated) ? handSum(pl.hand) : null;

      return {
        seatId: sid,
        name: pl.name,
        avatar: pl.avatar,
        isBot: pl.isBot,
        chips: pl.chips,
        eliminated: pl.eliminated,
        folded: pl.folded,
        stayed: pl.stayed,
        streetBet: pl.streetBet,
        roundBet: pl.roundBet,
        lastAction: pl.lastAction,
        isDealer: idx === fullState.dealerIdx,
        isCurrentTurn: fullState.currentTurnSeatId === sid,
        isPending: fullState.pendingSeatIds.includes(sid),
        hand: visibleHand,
        publicSum,
        exactSum,
        isBustedVisible: exactSum !== null ? exactSum > fullState.limitNumber : false,
      };
    });

    const viewer = viewerSeatId ? fullState.players[viewerSeatId] : null;
    const toCall = viewer ? Math.max(0, fullState.currentStreetBet - viewer.streetBet) : 0;
    const maxRaiseBy = viewer
      ? Math.max(0, Math.min(fullState.streetCap - fullState.currentStreetBet, viewer.chips - toCall))
      : 0;

    return {
      phase: fullState.phase,
      round: fullState.round,
      matchFormat: fullState.matchFormat,
      maxRounds: fullState.maxRounds,
      ante: fullState.ante,
      limitNumber: fullState.limitNumber,
      pot: fullState.pot,
      streetCap: fullState.streetCap,
      currentStreetBet: fullState.currentStreetBet,
      deckRemaining: fullState.deck.length,
      dealerSeatId: fullState.seatOrder[fullState.dealerIdx],
      currentTurnSeatId: fullState.currentTurnSeatId,
      pendingSeatIds: fullState.pendingSeatIds.slice(),
      players: playersView,
      mySeatId: viewerSeatId,
      myToCall: toCall,
      myMaxRaiseBy: maxRaiseBy,
      actionLog: fullState.actionLog.slice(-10),
      roundResult: isShowdown ? fullState.roundResult : null,
    };
  },

  computeBotAction(fullState, botSeatId, ctx) {
    return decideBotAction(fullState, botSeatId, ctx);
  },

  getResult(fullState) {
    if (fullState.phase !== 'ended') return null;
    const ranked = fullState.seatOrder
      .map((sid) => fullState.players[sid])
      .slice()
      .sort((a, b) => b.chips - a.chips || Number(a.eliminated) - Number(b.eliminated));

    const topChips = ranked[0]?.chips ?? 0;
    const winnerSeatIds = ranked.filter((p) => p.chips === topChips).map((p) => p.seatId);

    return {
      winnerSeatIds,
      rankings: ranked.map((p, idx) => ({
        seatId: p.seatId,
        score: p.chips,
        label: p.eliminated
          ? `0 Chips · ✕`
          : `${p.chips} Chips${idx === 0 ? ' · ★ FINALIST' : ''}`,
      })),
      summary: {
        zh: `Day 6 半决赛「要牌或停牌」终局！冠军以 ${topChips} 枚筹码直通 Day 7 总决赛！`,
        en: `Day 6 Semifinal HIT, STAY concludes! Champion advances to the Grand Finale with ${topChips} chips!`,
      },
    };
  },
};
