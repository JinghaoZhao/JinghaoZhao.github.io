/**
 * Formula Traffic Light (等式红绿灯 / 수식 신호등 — Ep 14 Grand Finale Match 3 Championship Decider)
 * Pure deterministic game rules + Exact BigInt Rational Arithmetic Parser (zero eval, zero float drift!)
 * + Exact Wordle Duplicate-Count Scorer + Constraint-Filtering AI Solver.
 */

export const FORMULA_LEN = 9;
export const DIGITS = '0123456789';
export const OPS = '+-×÷=^';
export const ALLOWED_SYMBOLS = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  '+', '-', '×', '÷', '=', '^',
];

const MAX_ABS_VALUE = 10n ** 12n;

function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function makeFrac(n, d = 1n) {
  if (d === 0n) return null;
  if (n === 0n) return { n: 0n, d: 1n };
  let num = n;
  let den = d;
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const g = gcdBigInt(num, den);
  num /= g;
  den /= g;
  if (num > MAX_ABS_VALUE || num < -MAX_ABS_VALUE || den > MAX_ABS_VALUE) {
    return null; // overflow guard
  }
  return { n: num, d: den };
}

function addFrac(a, b) {
  return makeFrac(a.n * b.d + b.n * a.d, a.d * b.d);
}
function subFrac(a, b) {
  return makeFrac(a.n * b.d - b.n * a.d, a.d * b.d);
}
function mulFrac(a, b) {
  return makeFrac(a.n * b.n, a.d * b.d);
}
function divFrac(a, b) {
  if (b.n === 0n) return null;
  return makeFrac(a.n * b.d, a.d * b.n);
}

/**
 * Exact BigInt exponentiation with strict guards:
 * - 0^0 is forbidden (mathematically indeterminate per show spec)
 * - Right-associative: 2^3^2 = 2^(3^2) = 512
 * - Non-zero^0 = 1 (iconic Finale 9^0 = 1!)
 */
function powBigInt(base, exp) {
  if (exp < 0n) return null;
  if (base === 0n && exp === 0n) return { err: 'zero_pow_zero' };
  if (exp === 0n) return { val: 1n };
  if (base === 0n) return { val: 0n };
  if (base === 1n) return { val: 1n };
  if (exp > 40n) return { err: 'overflow' };

  let res = 1n;
  let b = base;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) {
      res *= b;
      if (res > MAX_ABS_VALUE) return { err: 'overflow' };
    }
    e >>= 1n;
    if (e > 0n) {
      b *= b;
      if (b > MAX_ABS_VALUE) return { err: 'overflow' };
    }
  }
  return { val: res };
}

