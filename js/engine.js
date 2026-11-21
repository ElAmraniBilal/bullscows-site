// Core Bulls & Cows logic: scoring, candidate filtering, the solver,
// game review, bots and the daily puzzle. No DOM access in this file.

const DIGITS = '0123456789';
const codeCache = new Map();

export function allCodes(length = 4) {
  if (codeCache.has(length)) return codeCache.get(length);
  const out = [];
  const walk = (prefix) => {
    if (prefix.length === length) { out.push(prefix); return; }
    for (const digit of DIGITS) if (!prefix.includes(digit)) walk(prefix + digit);
  };
  walk('');
  codeCache.set(length, out);
  return out;
}

export function score(secret, guess) {
  let bulls = 0;
  let cows = 0;
  for (let i = 0; i < guess.length; i += 1) {
    if (secret[i] === guess[i]) bulls += 1;
    else if (secret.includes(guess[i])) cows += 1;
  }
  return { bulls, cows };
}

export function isValidCode(code, length) {
  return typeof code === 'string' && code.length === length && /^\d+$/.test(code) && new Set(code).size === length;
}

export function filterCandidates(candidates, guess, result) {
  return candidates.filter((candidate) => {
    const s = score(candidate, guess);
    return s.bulls === result.bulls && s.cows === result.cows;
  });
}

export function candidatesFor(history, length) {
  let candidates = allCodes(length);
  for (const entry of history) candidates = filterCandidates(candidates, entry.guess, entry);
  return candidates;
}

