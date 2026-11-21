// Page renderers. Each returns an optional cleanup function.
import {
  BOTS, allCodes, bestGuess, candidatesFor, dailyNumber, dailySecret, eloDelta, isValidCode,
  makePuzzle, msUntilNextDaily, randomCode, reviewGame, MOVE_LABELS, score,
} from './engine.js';
import { store } from './store.js';
import {
  $, esc, icon, fmtTime, fmtDuration, timeAgo, toast, sfx, confetti, modal, pegs, avatar, applyTheme,
} from './ui.js';
import { navigate } from './router.js';
import { startGame } from './game.js';
import { ACHIEVEMENTS, unlock } from './achievements.js';
import { fetchServerStatus } from './online.js';

const screen = () => $('#screen');

function tiles(code, cls = '') {
  return `<span class="tiles">${[...code].map((d) => `<span class="tile ${cls}">${d}</span>`).join('')}</span>`;
}

function staticRow(entry, index, length = entry.guess.length) {
  return `<div class="row"><span class="row-num">${index + 1}</span>${tiles(entry.guess)}${pegs(entry.bulls, entry.cows, length)}<span class="row-score"><b>${entry.bulls}B</b> ${entry.cows}C</span></div>`;
}

/* ---------------- Home ---------------- */
export function renderHome() {
  const today = dailyNumber();
  const daily = store.dailyEntry(today);
  const streak = store.dailyStreak(today);
  const games = store.games();
  const wins = games.filter((g) => g.result === 'won').length;
  const name = store.profile().name;
  screen().innerHTML = `
    <section class="home">
      <div class="hero">
        <div class="hero-copy">
          <span class="eyebrow">${icon('bolt', 14)} The classic code-breaking duel</span>
          <h1>Crack the code.<br><em>Beat the world.</em></h1>
          <p>Bulls &amp; Cows is the logic game behind Mastermind. Guess the secret number, read the clues, and outthink friends, strangers and bots.</p>
          <div class="hero-actions">
            <a class="button button-lime button-big" href="#/online">${icon('bolt', 18)} Play online</a>
            <a class="button button-ink button-big" href="#/computer">${icon('bot', 18)} Play the computer</a>
          </div>
          <div class="hero-proof"><span id="live-count"><i class="live-dot"></i> Checking who's online…</span><span>·</span><span>Free · no account</span></div>
        </div>
        <div class="hero-demo" aria-hidden="true">
          <div class="demo-card">
            <div class="demo-head"><span class="mode-chip mode-daily">Live demo</span><span class="mono" id="demo-clock">00:42</span></div>
            <div class="rows" id="demo-rows"></div>
            <div class="demo-legend"><span><i class="peg bull"></i> Bull: right digit, right spot</span><span><i class="peg cow"></i> Cow: right digit, wrong spot</span></div>
          </div>
        </div>
      </div>

      ${name || games.length ? `
      <div class="stat-strip">
        <div class="stat-tile"><span>${icon('stats', 16)} Puzzle rating</span><strong>${store.rating('puzzle')}</strong></div>
        <div class="stat-tile"><span>${icon('bot', 16)} vs Computer</span><strong>${store.rating('computer')}</strong></div>
        <div class="stat-tile"><span>${icon('fire', 16)} Daily streak</span><strong>${streak.current}</strong></div>
        <div class="stat-tile"><span>${icon('trophy', 16)} Wins</span><strong>${wins}</strong></div>
      </div>` : ''}

      <h2 class="section-title">Choose how to play</h2>
      <div class="mode-grid">
        <a class="mode-card daily" href="#/daily">
          <div class="mode-top"><span class="mode-icon">${icon('daily', 24)}</span><span class="mode-badge">#${today}</span></div>
          <h3>Daily Challenge</h3>
          <p>One code. Everyone in the world. Can you crack today's in fewer guesses than your friends?</p>
          <div class="mode-foot">${daily?.finished ? `${daily.solved ? `${icon('check', 15)} Solved in ${daily.guesses.length}` : 'Missed today'} · next in <b class="mono" data-countdown>${fmtDuration(msUntilNextDaily())}</b>` : daily?.guesses?.length ? `In progress · ${daily.guesses.length} guesses` : `${icon('fire', 15)} ${streak.current} day streak`}</div>
        </a>
        <a class="mode-card" href="#/online">
          <div class="mode-top"><span class="mode-icon">${icon('bolt', 24)}</span><span class="mode-badge live">Live</span></div>
          <h3>Quick Match</h3>
          <p>Get paired with a real opponent in seconds. Same code, same clock. Fastest mind wins.</p>
          <div class="mode-foot">1 vs 1 · 3 min blitz</div>
        </a>
        <a class="mode-card" href="#/computer">
          <div class="mode-top"><span class="mode-icon">${icon('bot', 24)}</span><span class="mode-badge">3 bots</span></div>
          <h3>Play vs Computer</h3>
          <p>Take turns cracking each other's code against bots from beginner to merciless.</p>
          <div class="mode-foot">Your rating: ${store.rating('computer')}</div>
        </a>
        <a class="mode-card" href="#/puzzles">
          <div class="mode-top"><span class="mode-icon">${icon('target', 24)}</span><span class="mode-badge">New</span></div>
          <h3>Puzzles</h3>
          <p>The clues leave exactly one possible code. Find it in one shot. Train your deduction.</p>
          <div class="mode-foot">Puzzle streak: ${store.tactics().streak}</div>
        </a>
        <a class="mode-card" href="#/online">
          <div class="mode-top"><span class="mode-icon">${icon('users', 24)}</span><span class="mode-badge">2–8</span></div>
          <h3>Play with friends</h3>
          <p>Create a private room, share the link and race up to seven friends on the same code.</p>
          <div class="mode-foot">Bullet · Blitz · Rapid</div>
        </a>
        <a class="mode-card" href="#/practice">
          <div class="mode-top"><span class="mode-icon">${icon('dice', 24)}</span><span class="mode-badge">Solo</span></div>
          <h3>Practice</h3>
          <p>Unlimited games at your pace. Choose 3, 4 or 5 digits, add a clock, use hints.</p>
          <div class="mode-foot">Puzzle rating: ${store.rating('puzzle')}</div>
        </a>
      </div>

      <div class="split">
        <div class="panel pad">
          <div class="panel-head"><h2 class="panel-title">Meet the bots</h2><a class="text-link" href="#/computer">Challenge one ${icon('arrow', 14)}</a></div>
          <div class="bot-list">${BOTS.map((b) => `<a class="bot-row" href="#/computer?bot=${b.id}" style="--bot:${b.color}"><span class="bot-face">${b.emoji}</span><div><strong>${esc(b.name)} <small>${b.rating}</small></strong><span>${esc(b.tagline)}</span></div>${icon('arrow', 16)}</a>`).join('')}</div>
        </div>
        <div class="panel pad">
          <div class="panel-head"><h2 class="panel-title">How to play</h2><a class="text-link" href="#/learn">Full guide ${icon('arrow', 14)}</a></div>
          <ol class="how-list">
            <li><b>A secret code hides.</b> Four different digits, like <span class="mono">4 2 7 1</span>.</li>
            <li><b>You guess.</b> Each guess earns clues: a <span class="peg-inline bull"></span> <b>bull</b> is a right digit in the right spot; a <span class="peg-inline cow"></span> <b>cow</b> is a right digit in the wrong spot.</li>
            <li><b>Narrow it down.</b> Use the clues to rule codes out. Four bulls and you've cracked it.</li>
          </ol>
          <div class="example">${staticRow({ guess: '1234', bulls: 1, cows: 2 }, 0)}<p class="muted small">Secret <span class="mono">4271</span>: the 2 is a bull, the 1 and 4 are cows.</p></div>
        </div>
      </div>
    </section>`;

  // Animated demo board
  const demo = ['0123', '4567', '1850', '3591', '3518'].map((guess) => ({ guess, ...score('3518', guess) }));
  let step = 0;
  const rowsEl = $('#demo-rows');
  const paint = () => {
    if (!rowsEl) return;
    rowsEl.innerHTML = demo.slice(0, step).map((entry, i) => `<div class="row ${i === step - 1 ? 'reveal' : ''} ${entry.bulls === 4 ? 'solved' : ''}"><span class="row-num">${i + 1}</span>${tiles(entry.guess)}${pegs(entry.bulls, entry.cows, 4)}<span class="row-score"><b>${entry.bulls}B</b> ${entry.cows}C</span></div>`).join('')
      + Array.from({ length: 5 - step }, (_, i) => `<div class="row empty"><span class="row-num">${step + i + 1}</span><span class="tiles">${'<span class="tile"></span>'.repeat(4)}</span></div>`).join('');
  };
  paint();
  const demoTimer = setInterval(() => { step = step >= demo.length + 1 ? 0 : step + 1; paint(); }, 1300);
  let seconds = 42;
  const clockTimer = setInterval(() => {
    seconds = (seconds + 1) % 180;
    const c = $('#demo-clock'); if (c) c.textContent = fmtTime(seconds);
    const cd = $('[data-countdown]'); if (cd) cd.textContent = fmtDuration(msUntilNextDaily());
  }, 1000);

  let alive = true;
  fetchServerStatus().then((status) => {
    if (!alive) return;
    const el = $('#live-count');
    if (!el) return;
    el.innerHTML = status
      ? `<i class="live-dot"></i> ${status.playersOnline >= 2 ? `${status.playersOnline} playing now` : 'Online play is live'}`
      : '<i class="live-dot off"></i> Solo modes always available';
  });

  return () => { alive = false; clearInterval(demoTimer); clearInterval(clockTimer); };
}