export function normalizeFormulaInput(raw) {
  return String(raw || '')
    .replace(/\s+/g, '')
    .replace(/\*/g, '×')
    .replace(/\//g, '÷');
}

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isOp(ch) {
  return ch === '+' || ch === '-' || ch === '×' || ch === '÷' || ch === '=' || ch === '^';
}

/**
 * Evaluate a single side (no '=') using exact rational arithmetic with standard precedence:
 *   ^ (right-associative) > ×, ÷ (left-associative) > +, - (left-associative).
 */
function evalSegment(seg) {
  // Tokenize into alternating integer BigInt literals and operators (+, -, ×, ÷, ^)
  const tokens = [];
  let i = 0;
  while (i < seg.length) {
    if (isDigit(seg[i])) {
      let j = i;
      while (j < seg.length && isDigit(seg[j])) j++;
      const numStr = seg.slice(i, j);
      if (numStr.length > 1 && numStr[0] === '0') {
        return {
          ok: false,
          code: 'leading_zero',
          reason: { zh: `禁止前导零（非法数字 "${numStr}"）`, en: `Leading zeros forbidden ("${numStr}")` },
        };
      }
      tokens.push({ kind: 'num', val: BigInt(numStr) });
      i = j;
    } else {
      tokens.push({ kind: 'op', val: seg[i] });
      i++;
    }
  }

  let pos = 0;

  function parsePower() {
    const baseTok = tokens[pos++];
    if (!baseTok || baseTok.kind !== 'num') {
      return { ok: false, code: 'syntax', reason: { zh: '运算语法错误', en: 'Invalid syntax' } };
    }
    if (pos < tokens.length && tokens[pos].kind === 'op' && tokens[pos].val === '^') {
      pos++;
      const expRes = parsePower(); // Right-associative!
      if (!expRes.ok) return expRes;
      if (expRes.frac.d !== 1n || expRes.frac.n < 0n) {
        return { ok: false, code: 'bad_exp', reason: { zh: '指数必须为非负整数', en: 'Exponent must be a non-negative integer' } };
      }
      const p = powBigInt(baseTok.val, expRes.frac.n);
      if (!p || p.err === 'zero_pow_zero') {
        return { ok: false, code: 'zero_pow_zero', reason: { zh: '禁止 0^0 未定义幂运算', en: '0^0 is undefined and forbidden' } };
      }
      if (p.err === 'overflow') {
        return { ok: false, code: 'overflow', reason: { zh: '幂运算数值过大溢出', en: 'Exponentiation value too large' } };
      }
      return { ok: true, frac: makeFrac(p.val, 1n) };
    }
    return { ok: true, frac: makeFrac(baseTok.val, 1n) };
  }

  function parseMulDiv() {
    let left = parsePower();
    if (!left.ok) return left;
    while (pos < tokens.length && tokens[pos].kind === 'op' && (tokens[pos].val === '×' || tokens[pos].val === '÷')) {
      const op = tokens[pos++].val;
      const right = parsePower();
      if (!right.ok) return right;
      const next = op === '×' ? mulFrac(left.frac, right.frac) : divFrac(left.frac, right.frac);
      if (!next) {
        return {
          ok: false,
          code: op === '÷' ? 'div_zero' : 'overflow',
          reason:
            op === '÷'
              ? { zh: '禁止除以 0', en: 'Division by zero is forbidden' }
              : { zh: '计算数值溢出', en: 'Arithmetic overflow' },
        };
      }
      left = { ok: true, frac: next };
    }
    return left;
  }

  function parseAddSub() {
    let left = parseMulDiv();
    if (!left.ok) return left;
    while (pos < tokens.length && tokens[pos].kind === 'op' && (tokens[pos].val === '+' || tokens[pos].val === '-')) {
      const op = tokens[pos++].val;
      const right = parseMulDiv();
      if (!right.ok) return right;
      const next = op === '+' ? addFrac(left.frac, right.frac) : subFrac(left.frac, right.frac);
      if (!next) {
        return { ok: false, code: 'overflow', reason: { zh: '计算数值溢出', en: 'Arithmetic overflow' } };
      }
      left = { ok: true, frac: next };
    }
    return left;
  }

  const out = parseAddSub();
  if (!out.ok) return out;
  if (pos !== tokens.length) {
    return { ok: false, code: 'syntax', reason: { zh: '等式结构不合法', en: 'Malformed expression' } };
  }
  return out;
}

function formatFrac(frac) {
  if (!frac) return '?';
  return frac.d === 1n ? frac.n.toString() : `${frac.n.toString()}/${frac.d.toString()}`;
}

/**
 * Full 9-character Mathematical Wordle Equation Validator (zero eval, exact BigInt rationals).
 */
export function validateEquation(raw) {
  const expr = normalizeFormulaInput(raw);
  if (expr.length !== FORMULA_LEN) {
    return {
      ok: false,
      code: 'length',
      reason: {
        zh: `等式必须恰好为 ${FORMULA_LEN} 格（当前 ${expr.length} 格）`,
        en: `Formula must be exactly ${FORMULA_LEN} characters (currently ${expr.length})`,
      },
    };
  }

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (!isDigit(ch) && !isOp(ch)) {
      return {
        ok: false,
        code: 'bad_char',
        reason: { zh: `包含非法字符 "${ch}"`, en: `Invalid symbol "${ch}"` },
      };
    }
  }

  if (!isDigit(expr[0]) || !isDigit(expr[expr.length - 1])) {
    return {
      ok: false,
      code: 'edge_op',
      reason: { zh: '首尾两格必须是数字（禁止前缀符号）', en: 'First and last slots must be digits' },
    };
  }

  for (let i = 0; i < expr.length - 1; i++) {
    if (isOp(expr[i]) && isOp(expr[i + 1])) {
      return {
        ok: false,
        code: 'adj_op',
        reason: {
          zh: `禁止连续运算符 "${expr[i]}${expr[i + 1]}"`,
          en: `Adjacent operators "${expr[i]}${expr[i + 1]}" are forbidden`,
        },
      };
    }
  }

  if (!expr.includes('=')) {
    return {
      ok: false,
      code: 'no_equals',
      reason: { zh: '等式必须包含至少 1 个等号 "="', en: 'Formula must contain at least one "="' },
    };
  }

  const segments = expr.split('=');
  const values = [];
  for (const seg of segments) {
    const res = evalSegment(seg);
    if (!res.ok) return res;
    values.push(res.frac);
  }

  const first = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i].n !== first.n || values[i].d !== first.d) {
      return {
        ok: false,
        code: 'unequal',
        reason: {
          zh: `等式不成立：${formatFrac(first)} ≠ ${formatFrac(values[i])}`,
          en: `Equation unequal: ${formatFrac(first)} ≠ ${formatFrac(values[i])}`,
        },
      };
    }
  }

  return {
    ok: true,
    normalized: expr,
    valueStr: formatFrac(first),
    segmentCount: segments.length,
  };
}

