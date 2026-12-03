/**
 * Prison Match 6: Gradation (渐变色阶 / 그라데이션, Day 6 PM6 Semifinal, Ep 13)
 * Pure deterministic state machine, strict zero-slot-leak secret projection,
 * 1v1 + 3-Player Ep 13 Round-Robin support, and probability-inferring shade-deduction AI.
 *
 * Exact Show Rules:
 * - 7 symmetrically shaded monochrome boxes (left -> right):
 *   Shades: [1 (Obsidian), 2 (Charcoal), 3 (Silver), 4 (White), 3 (Silver), 2 (Charcoal), 1 (Obsidian)].
 * - 20 cubes (0..9 x2). Each duelist secretly packs 1 cube per box satisfying:
 *   1) Each digit 0..9 used at most 2 times.
 *   2) Monotonic non-decreasing left -> right: a0 <= a1 <= a2 <= a3 <= a4 <= a5 <= a6.
 *   3) Total sum <= 30.
 * - 7 Duel Rounds: Lead submits 1 box -> Opponent sees ONLY its shade (NEVER slot index or value!)
 *   -> Counter submits 1 box -> Synchronous lid-lift reveal -> Higher number scores +1 & becomes next Lead
 *   (Tie = 0 pts, Lead unchanged).
 * - After Round 7: Higher match score wins! If tied, repack & sudden-death rematch!
 * - In 3-Player Round-Robin mode: 3 full 1v1 matches (P1vP2, P2vP3, P3vP1), ranked by Match Wins -> Net Diff!
 */

export const SHADES = [1, 2, 3, 4, 3, 2, 1];
export const MAX_SUM = 30;

export const PACKING_PRESETS = [
  { key: 'balanced', zh: '均衡梯阶', en: 'Balanced Stair', values: [1, 2, 3, 5, 6, 6, 7] },
  { key: 'trap', zh: '双黑陷阱', en: 'Obsidian Trap', values: [0, 1, 2, 5, 6, 7, 9] },
  { key: 'mid', zh: '中段压制', en: 'Mid-Range Surge', values: [0, 1, 4, 5, 6, 7, 7] },
  { key: 'polar', zh: '极化双王', en: 'Twin-Ace Split', values: [0, 1, 1, 4, 7, 8, 9] },
];

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

export function validatePackingValues(values) {
  if (!Array.isArray(values) || values.length !== 7) {
    return { ok: false, reason: 'Must pack exactly 7 boxes' };
  }
  const counts = Array(10).fill(0);
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const v = Number(values[i]);
    if (!Number.isInteger(v) || v < 0 || v > 9) {
      return { ok: false, reason: 'Each cube must be an integer 0–9' };
    }
    counts[v] += 1;
    if (counts[v] > 2) {
      return { ok: false, reason: `Digit ${v} can be used at most 2 times` };
    }
    if (i > 0 && v < Number(values[i - 1])) {
      return { ok: false, reason: 'Boxes must be non-decreasing left → right (a1 ≤ … ≤ a7)' };
    }
    sum += v;
  }
  if (sum > MAX_SUM) {
    return { ok: false, reason: `Total sum ${sum} exceeds maximum 30` };
  }
  return { ok: true, sum, counts };
}

function createEmptyMatch(pair, matchIndex, rng) {
  const [seatA, seatB] = pair;
  const firstLead = rng() < 0.5 ? seatA : seatB;
  return {
    matchIndex,
    duelists: [seatA, seatB],
    rematchCount: 0,
    roundNumber: 1,
    leadSeatId: firstLead,
    counterSeatId: firstLead === seatA ? seatB : seatA,
    scores: { [seatA]: 0, [seatB]: 0 },
    packed: { [seatA]: null, [seatB]: null }, // null or array of 7 { slotIndex, shade, value, used }
    leadPlay: null, // { seatId, slotIndex, shade, value }
    counterPlay: null, // { seatId, slotIndex, shade, value }
    lastReveal: null,
    roundHistory: [], // { round, leadSeatId, counterSeatId, leadShade, leadValue, counterShade, counterValue, winnerSeatId }
  };
}