/* ---------------- Daily ---------------- */
export function renderDaily() {
  const number = dailyNumber();
  const entry = store.dailyEntry(number);
  return startGame(screen(), {
    mode: 'daily',
    modeLabel: `Daily #${number}`,
    title: 'Daily Challenge',
    caption: 'Same code for everyone today',
    length: 4,
    secret: dailySecret(number),
    dailyNumber: number,
    restore: entry,
    exitTo: '/',
  });
}

/* ---------------- Practice ---------------- */
export function renderPractice() {
  let teardown = null;
  const settings = { length: 4, time: 0 };
  const setup = () => {
    teardown?.();
    teardown = null;
    screen().innerHTML = `
      <section class="page narrow">
        <header class="page-head"><span class="eyebrow">${icon('dice', 14)} Practice</span><h1>Train at your own pace.</h1><p>Unlimited games. Hints are available but turn the game unrated.</p></header>
        <form class="panel pad stack" id="practice-form">
          <div class="form-field"><span class="form-label">Code length</span>
            <div class="segmented">${[3, 4, 5].map((n) => `<label><input type="radio" name="length" value="${n}" ${n === settings.length ? 'checked' : ''}><span><b>${n} digits</b><small>${{ 3: 'Warm-up', 4: 'Classic', 5: 'Expert' }[n]}</small></span></label>`).join('')}</div>
          </div>
          <div class="form-field"><span class="form-label">Clock</span>
            <div class="segmented">${[0, 2, 5, 10].map((m) => `<label><input type="radio" name="time" value="${m}" ${m === settings.time ? 'checked' : ''}><span><b>${m ? `${m} min` : 'None'}</b><small>${m ? 'Timed' : 'Relaxed'}</small></span></label>`).join('')}</div>
          </div>
          <button class="button button-lime button-wide button-big" type="submit">${icon('play', 18)} Start game</button>
        </form>
      </section>`;
    $('#practice-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(event.target);
      settings.length = Number(data.get('length'));
      settings.time = Number(data.get('time'));
      play();
    });
  };
  const play = () => {
    teardown?.();
    teardown = startGame(screen(), {
      mode: 'practice',
      modeLabel: `Practice · ${settings.length} digits`,
      title: settings.time ? `${settings.time} minute challenge` : 'Practice game',
      length: settings.length,
      secret: randomCode(settings.length),
      timeLimitSec: settings.time ? settings.time * 60 : null,
      exitTo: '/practice',
      onAgain: play,
    });
  };
  setup();
  return () => teardown?.();
}