/**
 * Exact Wordle Traffic Light Scorer with strict duplicate-character count handling:
 *  - 'green'  : exact symbol & position match
 *  - 'yellow' : symbol exists in remaining unmatched positions of target
 *  - 'red'    : symbol absent (or count exhausted by greens/prior yellows)
 */
export function scoreGuess(guessRaw, targetRaw) {
  const guess = normalizeFormulaInput(guessRaw);
  const target = normalizeFormulaInput(targetRaw);
  const colors = Array(FORMULA_LEN).fill('red');
  const remaining = {};

  // Pass 1: exact greens
  for (let i = 0; i < FORMULA_LEN; i++) {
    if (guess[i] === target[i]) {
      colors[i] = 'green';
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }

  // Pass 2: yellows respecting remaining multiplicity
  for (let i = 0; i < FORMULA_LEN; i++) {
    if (colors[i] === 'green') continue;
    const ch = guess[i];
    if ((remaining[ch] || 0) > 0) {
      colors[i] = 'yellow';
      remaining[ch] -= 1;
    }
  }

  const greenCount = colors.filter((c) => c === 'green').length;
  return { colors, greenCount, isSolved: greenCount === FORMULA_LEN };
}

/**
 * Curated bank of verified 9-character Season 3 Grand Finale formulas
 * (including iconic Ep 14 `^0` exponentiation traps, powers, rational divisions, multi-equals & arithmetic!)
 */
export const CURATED_EQUATIONS = [
  // Iconic Ep 14 ^0 & exponentiation championship traps!
  '9^0+11=12',
  '9^0+2×3=7',
  '8-9^0=7×1',
  '2×5-9=9^0',
  '9^0=1=5-4',
  '7^0+14=15',
  '5^0+2^3=9',
  '3^2-8=9^0',
  '6^0×9-2=7',
  '4^0+3^2=10'.length === 9 ? '4^0+3^2=10' : '4^0+2×4=9',
  '2^3+1=9×1',
  '2^4-7=3^2',
  '3^3-18=9^1'.length === 9 ? '3^3-18=9^1' : '3^3-19=2^3'.length === 9 ? '3^3-19=2^3' : '2^5-23=3^2'.length === 9 ? '2^5-23=3^2' : '2^3×4=32',
  '3^2+16=25',
  '4^2-9=7×1',
  '5^2-16=9^1'.length === 9 ? '5^2-16=9^1' : '5^2-17=8',
  '2^6-55=3^2'.length === 9 ? '2^6-55=3^2' : '2^4+15=31',
  '6^2÷4=3^2',
  '2^3+19=27',
  '3^2×4=36',
  // Exact rational division & fractions
  '1÷2+1÷2=1',
  '3÷2+5÷2=4',
  '48÷6+7=15',
  '72÷8+9=18',
  '63÷7-4=5',
  '54÷6+8=17',
  '81÷9+6=15',
  '45÷5+3=12',
  '36÷4+5=14',
  '96÷8-7=5',
  '84÷7+6=18',
  '120÷5=24',
  '144÷6=24',
  // Classic multi-operator 9-char arithmetic
  '12+34=46',
  '123-45=78',
  '156-78=78',
  '145-68=77',
  '24+39=63',
  '19+28=47',
  '8×7-19=37',
  '9×6-18=36',
  '7×9-25=38',
  '6×8+17=65',
  '5×9+27=72',
  '4×13-9=43',
  '3×17+8=59',
  '12×6-8=64',
  '15×4-7=53',
  '18×3+9=63',
  '14×5-6=64',
  '25+37=62',
  // Multi-equals 9-char gems
  '2+4=6=3×2',
  '3+5=8=2^3',
  '4+5=9=3^2',
  '7-3=4=2^2',
  '9-6=3=6÷2',
  '8-2=6=2×3',
  '5+2=7=9-2',
  '1+7=8=4×2',
  '9-4=5=1+4',
  '6+3=9=3×3',
  '8÷4=2=6÷3',
  '9÷3=3=5-2',
  '12+7=19',
  '98-29=69',
  '7×6+14=56',
  '8×9-15=57',
  '4×7+36=64',
  '9×5-17=28',
  '6×7+29=71',
  '8×6-19=29',
  '5×8+34=74',
  '3×9+45=72',
  '7×8-29=27',
  '9×8-35=37',
].filter((f, idx, arr) => f.length === FORMULA_LEN && arr.indexOf(f) === idx && validateEquation(f).ok);

/**
 * Deterministic procedural generator for fresh valid 9-char equations (used for AI pool & Random button).
 */
export function generateValidEquations(rng, targetCount = 120) {
  const seen = new Set(CURATED_EQUATIONS);
  const out = CURATED_EQUATIONS.slice();

  const tryAdd = (s) => {
    if (s.length !== FORMULA_LEN || seen.has(s)) return;
    if (validateEquation(s).ok) {
      seen.add(s);
      out.push(s);
    }
  };

  for (let i = 0; i < 900 && out.length < targetCount; i++) {
    const pattern = Math.floor(rng() * 6);
    if (pattern === 0) {
      // a×b+c=d or a×b-c=d
      const a = 2 + Math.floor(rng() * 14);
      const b = 2 + Math.floor(rng() * 9);
      const c = 1 + Math.floor(rng() * 45);
      const op = rng() < 0.5 ? '+' : '-';
      const d = op === '+' ? a * b + c : a * b - c;
      if (d >= 0) tryAdd(`${a}×${b}${op}${c}=${d}`);
    } else if (pattern === 1) {
      // a+b=c (3-digit / 2-digit)
      const a = 10 + Math.floor(rng() * 180);
      const b = 10 + Math.floor(rng() * 90);
      const op = rng() < 0.5 ? '+' : '-';
      const c = op === '+' ? a + b : a - b;
      if (c >= 0) tryAdd(`${a}${op}${b}=${c}`);
    } else if (pattern === 2) {
      // a^0 + b = c or a - b^0 = c×1 (Finale signature!)
      const base = 1 + Math.floor(rng() * 9);
      const b = 10 + Math.floor(rng() * 88);
      tryAdd(`${base}^0+${b}=${b + 1}`);
      tryAdd(`${b + 1}-${base}^0=${b}`);
    } else if (pattern === 3) {
      // a^e + b = c
      const base = 2 + Math.floor(rng() * 5);
      const exp = 2 + Math.floor(rng() * 2);
      const val = Math.pow(base, exp);
      const b = 1 + Math.floor(rng() * 50);
      const op = rng() < 0.5 ? '+' : '-';
      const c = op === '+' ? val + b : val - b;
      if (c >= 0) tryAdd(`${base}^${exp}${op}${b}=${c}`);
    } else if (pattern === 4) {
      // (k*b)÷b + c = d
      const b = 2 + Math.floor(rng() * 8);
      const k = 2 + Math.floor(rng() * 15);
      const c = 1 + Math.floor(rng() * 20);
      const op = rng() < 0.5 ? '+' : '-';
      const d = op === '+' ? k + c : k - c;
      if (d >= 0) tryAdd(`${k * b}÷${b}${op}${c}=${d}`);
    } else {
      // Multi-equals: a+b=c=d-e
      const a = 1 + Math.floor(rng() * 6);
      const b = 1 + Math.floor(rng() * 3);
      const c = a + b;
      if (c <= 9) {
        const e = 1 + Math.floor(rng() * (9 - c));
        const d = c + e;
        if (d <= 9) tryAdd(`${a}+${b}=${c}=${d}-${e}`);
      }
    }
  }
  return out;
}

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

function colorsEqual(a, b) {
  for (let i = 0; i < FORMULA_LEN; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Constraint-filtering AI guess chooser:
 * Filters candidate pool strictly matching every prior Traffic Light feedback row!
 * If no pre-generated candidate survives (e.g., player made an unusual custom equation),
 * synthesizes targeted equations honoring locked Green slots & avoiding Red-only symbols.
 */
function pickSmartBotGuess(history, rng) {
  // Opener guess: high information entropy covering digits + common ops + '='
  if (history.length === 0) {
    const openers = ['48÷6+7=15', '9×6-18=36', '123-45=78', '54÷6+8=17', '7×8-29=27'];
    return openers[Math.floor(rng() * openers.length)];
  }

  const pool = generateValidEquations(rng, 420);
  const usedGuesses = new Set(history.map((h) => h.guess));
  const consistent = pool.filter((cand) => {
    if (usedGuesses.has(cand)) return false;
    for (const row of history) {
      const sc = scoreGuess(row.guess, cand);
      if (!colorsEqual(sc.colors, row.colors)) return false;
    }
    return true;
  });

  if (consistent.length > 0) {
    return consistent[Math.floor(rng() * consistent.length)];
  }

  // Targeted constraint synthesis if player's equation wasn't in the 420-formula bank
  const locked = Array(FORMULA_LEN).fill(null);
  const banned = new Set();
  const mustHave = new Set();
  for (const row of history) {
    for (let i = 0; i < FORMULA_LEN; i++) {
      const ch = row.guess[i];
      if (row.colors[i] === 'green') {
        locked[i] = ch;
        mustHave.add(ch);
      } else if (row.colors[i] === 'yellow') {
        mustHave.add(ch);
      }
    }
  }
  for (const row of history) {
    for (let i = 0; i < FORMULA_LEN; i++) {
      const ch = row.guess[i];
      if (row.colors[i] === 'red' && !mustHave.has(ch)) {
        banned.add(ch);
      }
    }
  }

  const allowedDigits = [...DIGITS].filter((d) => !banned.has(d));
  const allowedOps = ['+', '-', '×', '÷', '^', '='].filter((o) => !banned.has(o));
  const digitPool = allowedDigits.length ? allowedDigits : [...DIGITS];
  const opPool = allowedOps.length ? allowedOps : ['+', '-', '×', '='];

  // Score partial candidates by how many history constraints they match
  let bestCand = null;
  let bestScore = -1;
  for (let attempt = 0; attempt < 180; attempt++) {
    let s = '';
    for (let i = 0; i < FORMULA_LEN; i++) {
      if (locked[i]) {
        s += locked[i];
      } else if (i === 0 || i === FORMULA_LEN - 1) {
        s += digitPool[Math.floor(rng() * digitPool.length)];
      } else {
        const prevIsOp = isOp(s[i - 1]);
        if (prevIsOp || rng() < 0.62) {
          s += digitPool[Math.floor(rng() * digitPool.length)];
        } else {
          s += opPool[Math.floor(rng() * opPool.length)];
        }
      }
    }
    if (!s.includes('=') || usedGuesses.has(s)) continue;
    if (!validateEquation(s).ok) continue;

    let matchRows = 0;
    for (const row of history) {
      if (colorsEqual(scoreGuess(row.guess, s).colors, row.colors)) matchRows++;
    }
    if (matchRows === history.length) return s;
    if (matchRows > bestScore) {
      bestScore = matchRows;
      bestCand = s;
    }
  }

  if (bestCand) return bestCand;
  // Ultimate safe fallback: any unused valid equation from pool
  const anyUnused = pool.find((c) => !usedGuesses.has(c));
  return anyUnused || CURATED_EQUATIONS[0];
}

function resolveGuessRound(next, now) {
  const seatIds = next.seatOrder;
  const isSolo = seatIds.length === 1;
  const solvedThisRound = [];

  for (const sid of seatIds) {
    const p = next.players[sid];
    const target = isSolo
      ? next.soloSecretEquation
      : next.players[seatIds.find((id) => id !== sid)].secretEquation;
    const guess = p.pendingGuess;
    const res = scoreGuess(guess, target);
    p.guesses.push({
      round: next.round,
      guess,
      colors: res.colors,
      greenCount: res.greenCount,
      submittedAt: p.pendingSubmittedAt || now,
    });
    p.pendingGuess = null;
    p.pendingSubmittedAt = null;
    if (res.isSolved) {
      p.solved = true;
      p.solvedRound = next.round;
      solvedThisRound.push(sid);
    }
  }

  if (isSolo) {
    const p = next.players[seatIds[0]];
    if (p.solved) {
      next.phase = 'ended';
      next.winnerSeatIds = [seatIds[0]];
      next.endReason = 'solved';
    } else if (next.round >= next.maxRounds) {
      next.phase = 'ended';
      next.winnerSeatIds = [];
      next.endReason = 'out_of_guesses';
    } else {
      next.round += 1;
    }
    return { solvedThisRound };
  }

  // 2-Player Championship Duel Resolution
  if (solvedThisRound.length === 1) {
    next.phase = 'ended';
    next.winnerSeatIds = [solvedThisRound[0]];
    next.endReason = 'championship_win';
  } else if (solvedThisRound.length === 2) {
    if (next.tiebreakMode === 'sudden_death') {
      // Both hit 9/9 Green on the same turn -> Sudden-Death Overtime!
      next.overtimeCount += 1;
      next.phase = 'setup';
      next.round = 1;
      for (const sid of seatIds) {
        next.players[sid].secretEquation = null;
        next.players[sid].guesses = [];
        next.players[sid].solved = false;
        next.players[sid].solvedRound = null;
      }
      return { solvedThisRound, suddenDeath: true };
    }
    // Speed tie-breaker: faster submission in the decisive round wins!
    const t0 = next.players[seatIds[0]].guesses[next.players[seatIds[0]].guesses.length - 1]?.submittedAt || 0;
    const t1 = next.players[seatIds[1]].guesses[next.players[seatIds[1]].guesses.length - 1]?.submittedAt || 0;
    next.phase = 'ended';
    next.endReason = 'speed_tiebreak';
    next.winnerSeatIds = t0 < t1 ? [seatIds[0]] : t1 < t0 ? [seatIds[1]] : seatIds.slice();
  } else if (next.round >= next.maxRounds) {
    // Max rounds reached: compare best green count achieved
    const best0 = Math.max(0, ...next.players[seatIds[0]].guesses.map((g) => g.greenCount));
    const best1 = Math.max(0, ...next.players[seatIds[1]].guesses.map((g) => g.greenCount));
    next.phase = 'ended';
    next.endReason = 'max_rounds';
    next.winnerSeatIds = best0 > best1 ? [seatIds[0]] : best1 > best0 ? [seatIds[1]] : seatIds.slice();
  } else {
    next.round += 1;
  }

  return { solvedThisRound };
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx?.rng || Math.random;
    const opts = ctx?.options || {};
    const isSolo = seats.length === 1;
    const roundSec = Number(opts.roundTimeSec) || 90;
    const maxRounds = Number(opts.maxRounds) || 8;
    const tiebreakMode = opts.tiebreakMode === 'sudden_death' ? 'sudden_death' : 'speed';

    let soloSecretEquation = null;
    if (isSolo) {
      const pool = generateValidEquations(rng, 120);
      soloSecretEquation = pool[Math.floor(rng() * pool.length)];
    }

    const players = {};
    for (const s of seats) {
      players[s.seatId] = {
        seatId: s.seatId,
        name: s.name,
        avatar: s.avatar || '◆',
        isBot: Boolean(s.isBot),
        secretEquation: null,
        guesses: [], // [{ round, guess, colors, greenCount, submittedAt }]
        pendingGuess: null,
        pendingSubmittedAt: null,
        solved: false,
        solvedRound: null,
      };
    }

    return {
      isSolo,
      phase: isSolo ? 'guessing' : 'setup', // 'setup' | 'guessing' | 'ended'
      round: 1,
      maxRounds,
      roundDurationMs: roundSec * 1000,
      tiebreakMode,
      overtimeCount: 0,
      soloSecretEquation,
      seatOrder: seats.map((s) => s.seatId),
      players,
      winnerSeatIds: [],
      endReason: null,
    };
  },

  validateAction(fullState, seatId, action) {
    if (!fullState || !action || !action.type) return { ok: false, reason: 'Invalid action' };
    const p = fullState.players?.[seatId];
    if (!p) return { ok: false, reason: 'Unknown seat' };
    if (fullState.phase === 'ended') return { ok: false, reason: 'Match already concluded' };

    const { type, payload = {} } = action;

    if (fullState.phase === 'setup') {
      if (type !== 'SUBMIT_SECRET') return { ok: false, reason: 'Submit your 9-slot secret equation first' };
      if (p.secretEquation) return { ok: false, reason: 'Secret equation already locked' };
      const check = validateEquation(payload.formula);
      if (!check.ok) return { ok: false, reason: check.reason.en };
      return { ok: true };
    }

    if (fullState.phase === 'guessing') {
      if (type !== 'SUBMIT_GUESS') return { ok: false, reason: 'Submit a valid 9-slot equation guess' };
      if (p.pendingGuess) return { ok: false, reason: 'Already submitted guess for this round' };
      const check = validateEquation(payload.formula);
      if (!check.ok) return { ok: false, reason: check.reason.en };
      return { ok: true };
    }

    return { ok: false, reason: `Invalid action ${type}` };
  },

  applyAction(fullState, seatId, action, ctx) {
    const next = cloneState(fullState);
    const p = next.players[seatId];
    const now = ctx?.now || Date.now();
    const { type, payload = {} } = action;
    const events = [];

    if (type === 'SUBMIT_SECRET') {
      p.secretEquation = normalizeFormulaInput(payload.formula);
      const allLocked = next.seatOrder.every((sid) => Boolean(next.players[sid].secretEquation));
      if (allLocked) {
        next.phase = 'guessing';
        next.round = 1;
        events.push({ type: 'GUESSING_START', round: 1 });
      } else {
        events.push({ type: 'SECRET_LOCKED', seatId });
      }
      return { state: next, events };
    }

    if (type === 'SUBMIT_GUESS') {
      p.pendingGuess = normalizeFormulaInput(payload.formula);
      p.pendingSubmittedAt = now;
      const allSubmitted = next.seatOrder.every((sid) => Boolean(next.players[sid].pendingGuess));
      if (allSubmitted) {
        const res = resolveGuessRound(next, now);
        events.push({
          type: res.suddenDeath ? 'SUDDEN_DEATH' : next.phase === 'ended' ? 'MATCH_WIN' : 'ROUND_EVALUATED',
          round: next.round,
          solvedThisRound: res.solvedThisRound,
        });
      } else {
        events.push({ type: 'GUESS_LOCKED', seatId });
      }
      return { state: next, events };
    }

    return { state: next, events };
  },

  onPhaseTimeout(fullState, ctx) {
    if (!fullState || fullState.phase === 'ended') return null;
    const next = cloneState(fullState);
    const rng = ctx?.rng || Math.random;
    const now = ctx?.now || Date.now();
    const pool = generateValidEquations(rng, 100);

    if (next.phase === 'setup') {
      for (const sid of next.seatOrder) {
        if (!next.players[sid].secretEquation) {
          next.players[sid].secretEquation = pool[Math.floor(rng() * pool.length)];
        }
      }
      next.phase = 'guessing';
      next.round = 1;
      return { state: next, events: [{ type: 'GUESSING_START', round: 1, timeoutAuto: true }] };
    }

    if (next.phase === 'guessing') {
      for (const sid of next.seatOrder) {
        const p = next.players[sid];
        if (!p.pendingGuess) {
          p.pendingGuess = pickSmartBotGuess(p.guesses, rng);
          p.pendingSubmittedAt = now;
        }
      }
      const res = resolveGuessRound(next, now);
      return {
        state: next,
        events: [
          {
            type: res.suddenDeath ? 'SUDDEN_DEATH' : next.phase === 'ended' ? 'MATCH_WIN' : 'ROUND_EVALUATED',
            timeoutAuto: true,
          },
        ],
      };
    }

    return null;
  },

  /**
   * CRITICAL SECRET PROJECTION:
   * - Opponent's `secretEquation` is strictly `null` until `phase === 'ended'`.
   * - Opponent's guesses expose ONLY their Traffic Light color pattern & greenCount (never raw characters) until ended.
   * - Pending guesses are hidden (only boolean `hasSubmitted` exposed).
   */
  projectState(fullState, viewerSeatId) {
    if (!fullState) return null;
    const isEnded = fullState.phase === 'ended';
    const players = {};

    for (const sid of fullState.seatOrder) {
      const p = fullState.players[sid];
      const isMe = sid === viewerSeatId;
      players[sid] = {
        seatId: p.seatId,
        name: p.name,
        avatar: p.avatar,
        isBot: p.isBot,
        hasSecret: Boolean(p.secretEquation),
        secretEquation: isMe || isEnded ? p.secretEquation : null,
        hasPendingGuess: Boolean(p.pendingGuess),
        pendingGuess: isMe ? p.pendingGuess : null,
        solved: p.solved,
        solvedRound: p.solvedRound,
        guesses: p.guesses.map((g) => ({
          round: g.round,
          guess: isMe || isEnded ? g.guess : null,
          colors: g.colors,
          greenCount: g.greenCount,
        })),
      };
    }

    // For Pass-and-Play (Hotseat) PrivacyCurtain turn detection
    const pendingSeatIds = fullState.seatOrder.filter((sid) => {
      const p = fullState.players[sid];
      if (fullState.phase === 'setup') return !p.secretEquation;
      if (fullState.phase === 'guessing') return !p.pendingGuess;
      return false;
    });

    return {
      isSolo: fullState.isSolo,
      phase: fullState.phase,
      round: fullState.round,
      maxRounds: fullState.maxRounds,
      roundDurationMs: fullState.roundDurationMs,
      tiebreakMode: fullState.tiebreakMode,
      overtimeCount: fullState.overtimeCount,
      soloSecretEquation: isEnded ? fullState.soloSecretEquation : null,
      seatOrder: fullState.seatOrder,
      pendingSeatIds,
      players,
      winnerSeatIds: fullState.winnerSeatIds,
      endReason: fullState.endReason,
    };
  },

  getPhaseTimer(fullState) {
    if (!fullState || fullState.phase === 'ended') return null;
    if (fullState.isSolo) return null; // Solo Wordle is untimed zen/challenge mode
    if (fullState.phase === 'setup') {
      return { phaseKey: `ftl-setup-${fullState.overtimeCount}`, durationMs: fullState.roundDurationMs };
    }
    return {
      phaseKey: `ftl-guess-${fullState.overtimeCount}-r${fullState.round}`,
      durationMs: fullState.roundDurationMs,
    };
  },

  computeBotAction(fullState, botSeatId, ctx) {
    if (!fullState || fullState.phase === 'ended') return null;
    const bot = fullState.players?.[botSeatId];
    if (!bot || !bot.isBot) return null;
    const rng = ctx?.rng || Math.random;

    if (fullState.phase === 'setup' && !bot.secretEquation) {
      // 35% chance to pick an iconic Ep 14 ^0 / exponentiation Finale trap!
      const pool = generateValidEquations(rng, 140);
      const powerPool = CURATED_EQUATIONS.filter((f) => f.includes('^'));
      const pick =
        powerPool.length > 0 && rng() < 0.35
          ? powerPool[Math.floor(rng() * powerPool.length)]
          : pool[Math.floor(rng() * pool.length)];
      return { type: 'SUBMIT_SECRET', payload: { formula: pick } };
    }

    if (fullState.phase === 'guessing' && !bot.pendingGuess) {
      const guess = pickSmartBotGuess(bot.guesses, rng);
      return { type: 'SUBMIT_GUESS', payload: { formula: guess } };
    }

    return null;
  },

  getResult(fullState) {
    if (!fullState || fullState.phase !== 'ended') return null;
    const winners = fullState.winnerSeatIds || [];

    if (fullState.isSolo) {
      const sid = fullState.seatOrder[0];
      const p = fullState.players[sid];
      return {
        winnerSeatIds: winners,
        rankings: [
          {
            seatId: sid,
            score: p.solved ? fullState.maxRounds - p.guesses.length + 1 : 0,
            label: p.solved
              ? `9/9 GREEN · ${p.guesses.length}/${fullState.maxRounds} TRIES`
              : `ANSWER: ${fullState.soloSecretEquation}`,
          },
        ],
        summary: p.solved
          ? {
              zh: `全 9 格绿灯点亮！你仅用 ${p.guesses.length} 轮便破译了总决赛秘密等式「${fullState.soloSecretEquation}」，加冕第三季总冠军！`,
              en: `9/9 EMERALD GREEN! You cracked the Finale formula "${fullState.soloSecretEquation}" in ${p.guesses.length} guess(es) — Season 3 Champion!`,
            }
          : {
              zh: `尝试次数用尽！本局隐藏总决赛等式为「${fullState.soloSecretEquation}」。点击「查看终局棋盘」复盘全部红绿灯线索。`,
              en: `Out of guesses! The hidden Finale formula was "${fullState.soloSecretEquation}". Inspect the board to review all clues.`,
            },
      };
    }

    const rankings = fullState.seatOrder
      .map((sid) => {
        const p = fullState.players[sid];
        const isWin = winners.includes(sid);
        const bestG = Math.max(0, ...p.guesses.map((g) => g.greenCount));
        return {
          seatId: sid,
          score: isWin ? 100 + bestG : bestG,
          label: isWin
            ? `♛ CHAMPION · ${p.secretEquation}`
            : `${bestG}/9 GREEN · ${p.secretEquation}`,
        };
      })
      .sort((a, b) => b.score - a.score);

    const wName = winners.map((id) => fullState.players[id]?.name || id).join(' & ');
    const secretsReveal = fullState.seatOrder
      .map((sid) => `${fullState.players[sid].name}: ${fullState.players[sid].secretEquation}`)
      .join(' ｜ ');

    return {
      winnerSeatIds: winners,
      rankings,
      summary: {
        zh: `总决赛决胜局《等式红绿灯》圆满落幕！${wName} 率先点亮 9/9 翡翠绿灯夺得第三季总冠军！【双方暗设等式揭晓：${secretsReveal}】`,
        en: `Grand Finale Match 3 — Formula Traffic Light complete! ${wName} lit all 9/9 Emerald Greens to win the Season 3 Championship! [Secrets Revealed: ${secretsReveal}]`,
      },
    };
  },
};