// Expected number of still-unsolved candidates after playing `guess`.
// Lower is better. A guess that is itself a candidate gets credit for
// the chance of winning immediately (its solved bucket counts as zero).
export function expectedRemaining(candidates, guess) {
  const length = guess.length;
  const buckets = new Map();
  for (const candidate of candidates) {
    const s = score(candidate, guess);
    const key = s.bulls * 10 + s.cows;
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  let total = 0;
  for (const [key, count] of buckets) if (key !== length * 10) total += count * count;
  return total / candidates.length;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sample(list, count, rng) {
  if (list.length <= count) return [...list];
  const copy = [...list];
  for (let i = 0; i < count; i += 1) {
    const j = i + Math.floor(rng() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export function randomCode(length, rng = Math.random) {
  const codes = allCodes(length);
  return codes[Math.floor(rng() * codes.length)];
}

// Find a strong next guess. Exhaustive when the search is small, sampled otherwise.
export function bestGuess(candidates, length, { budget = 220000, rng = Math.random } = {}) {
  if (!candidates.length) return null;
  if (candidates.length <= 2) return { guess: candidates[0], expected: expectedRemaining(candidates, candidates[0]) };
  const universe = allCodes(length);
  if (candidates.length === universe.length) {
    // Every first guess is equivalent by symmetry.
    const guess = randomCode(length, rng);
    return { guess, expected: expectedRemaining(candidates, guess) };
  }
  const poolSize = Math.max(24, Math.floor(budget / candidates.length));
  let pool = sample(candidates, poolSize, rng);
  if (candidates.length < poolSize) {
    const candidateSet = new Set(candidates);
    const extras = universe.filter((code) => !candidateSet.has(code));
    pool = pool.concat(sample(extras, Math.min(extras.length, poolSize - candidates.length, 400), rng));
  }
  let best = null;
  for (const guess of pool) {
    const expected = expectedRemaining(candidates, guess);
    if (!best || expected < best.expected - 1e-9) best = { guess, expected };
  }
  return best;
}

export const MOVE_LABELS = {
  brilliant: { label: 'Brilliant', symbol: '!!', points: 100 },
  best: { label: 'Best', symbol: '★', points: 100 },
  excellent: { label: 'Excellent', symbol: '!', points: 90 },
  good: { label: 'Good', symbol: '✓', points: 75 },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', points: 55 },
  mistake: { label: 'Mistake', symbol: '?', points: 35 },
  blunder: { label: 'Blunder', symbol: '??', points: 10 },
};

// Grade each guess against the best guess available at that moment.
export function reviewGame(secret, guesses, length) {
  const rng = mulberry32(hashString(secret + guesses.join('')));
  let candidates = allCodes(length);
  const seen = new Set();
  const moves = guesses.map((guess) => {
    const before = candidates.length;
    const result = score(secret, guess);
    const consistent = candidates.includes(guess);
    const expected = expectedRemaining(candidates, guess);
    const best = bestGuess(candidates, length, { budget: 120000, rng });
    const after = filterCandidates(candidates, guess, result);
    let kind;
    let note;
    if (result.bulls === length) {
      kind = before === 1 ? 'best' : 'brilliant';
      note = before === 1 ? 'The only code left. Clean finish.' : `Cracked it with ${before} codes still possible.`;
    } else if (seen.has(guess) || after.length === before) {
      kind = 'blunder';
      note = 'This guess could not tell you anything new.';
    } else if (before === 1) {
      kind = 'blunder';
      note = `Only ${candidates[0]} was left. You could have won here.`;
    } else {
      const bestExpected = Math.min(best.expected, expected);
      const ratio = (bestExpected + 0.05) / (expected + 0.05);
      if (ratio >= 0.97) kind = 'best';
      else if (ratio >= 0.85) kind = 'excellent';
      else if (ratio >= 0.68) kind = 'good';
      else if (ratio >= 0.5) kind = 'inaccuracy';
      else if (ratio >= 0.3) kind = 'mistake';
      else kind = 'blunder';
      note = consistent
        ? `Narrowed ${before} codes to ${after.length}.`
        : `Narrowed ${before} codes to ${after.length}. It could not be the answer itself.`;
    }
    seen.add(guess);
    candidates = after;
    return {
      guess, ...result, before, after: after.length, consistent, kind, note,
      expected, bestGuess: best.guess, bestExpected: best.expected,
      bits: before > 0 && after.length > 0 ? Math.log2(before / after.length) : Math.log2(before || 1),
    };
  });
  const accuracy = moves.length
    ? Math.round(moves.reduce((sum, move) => sum + MOVE_LABELS[move.kind].points, 0) / moves.length)
    : 0;
  return { moves, accuracy };
}

export function hashString(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Daily puzzle: the same 4-digit secret for everyone on a given UTC day.
const DAILY_EPOCH = Date.UTC(2026, 0, 1);
export function dailyNumber(now = Date.now()) {
  return Math.floor((now - DAILY_EPOCH) / 86400000) + 1;
}
export function dailySecret(number) {
  const rng = mulberry32(hashString(`bulls-cows-daily-${number}`));
  rng(); rng();
  return randomCode(4, rng);
}
export function msUntilNextDaily(now = Date.now()) {
  const next = DAILY_EPOCH + dailyNumber(now) * 86400000;
  return next - now;
}

// Computer opponents. Ratings are approximate playing strength.
export const BOTS = [
  {
    id: 'clover', name: 'Clover', rating: 650, level: 'rookie', color: '#9bc27a', emoji: '🌱',
    tagline: 'Just learned the rules. Sometimes forgets the clues.',
    lines: { start: ['Hi! I just learned this game. Be nice!', 'Ooh, numbers! Let\'s go!'], good: ['Wait, did that work?', 'Lucky me!'], bad: ['Hmm… numbers are hard.', 'Oops.'], win: ['I WON?! Really?!'], lose: ['Good game! You\'re really good at this.'] },
  },
  {
    id: 'marlow', name: 'Marlow', rating: 1250, level: 'casual', color: '#e4a25c', emoji: '🎩',
    tagline: 'Plays fair. Never guesses something the clues rule out.',
    lines: { start: ['A fine day for codebreaking.', 'May the sharper mind win.'], good: ['The net tightens.', 'Ah, now we\'re getting somewhere.'], bad: ['Curious. Very curious.', 'Not what I hoped.'], win: ['Elementary. Rematch?'], lose: ['Splendidly played. I tip my hat.'] },
  },
  {
    id: 'vex', name: 'Vex', rating: 1800, level: 'master', color: '#e47d5c', emoji: '🦂',
    tagline: 'Picks the guess that splits the field best. Every time.',
    lines: { start: ['I already know how this ends.', 'Calculating…'], good: ['Predictable.', 'Your secret is running out of hiding places.'], bad: ['Interesting. Recalculating.', 'A minor setback.'], win: ['As computed.'], lose: ['Impossible… well played, human.'] },
  },
];

export function botGuess(bot, history, length, rng = Math.random) {
  const guessed = new Set(history.map((entry) => entry.guess));
  if (bot.level === 'rookie') {
    // Uses each clue only some of the time, so it wanders.
    let candidates = allCodes(length);
    for (const entry of history) {
      if (rng() < 0.6) candidates = filterCandidates(candidates, entry.guess, entry);
    }
    candidates = candidates.filter((code) => !guessed.has(code));
    if (!candidates.length) candidates = candidatesFor(history, length);
    return candidates[Math.floor(rng() * candidates.length)];
  }
  const candidates = candidatesFor(history, length);
  if (bot.level === 'casual') return candidates[Math.floor(rng() * candidates.length)];
  return bestGuess(candidates, length, { rng, budget: 900000 }).guess;
}

// Deduction puzzle: a set of clues that leaves exactly one possible code.
export function makePuzzle(rng = Math.random, length = 4) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const secret = randomCode(length, rng);
    const history = [];
    let candidates = allCodes(length);
    while (candidates.length > 1 && history.length < 8) {
      const pool = history.length < 2 ? allCodes(length) : candidates;
      let guess = pool[Math.floor(rng() * pool.length)];
      if (guess === secret) continue;
      const result = score(secret, guess);
      history.push({ guess, ...result });
      candidates = filterCandidates(candidates, guess, result);
    }
    if (candidates.length === 1 && history.length >= 3 && history.length <= 6) {
      const rating = Math.round(1700 - (history.length - 3) * 150 + rng() * 80);
      return { secret, history, rating };
    }
  }
  return null;
}

export function eloDelta(rating, opponent, result, k = 32) {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  return Math.round(k * (result - expected));
}

export function parFor(length) {
  return { 3: 5, 4: 6, 5: 7 }[length] || 6;
}