/* ---------------- Computer ---------------- */
export function renderComputer() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  let chosen = BOTS.find((b) => b.id === params.get('bot')) || BOTS[1];
  let teardown = null;
  const setup = () => {
    teardown?.();
    teardown = null;
    screen().innerHTML = `
      <section class="page">
        <header class="page-head"><span class="eyebrow">${icon('bot', 14)} Play vs Computer</span><h1>Pick your opponent.</h1><p>You and the bot each hide a code and take turns guessing. Crack theirs first to win. If you both crack it on the same turn, it's a draw. Your rating: <b>${store.rating('computer')}</b></p></header>
        <div class="bot-picker">${BOTS.map((b) => `
          <button type="button" class="panel bot-option ${b.id === chosen.id ? 'selected' : ''}" data-bot="${b.id}" style="--bot:${b.color}">
            <span class="bot-face big">${b.emoji}</span>
            <strong>${esc(b.name)}</strong>
            <span class="bot-rating">${b.rating}</span>
            <span class="muted small">${esc(b.tagline)}</span>
            <span class="bot-record">${record(b.id)}</span>
          </button>`).join('')}</div>
        <form class="panel pad secret-form" id="bot-form">
          <div>
            <h2 class="panel-title">Your secret code</h2>
            <p class="muted small">${esc(chosen.name)} will try to crack this. Four different digits.</p>
          </div>
          <div class="secret-entry">
            <input class="field code-field big" name="secret" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="????" value="${randomCode(4)}" aria-label="Your secret code">
            <button class="icon-button" type="button" data-act="random" aria-label="Random code">${icon('dice', 20)}</button>
          </div>
          <button class="button button-lime button-big" type="submit">${icon('play', 18)} Play ${esc(chosen.name)}</button>
        </form>
      </section>`;
  };
  function record(id) {
    const games = store.games().filter((g) => g.mode === 'computer' && g.opponent?.id === id);
    if (!games.length) return 'Not played yet';
    const w = games.filter((g) => g.result === 'won').length;
    const d = games.filter((g) => g.result === 'draw').length;
    return `${w}W · ${d}D · ${games.length - w - d}L`;
  }
  const play = (secret) => {
    teardown?.();
    teardown = startGame(screen(), {
      mode: 'computer',
      modeLabel: `vs ${chosen.name} (${chosen.rating})`,
      title: `You vs ${chosen.name}`,
      length: 4,
      secret: randomCode(4),
      playerSecret: secret,
      bot: chosen,
      exitTo: '/computer',
      onAgain: () => play(randomCode(4)),
    });
  };
  const onClick = (event) => {
    const botId = event.target.closest('[data-bot]')?.dataset.bot;
    if (botId) { chosen = BOTS.find((b) => b.id === botId); setup(); return; }
    if (event.target.closest('[data-act="random"]')) $('#bot-form [name="secret"]').value = randomCode(4);
  };
  const onSubmit = (event) => {
    if (event.target.id !== 'bot-form') return;
    event.preventDefault();
    const secret = String(new FormData(event.target).get('secret') || '');
    if (!isValidCode(secret, 4)) { toast('Your secret needs 4 different digits.', 'error'); return; }
    play(secret);
  };
  const onInput = (event) => { if (event.target.name === 'secret') event.target.value = event.target.value.replace(/\D/g, '').slice(0, 4); };
  const root = screen();
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  root.addEventListener('input', onInput);
  setup();
  return () => {
    teardown?.();
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
    root.removeEventListener('input', onInput);
  };
}