function advanceAfterReveal(state, rng, events) {
  const m = state.currentMatch;
  const [seatA, seatB] = m.duelists;

  if (m.roundNumber < 7) {
    m.roundNumber += 1;
    m.leadPlay = null;
    m.counterPlay = null;
    m.lastReveal = null;
    state.phase = 'duel_lead';
    state.currentTurnSeatId = m.leadSeatId;
    state.pendingSeatIds = [m.leadSeatId];
    return;
  }

  // Round 7 finished! Check tie -> sudden-death repack rematch!
  const scA = m.scores[seatA];
  const scB = m.scores[seatB];
  const pA = state.players.find((p) => p.seatId === seatA);
  const pB = state.players.find((p) => p.seatId === seatB);

  if (scA === scB) {
    m.rematchCount += 1;
    m.roundNumber = 1;
    m.scores = { [seatA]: 0, [seatB]: 0 };
    m.packed = { [seatA]: null, [seatB]: null };
    m.leadPlay = null;
    m.counterPlay = null;
    m.lastReveal = null;
    m.roundHistory = [];
    // Flip starting lead on rematch
    const tmp = m.leadSeatId;
    m.leadSeatId = m.counterSeatId;
    m.counterSeatId = tmp;
    state.phase = 'packing';
    state.currentTurnSeatId = seatA;
    state.pendingSeatIds = [seatA, seatB];
    state.history.push({
      type: 'TIE_REMATCH',
      zh: `⚖️ 7 轮平局（${scA}:${scB}）！回收所有数字块，开启加赛重新秘密装盒！`,
      en: `⚖️ Tied ${scA}:${scB} after 7 rounds! Repacking all 7 boxes for Sudden-Death Rematch!`,
      tone: 'normal',
    });
    events.push({ type: 'TIE_REMATCH' });
    return;
  }

  // Match decided!
  const winnerId = scA > scB ? seatA : seatB;
  const loserId = winnerId === seatA ? seatB : seatA;
  const winP = state.players.find((p) => p.seatId === winnerId);
  const loseP = state.players.find((p) => p.seatId === loserId);
  const winSc = m.scores[winnerId];
  const loseSc = m.scores[loserId];

  winP.matchWins += 1;
  winP.roundWins += winSc;
  winP.netDiff += winSc - loseSc;
  loseP.roundWins += loseSc;
  loseP.netDiff += loseSc - winSc;

  state.completedMatches.push({
    matchIndex: m.matchIndex,
    seatA,
    seatB,
    scoreA: scA,
    scoreB: scB,
    winnerSeatId: winnerId,
    finalBoxes: {
      [seatA]: m.packed[seatA],
      [seatB]: m.packed[seatB],
    },
  });

  state.history.push({
    type: 'MATCH_WON',
    zh: `🏆 第 ${m.matchIndex + 1} 场结束：${winP.name} 以 ${winSc}:${loseSc} 击败 ${loseP.name}！`,
    en: `🏆 Match ${m.matchIndex + 1} complete: ${winP.name} defeats ${loseP.name} (${winSc}:${loseSc})!`,
    tone: 'win',
  });

  // Check if more Round-Robin matches remain
  const nextIdx = m.matchIndex + 1;
  if (nextIdx < state.schedule.length) {
    state.currentMatch = createEmptyMatch(state.schedule[nextIdx], nextIdx, rng);
    state.phase = 'packing';
    state.currentTurnSeatId = state.currentMatch.duelists[0];
    state.pendingSeatIds = [...state.currentMatch.duelists];
    const npA = state.players.find((p) => p.seatId === state.currentMatch.duelists[0]);
    const npB = state.players.find((p) => p.seatId === state.currentMatch.duelists[1]);
    state.history.push({
      type: 'NEXT_RR',
      zh: `⚔️ 循环赛第 ${nextIdx + 1}/3 场：${npA.name} vs ${npB.name}！请秘密装盒布阵！`,
      en: `⚔️ Round-Robin Match ${nextIdx + 1}/3: ${npA.name} vs ${npB.name}! Secret packing begins!`,
      tone: 'normal',
    });
    events.push({ type: 'NEXT_RR_MATCH', matchIndex: nextIdx });
    return;
  }

  // All matches finished!
  state.phase = 'ended';
  state.currentTurnSeatId = null;
  state.pendingSeatIds = [];
  events.push({ type: 'MATCH_END' });
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx?.rng || Math.random;
    const opts = ctx?.options || {};
    const fastMode = Boolean(opts.fastMode);

    const players = seats.map((s, idx) => ({
      seatId: s.seatId,
      name: s.name,
      avatar: s.avatar || '◆',
      isBot: Boolean(s.isBot),
      seatIndex: idx,
      matchWins: 0,
      roundWins: 0,
      netDiff: 0,
    }));

    const isRoundRobin = players.length === 3;
    const schedule = isRoundRobin
      ? [
          [players[0].seatId, players[1].seatId],
          [players[1].seatId, players[2].seatId],
          [players[2].seatId, players[0].seatId],
        ]
      : [[players[0].seatId, players[1].seatId]];

    const currentMatch = createEmptyMatch(schedule[0], 0, rng);

    return {
      phase: 'packing', // 'packing' | 'duel_lead' | 'duel_counter' | 'round_reveal' | 'ended'
      isRoundRobin,
      fastMode,
      schedule,
      players,
      currentMatch,
      completedMatches: [],
      currentTurnSeatId: currentMatch.duelists[0],
      pendingSeatIds: [...currentMatch.duelists],
      revealSeq: 0,
      history: [
        {
          type: 'START',
          zh: isRoundRobin
            ? `3 人半决赛循环赛开始（共 3 场）！第 1 场：${players[0].name} vs ${players[1].name}，请秘密装盒（非递减且总和 ≤ 30）！`
            : `1v1《渐变色阶》开战！将 7 颗数字块秘密装入对称渐变盒（左→右非递减且总和 ≤ 30）！`,
          en: isRoundRobin
            ? `3-Player Semifinal Round-Robin (3 matches)! Match 1: ${players[0].name} vs ${players[1].name} — pack 7 boxes secretly (non-decreasing, sum ≤ 30)!`
            : `1v1 Gradation begins! Secretly pack 7 cubes into symmetrical shade boxes (non-decreasing, sum ≤ 30)!`,
          tone: 'normal',
        },
      ],
    };
  },

  validateAction(fullState, seatId, action) {
    if (!action || !action.type) return { ok: false, reason: 'Invalid action' };
    if (fullState.phase === 'ended') return { ok: false, reason: 'Match ended' };

    const m = fullState.currentMatch;
    const { type, payload = {} } = action;

    if (fullState.phase === 'packing') {
      if (type !== 'LOCK_PACKING') return { ok: false, reason: 'Must lock your 7 packed containers' };
      if (!m.duelists.includes(seatId)) return { ok: false, reason: 'Not an active duelist in this match' };
      if (m.packed[seatId]) return { ok: false, reason: 'You already locked your packing' };
      return validatePackingValues(payload.values);
    }

    if (fullState.phase === 'duel_lead') {
      if (type !== 'PLAY_LEAD') return { ok: false, reason: 'Lead player must submit 1 container' };
      if (seatId !== m.leadSeatId) return { ok: false, reason: 'Waiting for Lead player' };
      const idx = Number(payload.slotIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx > 6) return { ok: false, reason: 'Invalid box slot' };
      if (m.packed[seatId][idx].used) return { ok: false, reason: 'Container already used' };
      return { ok: true };
    }

    if (fullState.phase === 'duel_counter') {
      if (type !== 'PLAY_COUNTER') return { ok: false, reason: 'Counter player must submit 1 container' };
      if (seatId !== m.counterSeatId) return { ok: false, reason: 'Waiting for Counter player' };
      const idx = Number(payload.slotIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx > 6) return { ok: false, reason: 'Invalid box slot' };
      if (m.packed[seatId][idx].used) return { ok: false, reason: 'Container already used' };
      return { ok: true };
    }

    if (fullState.phase === 'round_reveal') {
      if (type === 'CONTINUE_ROUND') return { ok: true };
      return { ok: false, reason: 'Lid reveal in progress' };
    }

    return { ok: false, reason: 'Invalid phase' };
  },

  applyAction(fullState, seatId, action, ctx) {
    const state = cloneState(fullState);
    const rng = ctx?.rng || Math.random;
    const events = [];
    const m = state.currentMatch;
    const { type, payload = {} } = action;

    if (type === 'LOCK_PACKING') {
      const vals = payload.values.map(Number);
      m.packed[seatId] = vals.map((v, idx) => ({
        slotIndex: idx,
        shade: SHADES[idx],
        value: v,
        used: false,
      }));
      const p = state.players.find((x) => x.seatId === seatId);
      state.history.push({
        type: 'PACK_LOCKED',
        zh: `🔒 ${p.name} 已完成 7 只渐变盒秘密封箱！`,
        en: `🔒 ${p.name} locked all 7 monochrome containers!`,
        tone: 'normal',
      });
      events.push({ type: 'LOCK_PACKING', seatId });

      const pending = m.duelists.filter((id) => !m.packed[id]);
      if (pending.length === 0) {
        state.phase = 'duel_lead';
        state.currentTurnSeatId = m.leadSeatId;
        state.pendingSeatIds = [m.leadSeatId];
        const leadP = state.players.find((x) => x.seatId === m.leadSeatId);
        state.history.push({
          type: 'DUEL_START',
          zh: `⚔️ 双方布阵完毕！第 1/7 轮由 ${leadP.name} 先手出盒！`,
          en: `⚔️ Both sealed! Round 1/7 begins — ${leadP.name} leads!`,
          tone: 'normal',
        });
      } else {
        state.pendingSeatIds = pending;
        state.currentTurnSeatId = pending[0];
      }
      return { state, events };
    }

    if (type === 'PLAY_LEAD') {
      const idx = Number(payload.slotIndex);
      const box = m.packed[seatId][idx];
      box.used = true;
      m.leadPlay = {
        seatId,
        slotIndex: idx,
        shade: box.shade,
        value: box.value,
      };
      state.phase = 'duel_counter';
      state.currentTurnSeatId = m.counterSeatId;
      state.pendingSeatIds = [m.counterSeatId];

      const leadP = state.players.find((x) => x.seatId === seatId);
      const shadeNamesZh = ['', '深曜黑 (1)', '暗炭灰 (2)', '浅银灰 (3)', '纯皓白 (4)'];
      const shadeNamesEn = ['', 'Obsidian (1)', 'Charcoal (2)', 'Silver (3)', 'Pure White (4)'];
      state.history.push({
        type: 'LEAD_PLAYED',
        zh: `◼️ 第 ${m.roundNumber} 轮：${leadP.name} 推出一只【${shadeNamesZh[box.shade]}】盒！`,
        en: `◼️ R${m.roundNumber}: ${leadP.name} pushed a 【${shadeNamesEn[box.shade]}】 container!`,
        tone: 'normal',
      });
      events.push({ type: 'PLAY_LEAD', shade: box.shade });
      return { state, events };
    }

    if (type === 'PLAY_COUNTER') {
      const idx = Number(payload.slotIndex);
      const box = m.packed[seatId][idx];
      box.used = true;
      m.counterPlay = {
        seatId,
        slotIndex: idx,
        shade: box.shade,
        value: box.value,
      };

      const leadVal = m.leadPlay.value;
      const counterVal = m.counterPlay.value;
      let winnerSeatId = null;
      if (leadVal > counterVal) {
        winnerSeatId = m.leadSeatId;
        m.scores[winnerSeatId] += 1;
      } else if (counterVal > leadVal) {
        winnerSeatId = m.counterSeatId;
        m.scores[winnerSeatId] += 1;
        // Winner takes next lead!
        const prevLead = m.leadSeatId;
        m.leadSeatId = m.counterSeatId;
        m.counterSeatId = prevLead;
      }

      const reveal = {
        round: m.roundNumber,
        leadSeatId: m.leadPlay.seatId,
        counterSeatId: m.counterPlay.seatId,
        leadShade: m.leadPlay.shade,
        leadValue: leadVal,
        counterShade: m.counterPlay.shade,
        counterValue: counterVal,
        winnerSeatId,
      };
      m.lastReveal = reveal;
      m.roundHistory.push(reveal);
      state.revealSeq += 1;
      state.phase = 'round_reveal';
      state.currentTurnSeatId = null;
      state.pendingSeatIds = [];

      const lp = state.players.find((x) => x.seatId === reveal.leadSeatId);
      const cp = state.players.find((x) => x.seatId === reveal.counterSeatId);
      const wp = winnerSeatId ? state.players.find((x) => x.seatId === winnerSeatId) : null;
      state.history.push({
        type: 'REVEAL',
        zh: wp
          ? `✨ 第 ${m.roundNumber} 轮开盒：${lp.name} [${leadVal}] vs ${cp.name} [${counterVal}] → ${wp.name} +1 分并握下轮先手！`
          : `⚖️ 第 ${m.roundNumber} 轮开盒：${lp.name} [${leadVal}] vs ${cp.name} [${counterVal}] → 平局 0 分！`,
        en: wp
          ? `✨ R${m.roundNumber} Reveal: ${lp.name} [${leadVal}] vs ${cp.name} [${counterVal}] → ${wp.name} +1 pt & takes Lead!`
          : `⚖️ R${m.roundNumber} Reveal: ${lp.name} [${leadVal}] vs ${cp.name} [${counterVal}] → Tie (0 pts)!`,
        tone: wp ? 'win' : 'normal',
      });
      events.push({ type: 'ROUND_REVEAL', reveal });
      return { state, events };
    }

    if (type === 'CONTINUE_ROUND') {
      advanceAfterReveal(state, rng, events);
      return { state, events };
    }

    return { state, events };
  },

  getPhaseTimer(fullState) {
    const m = fullState.currentMatch;
    if (fullState.phase === 'packing') {
      return {
        phaseKey: `pack-${m.matchIndex}-${m.rematchCount}`,
        durationMs: fullState.fastMode ? 45000 : 90000,
      };
    }
    if (fullState.phase === 'duel_lead') {
      return {
        phaseKey: `lead-${m.matchIndex}-${m.rematchCount}-${m.roundNumber}`,
        durationMs: fullState.fastMode ? 25000 : 45000,
      };
    }
    if (fullState.phase === 'duel_counter') {
      return {
        phaseKey: `counter-${m.matchIndex}-${m.rematchCount}-${m.roundNumber}`,
        durationMs: fullState.fastMode ? 25000 : 45000,
      };
    }
    if (fullState.phase === 'round_reveal') {
      return {
        phaseKey: `rev-${fullState.revealSeq}`,
        durationMs: 3800,
      };
    }
    return null;
  },

  onPhaseTimeout(fullState, ctx) {
    const m = fullState.currentMatch;
    if (fullState.phase === 'packing') {
      // Auto-pack any unready duelist using valid AI packing
      let st = fullState;
      for (const sid of m.duelists) {
        if (!st.currentMatch.packed[sid]) {
          const act = this.computeBotAction(st, sid, ctx);
          if (act) st = this.applyAction(st, sid, act, ctx).state;
        }
      }
      return { state: st, events: [{ type: 'PACK_TIMEOUT' }] };
    }
    if (fullState.phase === 'duel_lead') {
      const act = this.computeBotAction(fullState, m.leadSeatId, ctx);
      if (act) return this.applyAction(fullState, m.leadSeatId, act, ctx);
    }
    if (fullState.phase === 'duel_counter') {
      const act = this.computeBotAction(fullState, m.counterSeatId, ctx);
      if (act) return this.applyAction(fullState, m.counterSeatId, act, ctx);
    }
    if (fullState.phase === 'round_reveal') {
      return this.applyAction(fullState, null, { type: 'CONTINUE_ROUND' }, ctx);
    }
    return null;
  },

  /**
   * CRITICAL SECRET INFO PROJECTION:
   * - Viewer sees ONLY their own packed boxes (values + slot indices).
   * - For the opponent (and for spectators), NEVER leak hidden values OR which slot index (0 vs 6) was played!
   * - Only expose opponent's remaining counts grouped by shade { 1..4 } and leadPlay.shade!
   */
  projectState(fullState, viewerSeatId) {
    const isEnded = fullState.phase === 'ended';
    const m = fullState.currentMatch;

    const shadeInventoryOf = (seatId) => {
      const arr = m.packed[seatId];
      if (!arr) return { 1: 2, 2: 2, 3: 2, 4: 1 };
      const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
      for (const b of arr) {
        if (!b.used) counts[b.shade] += 1;
      }
      return counts;
    };

    const sanitizedPacked = {};
    const shadeInventories = {};
    const packedReady = {};

    for (const sid of m.duelists) {
      packedReady[sid] = Boolean(m.packed[sid]);
      shadeInventories[sid] = shadeInventoryOf(sid);
      if (isEnded || sid === viewerSeatId) {
        sanitizedPacked[sid] = m.packed[sid];
      } else {
        sanitizedPacked[sid] = null; // Strictly concealed!
      }
    }

    // Sanitize leadPlay: opponent ONLY sees shade (never slotIndex or value until reveal!)
    let leadPlay = null;
    if (m.leadPlay) {
      const canSee = isEnded || fullState.phase === 'round_reveal' || m.leadPlay.seatId === viewerSeatId;
      leadPlay = {
        seatId: m.leadPlay.seatId,
        shade: m.leadPlay.shade,
        slotIndex: canSee ? m.leadPlay.slotIndex : null,
        value: canSee ? m.leadPlay.value : null,
      };
    }

    let counterPlay = null;
    if (m.counterPlay) {
      const canSee = isEnded || fullState.phase === 'round_reveal' || m.counterPlay.seatId === viewerSeatId;
      counterPlay = {
        seatId: m.counterPlay.seatId,
        shade: m.counterPlay.shade,
        slotIndex: canSee ? m.counterPlay.slotIndex : null,
        value: canSee ? m.counterPlay.value : null,
      };
    }

    return {
      phase: fullState.phase,
      isRoundRobin: fullState.isRoundRobin,
      schedule: fullState.schedule,
      players: fullState.players,
      completedMatches: fullState.completedMatches,
      currentTurnSeatId: fullState.currentTurnSeatId,
      pendingSeatIds: fullState.pendingSeatIds,
      revealSeq: fullState.revealSeq,
      currentMatch: {
        matchIndex: m.matchIndex,
        duelists: m.duelists,
        rematchCount: m.rematchCount,
        roundNumber: m.roundNumber,
        leadSeatId: m.leadSeatId,
        counterSeatId: m.counterSeatId,
        scores: m.scores,
        packedReady,
        myPacked: viewerSeatId && m.duelists.includes(viewerSeatId) ? sanitizedPacked[viewerSeatId] : null,
        allPacked: isEnded ? sanitizedPacked : null,
        shadeInventories,
        leadPlay,
        counterPlay,
        lastReveal: m.lastReveal,
        roundHistory: m.roundHistory,
      },
      history: fullState.history.slice(-16),
    };
  },

  computeBotAction(fullState, botSeatId, ctx) {
    const rng = ctx?.rng || Math.random;
    const m = fullState.currentMatch;
    if (!m.duelists.includes(botSeatId)) return null;

    if (fullState.phase === 'packing') {
      if (m.packed[botSeatId]) return null;
      // Pick a strong varied legal packing (sum 29-30, non-decreasing, max 2 per digit)
      const templates = [
        [0, 1, 2, 5, 6, 7, 9], // Polarized Obsidian Trap (sum 30)
        [0, 0, 5, 6, 6, 6, 7], // Twin-Mid Pressure (sum 30) — wait 6 used 3x! Fix below!
        [0, 1, 4, 5, 6, 7, 7], // High-Mid Stair (sum 30)
        [1, 2, 3, 5, 6, 6, 7], // Balanced Stair (sum 30)
        [0, 1, 1, 4, 7, 8, 9], // Twin-Ace Split (sum 30)
        [0, 2, 3, 4, 6, 7, 8], // Wide Spread (sum 30)
        [1, 1, 3, 5, 5, 7, 8], // Double-5 Bluff (sum 30)
      ].filter((arr) => validatePackingValues(arr).ok);
      const pick = templates[Math.floor(rng() * templates.length)];
      return { type: 'LOCK_PACKING', payload: { values: pick } };
    }

    if (fullState.phase === 'duel_lead' && m.leadSeatId === botSeatId) {
      const unused = m.packed[botSeatId].filter((b) => !b.used);
      if (!unused.length) return null;
      // Lead strategy: prefer Shade 1 (maximal ambiguity!) early, or strong mid/high values
      const shade1 = unused.filter((b) => b.shade === 1);
      if (shade1.length === 2 && rng() < 0.65) {
        const chosen = shade1[Math.floor(rng() * shade1.length)];
        return { type: 'PLAY_LEAD', payload: { slotIndex: chosen.slotIndex } };
      }
      const chosen = unused[Math.floor(rng() * unused.length)];
      return { type: 'PLAY_LEAD', payload: { slotIndex: chosen.slotIndex } };
    }

    if (fullState.phase === 'duel_counter' && m.counterSeatId === botSeatId) {
      const unused = m.packed[botSeatId].filter((b) => !b.used).sort((a, b) => a.value - b.value);
      if (!unused.length) return null;

      // Probability-inferring shade deduction using ONLY publicly visible info!
      const oppId = m.leadSeatId;
      const leadShade = m.leadPlay.shade;
      const oppHistory = m.roundHistory.map((r) =>
        r.leadSeatId === oppId
          ? { shade: r.leadShade, value: r.leadValue }
          : { shade: r.counterShade, value: r.counterValue }
      );
      const revealedSum = oppHistory.reduce((acc, x) => acc + x.value, 0);
      const remainingBoxes = 7 - oppHistory.length; // includes current leadPlay!
      const avgRemaining = Math.max(0, Math.min(9, (MAX_SUM - revealedSum) / Math.max(1, remainingBoxes)));

      // Estimate opponent's played value from its shade + prior revealed cards of same shade!
      const priorSameShade = oppHistory.filter((x) => x.shade === leadShade);
      let estOppVal = avgRemaining;
      if (leadShade === 4) {
        // Pure White = exact median a4 (~4 to 5)
        estOppVal = Math.max(2, Math.min(7, avgRemaining * 1.05));
      } else if (priorSameShade.length === 1) {
        // One of the symmetric pair already revealed! If it was low (< avg), this one is the HIGH twin!
        const firstVal = priorSameShade[0].value;
        if (firstVal <= 3) {
          estOppVal = leadShade === 1 ? Math.min(9, avgRemaining + 3.2) : leadShade === 2 ? Math.min(8, avgRemaining + 2.2) : Math.min(7, avgRemaining + 1.2);
        } else {
          estOppVal = leadShade === 1 ? Math.max(0, avgRemaining - 3.2) : leadShade === 2 ? Math.max(1, avgRemaining - 2.0) : Math.max(2, avgRemaining - 1.0);
        }
      } else {
        // Neither of this shade revealed yet — moderate estimate with slight variance
        estOppVal = avgRemaining + (rng() - 0.5) * (leadShade === 1 ? 4 : 2.5);
      }

      const targetBeat = Math.round(estOppVal) + 1;
      // Pick smallest own unused box that beats estimated value (efficiency!)
      const winningCandidate = unused.find((b) => b.value >= targetBeat && b.value <= targetBeat + 2);
      if (winningCandidate) {
        return { type: 'PLAY_COUNTER', payload: { slotIndex: winningCandidate.slotIndex } };
      }
      // If estimated opponent card is very high (>= 8) and we can't cleanly beat it, sacrifice our smallest cube!
      if (estOppVal >= 7.5 && unused[unused.length - 1].value <= 8) {
        return { type: 'PLAY_COUNTER', payload: { slotIndex: unused[0].slotIndex } };
      }
      // Otherwise pick smallest box that beats estOppVal, or sacrifice lowest
      const anyWin = unused.find((b) => b.value > estOppVal);
      const chosen = anyWin || unused[0];
      return { type: 'PLAY_COUNTER', payload: { slotIndex: chosen.slotIndex } };
    }

    return null;
  },

  getResult(fullState) {
    if (fullState.phase !== 'ended') return null;

    const ranked = fullState.players
      .slice()
      .sort((a, b) => b.matchWins - a.matchWins || b.netDiff - a.netDiff || b.roundWins - a.roundWins);

    const best = ranked[0];
    const winners = ranked.filter(
      (p) => p.matchWins === best.matchWins && p.netDiff === best.netDiff && p.roundWins === best.roundWins
    );

    return {
      winnerSeatIds: winners.map((w) => w.seatId),
      rankings: ranked.map((p) => ({
        seatId: p.seatId,
        score: p.matchWins * 100 + p.netDiff,
        label: fullState.isRoundRobin
          ? `${p.matchWins}W · Diff ${p.netDiff >= 0 ? '+' : ''}${p.netDiff}`
          : `${p.roundWins} PTS`,
      })),
      summary: {
        zh: fullState.isRoundRobin
          ? `3 人半决赛循环赛终结！${winners.map((w) => w.name).join(' & ')} 以 ${best.matchWins} 胜（净胜 ${best.netDiff >= 0 ? '+' : ''}${best.netDiff}）晋级总决赛！`
          : `《渐变色阶》决胜！${winners.map((w) => w.name).join(' & ')} 洞察色阶诡计赢得胜利！`,
        en: fullState.isRoundRobin
          ? `Semifinal Round-Robin complete! ${winners.map((w) => w.name).join(' & ')} advances with ${best.matchWins} match win(s) (diff ${best.netDiff >= 0 ? '+' : ''}${best.netDiff})!`
          : `Gradation complete! ${winners.map((w) => w.name).join(' & ')} wins the monochrome mind duel!`,
      },
    };
  },
};
