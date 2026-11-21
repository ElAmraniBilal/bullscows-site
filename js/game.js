// The single-device game: Daily, Practice and Play vs Computer.
import {
  score, isValidCode, botGuess, eloDelta, parFor, candidatesFor, msUntilNextDaily,
} from './engine.js';
import { store } from './store.js';
import {
  $, esc, icon, fmtTime, fmtDuration, toast, sfx, confetti, modal, shareText, pegs, keepRowVisible,
} from './ui.js';
import { navigate } from './router.js';
import { checkAchievements } from './achievements.js';

export function startGame(screen, config) {
  const length = config.length || 4;
  const state = {
    guesses: (config.restore?.guesses || []).map((guess) => ({ guess, ...score(config.secret, guess) })),
    input: '',
    notes: {},
    hints: [],
    status: 'playing',
    startedAt: config.restore?.startedAt || Date.now(),
    botHistory: [],
    botThinking: false,
    botLine: config.bot ? pick(config.bot.lines.start) : '',
    lastRevealed: -1,
    finishedRecord: null,
  };
  let clock = null;
  let botTimer = null;
  let disposed = false;

  if (config.restore?.finished) state.status = config.restore.solved ? 'won' : 'lost';
  if (store.settings().autoNotes) for (const entry of state.guesses) autoNote(entry);

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  function autoNote(entry) {
    if (!store.settings().autoNotes) return;
    const total = entry.bulls + entry.cows;
    if (total === 0) for (const d of entry.guess) state.notes[d] = 1;
    if (total === length) {
      for (let d = 0; d <= 9; d += 1) if (!entry.guess.includes(String(d))) state.notes[d] = 1;
      for (const d of entry.guess) if (state.notes[d] !== 1) state.notes[d] = 2;
    }
  }

  const timeLeft = () => (config.timeLimitSec ? Math.max(0, config.timeLimitSec - (Date.now() - state.startedAt) / 1000) : null);

  function boardMarkup(history, { interactive, title, caption, secretShown }) {
    const rows = history.map((entry, index) => `
      <div class="row ${interactive && index === state.lastRevealed ? 'reveal' : ''} ${entry.bulls === length ? 'solved' : ''}">
        <span class="row-num">${index + 1}</span>
        <span class="tiles">${[...entry.guess].map((d, i) => `<span class="tile ${interactive && state.notes[d] === 1 ? 'note-out' : ''} ${interactive && state.notes[d] === 2 ? 'note-in' : ''}" style="--i:${i}">${d}</span>`).join('')}</span>
        ${pegs(entry.bulls, entry.cows, length)}
        <span class="row-score"><b>${entry.bulls}B</b> ${entry.cows}C</span>
      </div>`);
    if (interactive && state.status === 'playing') {
      rows.push(`
        <div class="row active">
          <span class="row-num">${history.length + 1}</span>
          <span class="tiles">${Array.from({ length }, (_, i) => `<span class="tile ${state.input[i] ? 'filled' : ''} ${i === state.input.length ? 'cursor' : ''}">${state.input[i] || ''}</span>`).join('')}</span>
          <span class="row-hint">${state.input.length === length ? 'Press Enter' : 'Type a guess'}</span>
        </div>`);
    }
    const minRows = interactive ? 7 : 0;
    for (let i = rows.length; i < minRows; i += 1) {
      rows.push(`<div class="row empty"><span class="row-num">${i + 1}</span><span class="tiles">${Array.from({ length }, () => '<span class="tile"></span>').join('')}</span></div>`);
    }
    return `
      <div class="board-head"><div><h2>${title}</h2><span>${caption}</span></div>${secretShown ? `<span class="secret-chip">${icon('eye', 14)} ${esc(secretShown)}</span>` : `<span class="count-chip">${history.length} ${history.length === 1 ? 'guess' : 'guesses'}</span>`}</div>
      <div class="rows" ${interactive ? 'id="my-rows"' : 'id="bot-rows"'}>${rows.join('') || '<div class="rows-empty">No guesses yet.</div>'}</div>`;
  }

  function keypadMarkup() {
    if (state.status !== 'playing') return '';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'enter'];
    return `<div class="keypad ${store.settings().keypad ? '' : 'compact'}" role="group" aria-label="Number pad">${keys.map((k) => {
      if (k === 'back') return `<button class="key key-fn" type="button" data-key="Backspace" aria-label="Delete">${icon('backspace', 20)}</button>`;
      if (k === 'enter') return `<button class="key key-enter" type="button" data-key="Enter" ${state.input.length === length ? '' : 'disabled'}>Guess</button>`;
      const used = state.input.includes(k);
      return `<button class="key ${state.notes[k] === 1 ? 'note-out' : ''} ${state.notes[k] === 2 ? 'note-in' : ''}" type="button" data-key="${k}" ${used ? 'disabled' : ''}>${k}</button>`;
    }).join('')}</div>`;
  }

  function notesMarkup() {
    return `<div class="panel side-card">
      <div class="side-head"><h3>Notes</h3><button class="link-button" type="button" data-act="clear-notes">Clear</button></div>
      <p class="side-copy">Tap a digit: once to rule it out, twice to mark it in.</p>
      <div class="notes-grid">${Array.from({ length: 10 }, (_, d) => `<button type="button" class="note ${state.notes[d] === 1 ? 'out' : ''} ${state.notes[d] === 2 ? 'in' : ''}" data-note="${d}" aria-label="Digit ${d}">${d}</button>`).join('')}</div>
      ${state.hints.length ? `<div class="hint-list">${state.hints.map((h) => `<span>${icon('bulb', 14)} Position ${h.pos + 1} is <b>${h.digit}</b></span>`).join('')}</div>` : ''}
    </div>`;
  }

  function sideMarkup() {
    const left = timeLeft();
    const elapsed = (Date.now() - state.startedAt) / 1000;
    const remaining = state.status === 'playing' && state.guesses.length ? candidatesFor(state.guesses, length).length : null;
    const botCard = config.bot ? `
      <div class="panel bot-card" style="--bot:${config.bot.color}">
        <div class="bot-ident"><span class="bot-face">${config.bot.emoji}</span><div><strong>${esc(config.bot.name)}</strong><span>Rating ${config.bot.rating}</span></div></div>
        <div class="speech">${state.botThinking ? '<span class="dots"><i></i><i></i><i></i></span>' : esc(state.botLine)}</div>
      </div>` : '';
    return `
      ${botCard}
      <div class="panel side-card clock-card">
        <div class="clock-label">${left !== null ? 'Time left' : 'Time'}</div>
        <div class="clock-value ${left !== null && left <= 30 ? 'urgent' : ''}" id="game-clock">${fmtTime(left !== null ? left : elapsed)}</div>
        <div class="clock-meta"><span>${length} digits</span><span>Par ${parFor(length)}</span>${remaining !== null && config.mode === 'practice' ? `<span>${remaining} possible</span>` : ''}</div>
      </div>
      ${notesMarkup()}
      <div class="side-actions">
        ${config.mode === 'practice' && state.status === 'playing' ? `<button class="button button-quiet" type="button" data-act="hint" ${state.hints.length >= length - 1 ? 'disabled' : ''}>${icon('bulb', 16)} Hint</button>` : ''}
        ${state.status === 'playing' && config.mode !== 'daily' ? `<button class="button button-quiet" type="button" data-act="resign">${icon('flag', 16)} Resign</button>` : ''}
        ${state.status !== 'playing' ? `<button class="button button-ink" type="button" data-act="summary">${icon('trophy', 16)} Results</button>` : ''}
      </div>`;
  }

  function render() {
    if (disposed) return;
    const myCaption = config.bot ? `Crack ${esc(config.bot.name)}'s code` : esc(config.caption || 'Find the hidden code');
    screen.innerHTML = `
      <section class="game ${config.bot ? 'with-bot' : ''}">
        <header class="game-top">
          <button class="icon-button" type="button" data-act="exit" aria-label="Back">${icon('back', 20)}</button>
          <div class="game-title"><span class="mode-chip mode-${config.mode}">${esc(config.modeLabel)}</span><h1>${esc(config.title)}</h1></div>
          ${config.mode === 'daily' && state.status !== 'playing' ? `<span class="next-daily">Next in <b id="daily-countdown">${fmtDuration(msUntilNextDaily())}</b></span>` : ''}
        </header>
        <div class="game-grid">
          <div class="game-main">
            ${state.status !== 'playing' ? resultBanner() : ''}
            <div class="panel board">${boardMarkup(state.guesses, { interactive: true, title: 'Your board', caption: myCaption, secretShown: state.status !== 'playing' ? config.secret : '' })}</div>
            ${keypadMarkup()}
            ${config.bot ? `<div class="panel board bot-board">${boardMarkup(state.botHistory, { interactive: false, title: `${esc(config.bot.name)}'s board`, caption: 'Trying to crack your code', secretShown: config.playerSecret })}</div>` : ''}
          </div>
          <aside class="game-side">${sideMarkup()}</aside>
        </div>
      </section>`;
    keepRowVisible($('#my-rows'));
    keepRowVisible($('#bot-rows'));
    state.lastRevealed = -1;
  }

  function resultBanner() {
    const r = state.finishedRecord;
    const won = state.status === 'won';
    const draw = state.status === 'draw';
    const head = draw ? 'Draw!' : won ? 'Cracked it!' : 'Not this time';
    const sub = won || draw
      ? `${state.guesses.length} ${state.guesses.length === 1 ? 'guess' : 'guesses'} · ${fmtTime((r?.durationMs || 0) / 1000)}`
      : `The code was ${config.secret}`;
    return `<div class="result-banner ${won ? 'win' : draw ? 'draw' : 'loss'}">
      <div><strong>${head}</strong><span>${sub}${r?.ratingDelta ? ` · rating ${r.ratingDelta > 0 ? '+' : ''}${r.ratingDelta}` : ''}</span></div>
      <div class="banner-actions">
        ${r ? `<button class="button button-small button-lime" type="button" data-act="review">${icon('analysis', 15)} Game review</button>` : ''}
        ${config.mode === 'daily' ? `<button class="button button-small button-ink" type="button" data-act="share">${icon('share', 15)} Share</button>` : `<button class="button button-small button-ink" type="button" data-act="again">${icon('refresh', 15)} Play again</button>`}
      </div>
    </div>`;
  }

  function shareMessage() {
    const lines = state.guesses.map((entry) => '🟩'.repeat(entry.bulls) + '🟨'.repeat(entry.cows) + '⬛'.repeat(length - entry.bulls - entry.cows));
    const scoreText = state.status === 'won' ? `${state.guesses.length} guesses` : 'X';
    return `Bulls & Cows Daily #${config.dailyNumber} · ${scoreText}\n${lines.join('\n')}\nbullscows.xyz`;
  }

  function persistDaily() {
    if (config.mode !== 'daily') return;
    store.setDaily(config.dailyNumber, {
      guesses: state.guesses.map((g) => g.guess),
      startedAt: state.startedAt,
      finished: state.status !== 'playing',
      solved: state.status === 'won',
      recordId: state.finishedRecord?.id || store.dailyEntry(config.dailyNumber)?.recordId,
    });
  }

  function finish(status, reason) {
    if (state.status !== 'playing') return;
    state.status = status;
    clearInterval(clock);
    clearTimeout(botTimer);
    const durationMs = Date.now() - state.startedAt;
    let ratingDelta = 0;
    const assisted = state.hints.length > 0;
    if (config.mode === 'computer') {
      const result = status === 'won' ? 1 : status === 'draw' ? 0.5 : 0;
      ratingDelta = eloDelta(store.rating('computer'), config.bot.rating, result);
      store.adjustRating('computer', ratingDelta);
      state.botLine = pick(config.bot.lines[status === 'won' ? 'lose' : status === 'lost' ? 'win' : 'good']);
    } else if (!assisted && reason !== 'resign-unrated') {
      const par = parFor(length);
      const result = status === 'won' ? Math.max(0, Math.min(1, 0.5 + (par - state.guesses.length) * 0.25)) : 0;
      ratingDelta = eloDelta(store.rating('puzzle'), 1200 + (length - 4) * 150, result, 24);
      store.adjustRating('puzzle', ratingDelta);
    }
    state.finishedRecord = store.addGame({
      mode: config.mode,
      length,
      secret: config.secret,
      guesses: state.guesses.map((g) => g.guess),
      result: status,
      reason,
      durationMs,
      ratingDelta,
      assisted,
      opponent: config.bot ? { id: config.bot.id, name: config.bot.name, rating: config.bot.rating } : null,
      botGuesses: config.bot ? state.botHistory.map((g) => g.guess) : undefined,
      playerSecret: config.playerSecret,
      dailyNumber: config.dailyNumber,
      timeLimitSec: config.timeLimitSec || null,
    });
    persistDaily();
    if (status === 'won') { sfx('win'); confetti(); } else if (status === 'lost') sfx('lose');
    render();
    startDailyCountdown();
    checkAchievements(state.finishedRecord);
    setTimeout(() => { if (!disposed) showSummary(); }, status === 'won' ? 900 : 500);
  }

  function showSummary() {
    const r = state.finishedRecord;
    if (!r) return;
    const won = r.result === 'won';
    const draw = r.result === 'draw';
    const ratingKind = config.mode === 'computer' ? 'computer' : 'puzzle';
    const dist = config.mode === 'daily' ? dailyDistribution() : '';
    const { el, close } = modal(`
      <div class="summary ${won ? 'win' : draw ? 'draw' : 'loss'}">
        <div class="summary-badge">${won ? icon('trophy', 30) : draw ? '½' : icon('flag', 28)}</div>
        <h2>${draw ? 'It\'s a draw' : won ? (config.bot ? `You beat ${esc(config.bot.name)}!` : 'Code cracked!') : config.bot && r.reason !== 'resign' && r.reason !== 'timeout' ? `${esc(config.bot.name)} wins` : r.reason === 'timeout' ? 'Out of time' : 'Game over'}</h2>
        <p class="summary-sub">The secret was <b class="mono">${esc(config.secret)}</b></p>
        <div class="summary-stats">
          <div><span>Guesses</span><strong>${r.guesses.length}</strong></div>
          <div><span>Time</span><strong>${fmtTime(r.durationMs / 1000)}</strong></div>
          <div><span>${config.mode === 'computer' ? 'vs Computer' : 'Puzzle'} rating</span><strong>${store.rating(ratingKind)} <em class="${r.ratingDelta >= 0 ? 'up' : 'down'}">${r.assisted ? 'hint used' : `${r.ratingDelta >= 0 ? '+' : ''}${r.ratingDelta}`}</em></strong></div>
        </div>
        ${dist}
        <div class="summary-actions">
          <button class="button button-lime" type="button" data-sum="review">${icon('analysis', 16)} Game review</button>
          ${config.mode === 'daily' ? `<button class="button button-ink" type="button" data-sum="share">${icon('share', 16)} Share result</button>` : `<button class="button button-ink" type="button" data-sum="again">${icon('refresh', 16)} Play again</button>`}
        </div>
        ${config.mode === 'daily' ? `<p class="summary-next">Next Daily in <b class="mono" id="daily-countdown-modal">${fmtDuration(msUntilNextDaily())}</b></p>` : ''}
      </div>`);
    el.addEventListener('click', (event) => {
      const action = event.target.closest('[data-sum]')?.dataset.sum;
      if (!action) return;
      if (action === 'share') { shareText(shareMessage()); return; }
      close();
      if (action === 'review') navigate(`/review/${r.id}`);
      if (action === 'again') config.onAgain?.();
    });
  }

  function dailyDistribution() {
    const games = store.games().filter((g) => g.mode === 'daily');
    const buckets = {};
    for (const g of games) {
      const k = g.result === 'won' ? Math.min(g.guesses.length, 10) : 'X';
      buckets[k] = (buckets[k] || 0) + 1;
    }
    const keys = [3, 4, 5, 6, 7, 8, 9, 10, 'X'];
    const max = Math.max(1, ...Object.values(buckets));
    const streak = store.dailyStreak(config.dailyNumber);
    return `<div class="distribution">
      <div class="dist-head"><span>Your Daily record</span><span>${icon('fire', 14)} ${streak.current} streak · best ${streak.best}</span></div>
      ${keys.map((k) => `<div class="dist-row ${state.status === 'won' && Math.min(state.guesses.length, 10) === k ? 'me' : ''}"><span>${k === 10 ? '10+' : k === 3 ? '≤3' : k}</span><i style="width:${Math.max(6, ((buckets[k] || 0) / max) * 100)}%">${buckets[k] || 0}</i></div>`).join('')}
    </div>`;
  }

  function startDailyCountdown() {
    if (config.mode !== 'daily') return;
    clearInterval(clock);
    clock = setInterval(() => {
      const text = fmtDuration(msUntilNextDaily());
      const a = $('#daily-countdown'); if (a) a.textContent = text;
      const b = $('#daily-countdown-modal'); if (b) b.textContent = text;
    }, 1000);
  }

  function submit() {
    if (state.status !== 'playing' || state.botThinking) return;
    const guess = state.input;
    if (!isValidCode(guess, length)) {
      sfx('error');
      shakeActive();
      toast(`Use ${length} different digits.`, 'error');
      return;
    }
    if (state.guesses.some((g) => g.guess === guess)) {
      sfx('error');
      shakeActive();
      toast('You already tried that one.', 'error');
      return;
    }
    const entry = { guess, ...score(config.secret, guess), at: Date.now() };
    state.guesses.push(entry);
    state.lastRevealed = state.guesses.length - 1;
    state.input = '';
    autoNote(entry);
    sfx(entry.bulls > 0 ? 'bull' : 'submit');
    persistDaily();
    const solved = entry.bulls === length;
    if (config.bot) {
      state.botLine = solved ? 'Hmm…' : entry.bulls + entry.cows >= length - 1 ? 'You\'re getting close…' : state.botLine;
      botTurn(solved);
      render();
      return;
    }
    if (solved) finish('won', 'solved');
    else render();
  }

  function botTurn(playerSolved) {
    state.botThinking = true;
    render();
    const delay = 650 + Math.random() * 700;
    botTimer = setTimeout(() => {
      if (disposed || state.status !== 'playing') return;
      const guess = botGuess(config.bot, state.botHistory, length);
      const entry = { guess, ...score(config.playerSecret, guess) };
      state.botHistory.push(entry);
      state.botThinking = false;
      const botSolved = entry.bulls === length;
      if (!botSolved && !playerSolved) {
        state.botLine = pick(entry.bulls + entry.cows >= 3 ? config.bot.lines.good : entry.bulls + entry.cows <= 1 ? config.bot.lines.bad : [state.botLine]);
      }
      if (playerSolved && botSolved) finish('draw', 'both-solved');
      else if (playerSolved) finish('won', 'solved');
      else if (botSolved) finish('lost', 'bot-solved');
      else render();
    }, delay);
  }

  function shakeActive() {
    const row = $('.row.active');
    if (!row) return;
    row.classList.remove('shake');
    void row.offsetWidth;
    row.classList.add('shake');
  }

  function press(key) {
    if (state.status !== 'playing') return;
    if (/^\d$/.test(key)) {
      if (state.input.length >= length || state.input.includes(key)) { if (state.input.includes(key)) shakeActive(); return; }
      state.input += key;
      sfx('key');
      render();
    } else if (key === 'Backspace') {
      state.input = state.input.slice(0, -1);
      render();
    } else if (key === 'Escape') {
      state.input = '';
      render();
    } else if (key === 'Enter') submit();
  }

  function onKey(event) {
    if (event.target.closest?.('input, textarea, select') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (document.querySelector('.modal-backdrop')) return;
    if (/^\d$/.test(event.key) || ['Backspace', 'Enter', 'Escape'].includes(event.key)) {
      event.preventDefault();
      press(event.key);
    }
  }

  function onClick(event) {
    const key = event.target.closest('[data-key]')?.dataset.key;
    if (key) { press(key); return; }
    const note = event.target.closest('[data-note]')?.dataset.note;
    if (note !== undefined) {
      state.notes[note] = ((state.notes[note] || 0) + 1) % 3;
      render();
      return;
    }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'exit') navigate(config.exitTo || '/');
    else if (act === 'clear-notes') { state.notes = {}; render(); }
    else if (act === 'hint') {
      const open = Array.from({ length }, (_, i) => i).filter((i) => !state.hints.some((h) => h.pos === i));
      if (open.length <= 1) return;
      const pos = open[Math.floor(Math.random() * open.length)];
      state.hints.push({ pos, digit: config.secret[pos] });
      state.notes[config.secret[pos]] = 2;
      toast('Hint used: this game won\'t change your rating.');
      render();
    } else if (act === 'resign') {
      const confirmBox = modal(`<div class="confirm"><h2>Resign this game?</h2><p>${config.bot ? `${esc(config.bot.name)} will take the win.` : 'The code will be revealed.'}</p><div class="summary-actions"><button class="button button-quiet" data-close type="button">Keep playing</button><button class="button button-danger" type="button" data-confirm>Resign</button></div></div>`);
      confirmBox.el.querySelector('[data-confirm]').addEventListener('click', () => { confirmBox.close(); finish('lost', 'resign'); });
    } else if (act === 'summary') showSummary();
    else if (act === 'review' && state.finishedRecord) navigate(`/review/${state.finishedRecord.id}`);
    else if (act === 'share') shareText(shareMessage());
    else if (act === 'again') config.onAgain?.();
  }

  screen.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);

  if (state.status === 'playing') {
    clock = setInterval(() => {
      const el = $('#game-clock');
      const left = timeLeft();
      if (left !== null && left <= 0) { finish('lost', 'timeout'); return; }
      if (!el) return;
      el.textContent = fmtTime(left !== null ? left : (Date.now() - state.startedAt) / 1000);
      if (left !== null) {
        el.classList.toggle('urgent', left <= 30);
        if (left <= 10 && Math.abs(left - Math.round(left)) < 0.13) sfx('tick');
      }
    }, 250);
  } else {
    state.finishedRecord = store.game(store.dailyEntry(config.dailyNumber)?.recordId) || null;
  }

  render();
  if (state.status !== 'playing') startDailyCountdown();

  return () => {
    disposed = true;
    clearInterval(clock);
    clearTimeout(botTimer);
    screen.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
  };
}