/* ---------------- Puzzles ---------------- */
export function renderPuzzles() {
  let puzzle = makePuzzle();
  let answered = false;
  let input = '';
  const render = (feedback = '') => {
    const t = store.tactics();
    screen().innerHTML = `
      <section class="page narrow">
        <header class="page-head row-head">
          <div><span class="eyebrow">${icon('target', 14)} Puzzles</span><h1>Find the only code.</h1><p>These clues leave exactly one possible secret. Work it out and enter it.</p></div>
          <div class="puzzle-stats"><div><span>Rating</span><strong>${store.rating('tactics')}</strong></div><div><span>Streak</span><strong>${t.streak}</strong></div><div><span>Solved</span><strong>${t.solved}</strong></div></div>
        </header>
        <div class="panel board">
          <div class="board-head"><div><h2>Puzzle</h2><span>Difficulty ${puzzle.rating}</span></div><span class="count-chip">${puzzle.history.length} clues</span></div>
          <div class="rows">${puzzle.history.map((e, i) => staticRow(e, i)).join('')}
            <div class="row active ${answered ? '' : ''}"><span class="row-num">?</span><span class="tiles">${Array.from({ length: 4 }, (_, i) => `<span class="tile ${input[i] ? 'filled' : ''} ${!answered && i === input.length ? 'cursor' : ''}">${input[i] || ''}</span>`).join('')}</span><span class="row-hint">${answered ? '' : 'Your answer'}</span></div>
          </div>
        </div>
        ${feedback}
        ${answered ? `<div class="results-actions"><button class="button button-lime button-big" type="button" data-act="next">${icon('arrow', 18)} Next puzzle</button><button class="button button-quiet" type="button" data-act="analyze">${icon('analysis', 16)} Explore in analysis</button></div>` : `
        <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Backspace', '0', 'Enter'].map((k) => k === 'Backspace' ? `<button class="key key-fn" type="button" data-key="Backspace" aria-label="Delete">${icon('backspace', 20)}</button>` : k === 'Enter' ? `<button class="key key-enter" type="button" data-key="Enter" ${input.length === 4 ? '' : 'disabled'}>Submit</button>` : `<button class="key" type="button" data-key="${k}" ${input.includes(k) ? 'disabled' : ''}>${k}</button>`).join('')}</div>
        <div class="center"><button class="link-button" type="button" data-act="giveup">Show solution</button></div>`}
      </section>`;
  };
  const resolveAnswer = (correct, gaveUp = false) => {
    answered = true;
    const delta = eloDelta(store.rating('tactics'), puzzle.rating, correct ? 1 : 0, 20);
    store.adjustRating('tactics', delta);
    store.recordTactic(correct);
    if (correct) { sfx('win'); confetti(); } else sfx('lose');
    if (!gaveUp) input = correct ? input : input;
    render(`<div class="result-banner ${correct ? 'win' : 'loss'}"><div><strong>${correct ? 'Correct!' : gaveUp ? 'Solution' : 'Not quite'}</strong><span>The code was <b class="mono">${puzzle.secret}</b> · rating ${delta >= 0 ? '+' : ''}${delta}</span></div></div>`);
  };
  const press = (key) => {
    if (answered) return;
    if (/^\d$/.test(key) && input.length < 4 && !input.includes(key)) { input += key; sfx('key'); }
    else if (key === 'Backspace') input = input.slice(0, -1);
    else if (key === 'Enter' && input.length === 4) {
      if (!isValidCode(input, 4)) return;
      resolveAnswer(input === puzzle.secret);
      return;
    }
    render();
  };
  const onClick = (event) => {
    const key = event.target.closest('[data-key]')?.dataset.key;
    if (key) { press(key); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'next') { puzzle = makePuzzle(); answered = false; input = ''; render(); }
    if (act === 'giveup') { input = puzzle.secret; resolveAnswer(false, true); }
    if (act === 'analyze') navigate(`/analysis?h=${encodeURIComponent(puzzle.history.map((e) => `${e.guess}-${e.bulls}${e.cows}`).join('.'))}`);
  };
  const onKey = (event) => {
    if (event.target.closest?.('input, textarea, select') || event.metaKey || event.ctrlKey) return;
    if (/^\d$/.test(event.key) || ['Backspace', 'Enter'].includes(event.key)) { event.preventDefault(); press(event.key); }
  };
  const root = screen();
  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  render();
  return () => { root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
}

/* ---------------- Review ---------------- */
export function renderReview({ id }) {
  const game = store.game(id);
  if (!game) {
    screen().innerHTML = `<section class="page narrow center"><h1>Game not found</h1><p class="muted">Reviews are saved in this browser for your last 60 games.</p><a class="button button-ink" href="#/stats">Your games</a></section>`;
    return null;
  }
  screen().innerHTML = '<section class="page"><div class="loading-block"><span class="spinner"></span> Analyzing your game…</div></section>';
  let cancelled = false;
  setTimeout(() => {
    if (cancelled) return;
    const review = reviewGame(game.secret, game.guesses, game.length);
    if (review.accuracy === 100 && game.result === 'won') unlock('perfect');
    const counts = {};
    for (const m of review.moves) counts[m.kind] = (counts[m.kind] || 0) + 1;
    const maxBits = Math.log2(allCodes(game.length).length);
    let selected = review.moves.length - 1;
    const modeName = { daily: `Daily #${game.dailyNumber}`, practice: 'Practice', computer: `vs ${game.opponent?.name}`, online: 'Online match' }[game.mode] || 'Game';
    const draw = () => {
      const move = review.moves[selected];
      const remaining = candidatesFor(review.moves.slice(0, selected + 1).map((m) => ({ guess: m.guess, bulls: m.bulls, cows: m.cows })), game.length);
      screen().innerHTML = `
        <section class="page">
          <header class="page-head row-head">
            <div><span class="eyebrow">${icon('analysis', 14)} Game review · ${esc(modeName)} · ${timeAgo(game.at)}</span><h1>${game.result === 'won' ? 'Cracked' : game.result === 'draw' ? 'Drawn' : 'Missed'} in ${game.guesses.length} ${game.guesses.length === 1 ? 'guess' : 'guesses'}</h1><p>Secret <b class="mono">${esc(game.secret)}</b> · ${fmtTime(game.durationMs / 1000)}</p></div>
            <div class="accuracy"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" class="track"/><circle cx="60" cy="60" r="50" class="fill" style="stroke-dasharray:${(review.accuracy / 100) * 314} 314"/></svg><div><strong>${review.accuracy}</strong><span>Accuracy</span></div></div>
          </header>
          <div class="review-grid">
            <div class="panel pad">
              <div class="panel-head"><h2 class="panel-title">Your guesses</h2><span class="muted small">Click a guess to inspect it</span></div>
              <div class="review-moves">${review.moves.map((m, i) => `
                <button type="button" class="review-move ${i === selected ? 'selected' : ''}" data-move="${i}">
                  <span class="row-num">${i + 1}</span>${tiles(m.guess)}${pegs(m.bulls, m.cows, game.length)}
                  <span class="move-badge kind-${m.kind}">${MOVE_LABELS[m.kind].symbol} ${MOVE_LABELS[m.kind].label}</span>
                </button>`).join('')}</div>
            </div>
            <aside class="stack">
              <div class="panel pad move-detail">
                <span class="move-badge kind-${move.kind} big">${MOVE_LABELS[move.kind].symbol} ${MOVE_LABELS[move.kind].label}</span>
                <h3>Guess ${selected + 1}: <span class="mono">${move.guess}</span> → ${move.bulls}B ${move.cows}C</h3>
                <p>${esc(move.note)}</p>
                <div class="detail-stats">
                  <div><span>Codes before</span><strong>${move.before}</strong></div>
                  <div><span>Codes after</span><strong>${move.after}</strong></div>
                  <div><span>Info gained</span><strong>${move.bits.toFixed(1)} bits</strong></div>
                </div>
                ${move.kind !== 'best' && move.kind !== 'brilliant' && move.before > 1 ? `<p class="best-line">${icon('bulb', 15)} Stronger: <b class="mono">${move.bestGuess}</b> would leave about ${move.bestExpected.toFixed(1)} codes on average (yours: ${move.expected.toFixed(1)}).</p>` : ''}
                <div class="remaining"><span class="form-label">Still possible after this guess (${remaining.length})</span><div class="code-cloud">${remaining.slice(0, 48).map((c) => `<span class="mono ${c === game.secret ? 'hit' : ''}">${c}</span>`).join('')}${remaining.length > 48 ? `<span class="muted">+${remaining.length - 48} more</span>` : ''}</div></div>
              </div>
              <div class="panel pad">
                <h2 class="panel-title">Summary</h2>
                <div class="kind-summary">${Object.keys(MOVE_LABELS).map((k) => `<div><span class="move-badge kind-${k}">${MOVE_LABELS[k].symbol}</span><span>${MOVE_LABELS[k].label}</span><b>${counts[k] || 0}</b></div>`).join('')}</div>
                <div class="info-chart" aria-label="Codes remaining after each guess">${review.moves.map((m, i) => `<div class="bar" title="After guess ${i + 1}: ${m.after} codes"><i style="height:${Math.max(4, (Math.log2(Math.max(m.after, 1)) / maxBits) * 100)}%"></i><span>${i + 1}</span></div>`).join('')}</div>
                <p class="muted small">Bars show how many codes were still possible after each guess (log scale).</p>
              </div>
              <div class="results-actions"><a class="button button-ink" href="#/${{ daily: 'daily', practice: 'practice', computer: 'computer', online: 'online' }[game.mode] || ''}">${icon('refresh', 16)} Play again</a><a class="button button-quiet" href="#/stats">All games</a></div>
            </aside>
          </div>
        </section>`;
    };
    draw();
    screen().addEventListener('click', onClick);
    function onClick(event) {
      const i = event.target.closest('[data-move]')?.dataset.move;
      if (i !== undefined) { selected = Number(i); draw(); }
    }
    cleanupClick = () => screen().removeEventListener('click', onClick);
  }, 30);
  let cleanupClick = null;
  return () => { cancelled = true; cleanupClick?.(); };
}

/* ---------------- Analysis ---------------- */
export function renderAnalysis() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  let length = 4;
  let history = [];
  const preset = params.get('h');
  if (preset) {
    history = preset.split('.').map((part) => {
      const [guess, r] = part.split('-');
      return { guess, bulls: Number(r?.[0]), cows: Number(r?.[1]) };
    }).filter((e) => isValidCode(e.guess, e.guess.length));
    if (history[0]) length = history[0].guess.length;
  }
  let suggestion = null;
  const render = () => {
    const candidates = candidatesFor(history, length);
    screen().innerHTML = `
      <section class="page">
        <header class="page-head"><span class="eyebrow">${icon('analysis', 14)} Analysis board</span><h1>Let the solver think.</h1><p>Enter guesses and the clues they got. See every code that's still possible and the strongest next guess. Great for studying, or settling arguments.</p></header>
        <div class="review-grid">
          <div class="panel pad">
            <div class="panel-head"><h2 class="panel-title">Clues</h2>
              <div class="segmented small">${[3, 4, 5].map((n) => `<label><input type="radio" name="alen" value="${n}" ${n === length ? 'checked' : ''}><span><b>${n}</b></span></label>`).join('')}</div>
            </div>
            <div class="rows">${history.map((e, i) => `<div class="row">${`<span class="row-num">${i + 1}</span>`}${tiles(e.guess)}${pegs(e.bulls, e.cows, length)}<span class="row-score"><b>${e.bulls}B</b> ${e.cows}C</span><button class="icon-button small" type="button" data-remove="${i}" aria-label="Remove">${icon('x', 14)}</button></div>`).join('') || '<div class="rows-empty">No clues yet. Add a guess below.</div>'}</div>
            <form class="analysis-form" id="analysis-form">
              <input class="field code-field" name="guess" inputmode="numeric" maxlength="${length}" placeholder="${'0'.repeat(length)}" autocomplete="off" aria-label="Guess" required>
              <label class="mini-select"><span>Bulls</span><select class="field" name="bulls">${Array.from({ length: length + 1 }, (_, i) => `<option>${i}</option>`).join('')}</select></label>
              <label class="mini-select"><span>Cows</span><select class="field" name="cows">${Array.from({ length: length + 1 }, (_, i) => `<option>${i}</option>`).join('')}</select></label>
              <button class="button button-ink" type="submit">Add</button>
            </form>
            ${history.length ? '<button class="link-button" type="button" data-act="clear">Clear all</button>' : ''}
          </div>
          <aside class="stack">
            <div class="panel pad">
              <div class="big-number"><strong>${candidates.length}</strong><span>${candidates.length === 1 ? 'code fits' : 'codes fit'} the clues</span></div>
              ${candidates.length === 0 ? '<p class="error-text">No code fits these clues. Check for a typo.</p>' : ''}
              ${candidates.length === 1 ? `<p class="best-line">${icon('check', 15)} Solved: the code must be <b class="mono">${candidates[0]}</b>.</p>` : ''}
              ${candidates.length > 1 ? `<button class="button button-lime button-wide" type="button" data-act="suggest">${icon('bulb', 16)} Suggest the best guess</button>${suggestion ? `<p class="best-line">Try <b class="mono">${suggestion.guess}</b>: on average it leaves ${suggestion.expected.toFixed(2)} codes.</p>` : ''}` : ''}
            </div>
            <div class="panel pad">
              <span class="form-label">Possible codes</span>
              <div class="code-cloud">${candidates.slice(0, 120).map((c) => `<span class="mono">${c}</span>`).join('')}${candidates.length > 120 ? `<span class="muted">+${candidates.length - 120} more</span>` : ''}</div>
            </div>
          </aside>
        </div>
      </section>`;
  };
  const root = screen();
  const onSubmit = (event) => {
    if (event.target.id !== 'analysis-form') return;
    event.preventDefault();
    const data = new FormData(event.target);
    const guess = String(data.get('guess'));
    const bulls = Number(data.get('bulls'));
    const cows = Number(data.get('cows'));
    if (!isValidCode(guess, length)) { toast(`Enter ${length} different digits.`, 'error'); return; }
    if (bulls + cows > length || (bulls === length - 1 && cows === 1)) { toast('That clue is impossible.', 'error'); return; }
    history.push({ guess, bulls, cows });
    suggestion = null;
    render();
    $('#analysis-form [name="guess"]')?.focus();
  };
  const onClick = (event) => {
    const remove = event.target.closest('[data-remove]')?.dataset.remove;
    if (remove !== undefined) { history.splice(Number(remove), 1); suggestion = null; render(); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'clear') { history = []; suggestion = null; render(); }
    if (act === 'suggest') { suggestion = bestGuess(candidatesFor(history, length), length); render(); }
  };
  const onChange = (event) => {
    if (event.target.name === 'alen') { length = Number(event.target.value); history = []; suggestion = null; render(); }
  };
  const onInput = (event) => { if (event.target.name === 'guess') event.target.value = event.target.value.replace(/\D/g, '').slice(0, length); };
  root.addEventListener('submit', onSubmit);
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  render();
  return () => {
    root.removeEventListener('submit', onSubmit);
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
    root.removeEventListener('input', onInput);
  };
}

