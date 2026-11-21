// Local profile, settings, ratings and game history (stored in this browser).

const KEY = 'bulls-cows:v2';
const MAX_GAMES = 60;

const defaults = () => ({
  profile: { name: legacyName() || '', joinedAt: Date.now() },
  settings: { theme: 'system', sound: true, autoNotes: true, keypad: true },
  ratings: { puzzle: 1200, computer: 1200, tactics: 1200 },
  peak: { puzzle: 1200, computer: 1200, tactics: 1200 },
  tactics: { solved: 0, failed: 0, streak: 0, bestStreak: 0 },
  games: [],
  daily: {},
  achievements: {},
});

function legacyName() {
  try { return localStorage.getItem('bulls-cows-name') || ''; } catch { return ''; }
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    const base = defaults();
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...parsed.profile },
      settings: { ...base.settings, ...parsed.settings },
      ratings: { ...base.ratings, ...parsed.ratings },
      peak: { ...base.peak, ...parsed.peak },
      tactics: { ...base.tactics, ...parsed.tactics },
    };
  } catch {
    return defaults();
  }
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* Storage may be unavailable. */ }
}

export const store = {
  get: () => state,
  profile: () => state.profile,
  settings: () => state.settings,
  setName(name) {
    state.profile.name = String(name || '').trim().slice(0, 20);
    try { localStorage.setItem('bulls-cows-name', state.profile.name); } catch { /* ignore */ }
    save();
  },
  setSetting(key, value) { state.settings[key] = value; save(); },
  rating: (kind) => state.ratings[kind],
  adjustRating(kind, delta) {
    state.ratings[kind] = Math.max(100, state.ratings[kind] + delta);
    state.peak[kind] = Math.max(state.peak[kind], state.ratings[kind]);
    save();
    return state.ratings[kind];
  },
  addGame(game) {
    const record = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), ...game };
    state.games.unshift(record);
    state.games = state.games.slice(0, MAX_GAMES);
    save();
    return record;
  },
  game: (id) => state.games.find((game) => game.id === id),
  games: () => state.games,
  dailyEntry: (number) => state.daily[number],
  setDaily(number, entry) { state.daily[number] = entry; save(); },
  dailyStreak(today) {
    let current = 0;
    for (let day = today; state.daily[day]?.solved; day -= 1) current += 1;
    if (!state.daily[today]?.finished) {
      // Today's puzzle not played yet: count the streak through yesterday.
      current = 0;
      for (let day = today - 1; state.daily[day]?.solved; day -= 1) current += 1;
    }
    let best = 0;
    let run = 0;
    const days = Object.keys(state.daily).map(Number).sort((a, b) => a - b);
    let previous = null;
    for (const day of days) {
      if (state.daily[day].solved) {
        run = previous !== null && day === previous + 1 && state.daily[previous]?.solved ? run + 1 : 1;
        best = Math.max(best, run);
      } else run = 0;
      previous = day;
    }
    return { current, best };
  },
  unlock(id) {
    if (state.achievements[id]) return false;
    state.achievements[id] = Date.now();
    save();
    return true;
  },
  achievements: () => state.achievements,
  tactics: () => state.tactics,
  recordTactic(correct) {
    const t = state.tactics;
    if (correct) { t.solved += 1; t.streak += 1; t.bestStreak = Math.max(t.bestStreak, t.streak); } else { t.failed += 1; t.streak = 0; }
    save();
  },
  reset() { state = defaults(); save(); },
  exportData: () => JSON.stringify(state, null, 2),
};