/* ---------------- Learn ---------------- */
export function renderLearn() {
  const lessons = [
    {
      title: 'The goal',
      body: `<p>Someone (or something) hides a <b>secret code</b>: four <b>different</b> digits from 0 to 9. A leading zero is fine, so <span class="mono">0718</span> is a valid code. There are exactly <b>5,040</b> possible codes.</p><p>You crack it by guessing. Every guess earns clues that tell you how close you were.</p>`,
    },
    {
      title: 'Bulls and cows',
      body: `<p>A <span class="peg-inline bull"></span> <b>bull</b> is a correct digit in the correct position. A <span class="peg-inline cow"></span> <b>cow</b> is a correct digit in the wrong position. The clues never tell you <i>which</i> digits they are; that's your job.</p>
        <div class="example">${staticRow({ guess: '1234', bulls: 1, cows: 2 }, 0)}</div>
        <p class="muted small">Secret <span class="mono">4271</span>. The <b>2</b> is in the right spot (bull). The <b>1</b> and <b>4</b> are in the code but elsewhere (cows). The <b>3</b> isn't in the code at all.</p>`,
    },
    {
      title: 'A strong opening',
      body: `<p>Start with <span class="mono">0123</span>, then <span class="mono">4567</span>. Together they test eight digits. Add up the bulls and cows from both guesses: four minus that total is how many of <b>8</b> and <b>9</b> are in the code.</p>
        <div class="example">${staticRow({ guess: '0123', bulls: 0, cows: 2 }, 0)}${staticRow({ guess: '4567', bulls: 1, cows: 0 }, 1)}</div>
        <p class="muted small">2 + 1 = 3, so exactly one of 8 or 9 is in the secret.</p>`,
    },
    {
      title: 'Zeroes are gold',
      body: `<p>A guess that scores <b>0 bulls, 0 cows</b> feels bad, but it's great news: four digits are gone for good. A <b>4-digit total</b> (like 1B 3C) is even better: you now know all four digits and only need their order.</p><p>Turn on <b>auto-notes</b> in Settings and the notes pad will mark these for you.</p>`,
    },
    {
      title: 'Think like the solver',
      body: `<p>The best guess isn't always one that could be the answer. Strong players pick guesses that <b>split the remaining codes into many small groups</b>, so whatever the clue, few codes are left.</p><p>Game Review grades every guess against the solver: <span class="move-badge kind-best">★ Best</span> <span class="move-badge kind-excellent">! Excellent</span> <span class="move-badge kind-good">✓ Good</span> <span class="move-badge kind-inaccuracy">?! Inaccuracy</span> <span class="move-badge kind-mistake">? Mistake</span> <span class="move-badge kind-blunder">?? Blunder</span>.</p>`,
    },
    {
      title: 'Winning online',
      body: `<p>In online rooms everyone cracks the <b>same</b> code against the same clock. Rankings go by <b>fewest guesses</b>; if that's tied, the faster solve wins. Solved players are locked in and can watch the rest race. Send a reaction to cheer, or to rattle them.</p>`,
    },
  ];
  screen().innerHTML = `
    <section class="page">
      <header class="page-head"><span class="eyebrow">${icon('learn', 14)} Learn</span><h1>From first guess to grandmaster.</h1><p>Six short lessons. Then put them to work in Puzzles, where the clues always lead to exactly one code.</p></header>
      <div class="lesson-grid">${lessons.map((l, i) => `<article class="panel pad lesson"><span class="lesson-num">${String(i + 1).padStart(2, '0')}</span><h2>${l.title}</h2>${l.body}</article>`).join('')}</div>
      <div class="cta-band"><div><h2>Ready to test yourself?</h2><p>Puzzles train your deduction. Practice lets you play at your own pace.</p></div><div class="hero-actions"><a class="button button-lime" href="#/puzzles">${icon('target', 16)} Try a puzzle</a><a class="button button-ink" href="#/practice">${icon('dice', 16)} Practice game</a></div></div>
    </section>`;
  return null;
}

/* ---------------- Stats / profile ---------------- */
export function renderStats() {
  const games = store.games();
  const wins = games.filter((g) => g.result === 'won');
  const fourWins = wins.filter((g) => g.length === 4);
  const avg = fourWins.length ? (fourWins.reduce((s, g) => s + g.guesses.length, 0) / fourWins.length).toFixed(1) : '–';
  const best = fourWins.length ? Math.min(...fourWins.map((g) => g.guesses.length)) : '–';
  const streak = store.dailyStreak(dailyNumber());
  const dist = {};
  for (const g of fourWins) { const k = Math.min(g.guesses.length, 10); dist[k] = (dist[k] || 0) + 1; }
  const maxDist = Math.max(1, ...Object.values(dist));
  const unlocked = store.achievements();
  const name = store.profile().name || 'Guest player';
  const modeLabel = { daily: 'Daily', practice: 'Practice', computer: 'Computer', online: 'Online' };
  screen().innerHTML = `
    <section class="page">
      <header class="profile-head panel pad">
        ${avatar(name, 'xl')}
        <div class="profile-ident">
          <form id="name-form" class="name-form"><input class="field name-input" name="name" maxlength="20" value="${esc(store.profile().name)}" placeholder="Choose a name" aria-label="Your name"><button class="button button-small button-quiet" type="submit">Save</button></form>
          <p class="muted small">Playing since ${new Date(store.profile().joinedAt).toLocaleDateString()} · stats are saved in this browser</p>
        </div>
        <div class="rating-cards">
          ${[['puzzle', 'Puzzle', 'dice'], ['computer', 'vs Computer', 'bot'], ['tactics', 'Puzzles', 'target']].map(([k, label, ic]) => `<div class="rating-card"><span>${icon(ic, 15)} ${label}</span><strong>${store.rating(k)}</strong><small>Peak ${store.get().peak[k]}</small></div>`).join('')}
        </div>
      </header>
      <div class="stat-strip">
        <div class="stat-tile"><span>Games</span><strong>${games.length}</strong></div>
        <div class="stat-tile"><span>Win rate</span><strong>${games.length ? Math.round((wins.length / games.length) * 100) : 0}%</strong></div>
        <div class="stat-tile"><span>Avg guesses</span><strong>${avg}</strong></div>
        <div class="stat-tile"><span>Best solve</span><strong>${best}</strong></div>
        <div class="stat-tile"><span>Daily streak</span><strong>${streak.current} <small>best ${streak.best}</small></strong></div>
      </div>
      <div class="split">
        <div class="panel pad">
          <h2 class="panel-title">Guess distribution <small class="muted">4-digit wins</small></h2>
          <div class="distribution">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => `<div class="dist-row"><span>${k === 10 ? '10+' : k}</span><i style="width:${Math.max(4, ((dist[k] || 0) / maxDist) * 100)}%">${dist[k] || 0}</i></div>`).join('')}</div>
        </div>
        <div class="panel pad">
          <h2 class="panel-title">Achievements <small class="muted">${Object.keys(unlocked).length} / ${ACHIEVEMENTS.length}</small></h2>
          <div class="achievements">${ACHIEVEMENTS.map((a) => `<div class="achievement ${unlocked[a.id] ? 'on' : ''}" title="${esc(a.desc)}"><span>${a.icon}</span><strong>${esc(a.name)}</strong><small>${esc(a.desc)}</small></div>`).join('')}</div>
        </div>
      </div>
      <div class="panel pad">
        <div class="panel-head"><h2 class="panel-title">Recent games</h2><span class="muted small">Last ${games.length} saved</span></div>
        ${games.length ? `<div class="games-table">${games.slice(0, 30).map((g) => `
          <a class="game-line" href="#/review/${g.id}">
            <span class="mode-chip mode-${g.mode}">${modeLabel[g.mode] || g.mode}</span>
            <span class="game-opp">${g.opponent?.name ? `vs ${esc(g.opponent.name)}` : `${g.length} digits`}</span>
            <span class="tag ${g.result === 'won' ? 'tag-win' : g.result === 'draw' ? '' : 'tag-loss'}">${g.result === 'won' ? 'Won' : g.result === 'draw' ? 'Draw' : 'Lost'}</span>
            <span class="mono">${g.guesses.length} guesses</span>
            <span class="mono muted">${fmtTime(g.durationMs / 1000)}</span>
            <span class="${g.ratingDelta > 0 ? 'up' : g.ratingDelta < 0 ? 'down' : 'muted'} mono">${g.ratingDelta ? `${g.ratingDelta > 0 ? '+' : ''}${g.ratingDelta}` : '–'}</span>
            <span class="muted small">${timeAgo(g.at)}</span>
            <span class="review-link">${icon('analysis', 15)} Review</span>
          </a>`).join('')}</div>` : `<div class="empty-state"><p>No games yet. Your history and reviews will show up here.</p><a class="button button-lime" href="#/daily">Play today's Daily</a></div>`}
      </div>
    </section>`;
  const form = $('#name-form');
  const onSubmit = (event) => { event.preventDefault(); store.setName(new FormData(form).get('name')); toast('Name saved.', 'success'); renderStats(); };
  form.addEventListener('submit', onSubmit);
  return null;
}

/* ---------------- Settings ---------------- */
export function renderSettings() {
  const s = store.settings();
  const toggle = (key, label, desc) => `<label class="setting"><div><strong>${label}</strong><span>${desc}</span></div><input type="checkbox" class="switch" data-setting="${key}" ${s[key] ? 'checked' : ''}></label>`;
  screen().innerHTML = `
    <section class="page narrow">
      <header class="page-head"><span class="eyebrow">${icon('settings', 14)} Settings</span><h1>Make it yours.</h1></header>
      <div class="panel pad stack">
        <div class="setting"><div><strong>Theme</strong><span>Light, dark, or follow your device.</span></div>
          <div class="segmented small">${['system', 'light', 'dark'].map((t) => `<label><input type="radio" name="theme" value="${t}" ${s.theme === t ? 'checked' : ''}><span><b>${t[0].toUpperCase() + t.slice(1)}</b></span></label>`).join('')}</div>
        </div>
        ${toggle('sound', 'Sound effects', 'Clicks, chimes and fanfare.')}
        ${toggle('autoNotes', 'Auto-notes', 'Rule out digits automatically after a 0-clue guess, and mark them in after a full-total guess.')}
        ${toggle('keypad', 'On-screen keypad on desktop', 'Always shown on phones. Your keyboard always works too.')}
      </div>
      <div class="panel pad stack">
        <div class="setting"><div><strong>Install the app</strong><span>Play offline from your home screen or desktop.</span></div><button class="button button-small button-quiet" type="button" data-act="install">${icon('download', 15)} Install</button></div>
        <div class="setting"><div><strong>Export your data</strong><span>Download your stats and game history as JSON.</span></div><button class="button button-small button-quiet" type="button" data-act="export">${icon('download', 15)} Export</button></div>
        <div class="setting"><div><strong>Reset everything</strong><span>Erase ratings, history and achievements on this device.</span></div><button class="button button-small button-danger" type="button" data-act="reset">Reset</button></div>
      </div>
      <p class="muted small center">Keyboard: type digits, <kbd>Backspace</kbd> to delete, <kbd>Enter</kbd> to guess, <kbd>Esc</kbd> to clear.</p>
    </section>`;
  const root = screen();
  const onChange = (event) => {
    const key = event.target.dataset.setting;
    if (key) { store.setSetting(key, event.target.checked); document.body.classList.toggle('hide-keypad', !store.settings().keypad); toast('Saved.', 'success'); }
    if (event.target.name === 'theme') { store.setSetting('theme', event.target.value); applyTheme(); }
  };
  const onClick = (event) => {
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'export') {
      const blob = new Blob([store.exportData()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bulls-cows-data.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    if (act === 'install') {
      const prompt = window.__installPrompt;
      if (prompt) { prompt.prompt(); window.__installPrompt = null; }
      else toast('Use your browser menu: "Install app" or "Add to Home Screen".');
    }
    if (act === 'reset') {
      const box = modal('<div class="confirm"><h2>Reset everything?</h2><p>This erases your ratings, game history, streaks and achievements on this device. It can\'t be undone.</p><div class="summary-actions"><button class="button button-quiet" type="button" data-close>Cancel</button><button class="button button-danger" type="button" data-confirm>Erase my data</button></div></div>');
      box.el.querySelector('[data-confirm]').addEventListener('click', () => { store.reset(); box.close(); applyTheme(); toast('All data erased.'); navigate('/'); });
    }
  };
  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);
  return () => { root.removeEventListener('change', onChange); root.removeEventListener('click', onClick); };
}

export function renderNotFound() {
  screen().innerHTML = `<section class="page narrow center"><div class="not-found"><span class="mono">4 0 4</span><h1>0 bulls, 0 cows.</h1><p class="muted">That page isn't in the code. Try one of these instead.</p><div class="hero-actions center"><a class="button button-lime" href="#/">Home</a><a class="button button-quiet" href="#/daily">Daily Challenge</a></div></div></section>`;
  return null;
}

export { score };
