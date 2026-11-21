// Online play: Quick Match, private rooms, live matches, reactions and rematches.
import { isValidCode } from './engine.js';
import { store } from './store.js';
import {
  $, esc, icon, fmtTime, toast, sfx, confetti, copyText, avatar, pegs, keepRowVisible,
} from './ui.js';
import { navigate } from './router.js';
import { unlock } from './achievements.js';

const API_BASE = String(window.BULLS_COWS_API_BASE || '').replace(/\/+$/, '');
const REACTIONS = ['👍', '🔥', '😂', '😮', '😤', '🧠', '👏', '🐂'];
const TIME_CONTROLS = [
  { minutes: 1, label: 'Bullet' },
  { minutes: 2, label: 'Bullet' },
  { minutes: 3, label: 'Blitz' },
  { minutes: 5, label: 'Blitz' },
  { minutes: 10, label: 'Rapid' },
];
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method, headers, cache: 'no-store',
      body: body ? JSON.stringify({ ...body, token }) : undefined,
    });
  } catch {
    throw new Error('Can\'t reach the game server. It may be waking up — try again in a few seconds.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
  return result;
}

// Older servers only send the last 18 guesses, newest first. Fill in the newer fields.
function normalize(room) {
  if (!Array.isArray(room.history)) room.history = [...(room.self?.guesses || [])].reverse();
  if (!Array.isArray(room.reactions)) room.reactions = [];
  return room;
}

const tokenKey = (code) => `bulls-cows:${code}`;
function saveToken(code, token) { try { sessionStorage.setItem(tokenKey(code), token); } catch { /* ignore */ } }
function loadToken(code) { try { return sessionStorage.getItem(tokenKey(code)); } catch { return null; } }
function dropToken(code) { try { sessionStorage.removeItem(tokenKey(code)); } catch { /* ignore */ } }

export async function fetchServerStatus() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(`${API_BASE}/api/health`, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error();
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function nameField(id = 'name') {
  return `<label class="form-field"><span class="form-label">Your name</span><input class="field" id="${id}" name="name" autocomplete="nickname" maxlength="20" placeholder="e.g. Alex" value="${esc(store.profile().name)}" required></label>`;
}

function readName(form) {
  const name = String(new FormData(form).get('name') || '').trim().slice(0, 20) || 'Player';
  store.setName(name);
  return name;
}

export function renderOnlineHub(screen, { presetCode = '' } = {}) {
  screen.innerHTML = `
    <section class="page">
      <header class="page-head">
        <span class="eyebrow">${icon('globe', 14)} Play online</span>
        <h1>Race real people.</h1>
        <p>Everyone in a room cracks the same secret code. Fewest guesses wins; ties go to the faster solve.</p>
        <div class="server-status" id="server-status"><i></i> Checking the game server…</div>
      </header>
      <div class="online-grid">
        <form class="panel online-card feature" id="quick-form">
          <div class="online-card-icon">${icon('bolt', 26)}</div>
          <h2>Quick Match</h2>
          <p>Get paired with the next player looking for a game. 1 vs 1 · 3 minute blitz.</p>
          ${nameField('quick-name')}
          <button class="button button-lime button-wide" type="submit">${icon('bolt', 16)} Find an opponent</button>
        </form>
        <form class="panel online-card" id="create-form">
          <div class="online-card-icon">${icon('users', 26)}</div>
          <h2>Challenge friends</h2>
          <p>Create a private room and share the link. Up to 8 players.</p>
          ${nameField('create-name')}
          <label class="form-field"><span class="form-label">Players</span>
            <select class="field" name="maxPlayers">${Array.from({ length: 7 }, (_, i) => i + 2).map((n) => `<option value="${n}" ${n === 2 ? 'selected' : ''}>${n} players</option>`).join('')}</select>
          </label>
          <div class="form-field"><span class="form-label">Time control</span>
            <div class="segmented">${TIME_CONTROLS.map((t) => `<label><input type="radio" name="durationMinutes" value="${t.minutes}" ${t.minutes === 3 ? 'checked' : ''}><span><b>${t.minutes} min</b><small>${t.label}</small></span></label>`).join('')}</div>
          </div>
          <button class="button button-ink button-wide" type="submit">Create room ${icon('arrow', 16)}</button>
        </form>
        <form class="panel online-card" id="join-form">
          <div class="online-card-icon">${icon('target', 26)}</div>
          <h2>Join with a code</h2>
          <p>Got a 6-character code from a friend? Jump in before the match starts.</p>
          ${nameField('join-name')}
          <label class="form-field"><span class="form-label">Room code</span><input class="field code-field" name="code" autocomplete="off" maxlength="6" placeholder="ABC234" value="${esc(presetCode)}" required></label>
          <button class="button button-quiet button-wide" type="submit">Join room ${icon('arrow', 16)}</button>
        </form>
      </div>
    </section>`;

  const statusEl = $('#server-status');
  let disposed = false;
  const check = async (attempt = 0) => {
    const status = await fetchServerStatus();
    if (disposed) return;
    if (status) {
      statusEl.className = 'server-status ok';
      statusEl.innerHTML = `<i></i> Online · ${status.playersOnline ?? 0} playing now · ${status.liveMatches ?? 0} live ${status.liveMatches === 1 ? 'match' : 'matches'}`;
    } else {
      statusEl.className = 'server-status warn';
      statusEl.innerHTML = attempt < 4 ? '<i></i> Waking up the game server… this can take up to a minute.' : '<i></i> The game server isn\'t answering. Solo, Daily and vs Computer still work.';
      if (attempt < 4) setTimeout(() => check(attempt + 1), 8000);
    }
  };
  check();

  const busy = (form, value) => { form.querySelectorAll('button').forEach((b) => { b.disabled = value; }); };

  const onSubmit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const data = new FormData(form);
    busy(form, true);
    try {
      const name = readName(form);
      let result;
      if (form.id === 'quick-form') {
        result = await api('/api/quickplay', { method: 'POST', body: { name } });
      } else if (form.id === 'create-form') {
        result = await api('/api/rooms', { method: 'POST', body: { name, maxPlayers: Number(data.get('maxPlayers')), durationMinutes: Number(data.get('durationMinutes')) } });
      } else {
        const code = String(data.get('code') || '').toUpperCase().replace(/\s+/g, '');
        if (!CODE_RE.test(code)) throw new Error('Enter the 6-character room code.');
        result = await api(`/api/rooms/${code}/join`, { method: 'POST', body: { name } });
      }
      saveToken(result.room.code, result.playerToken);
      navigate(`/room/${result.room.code}`);
    } catch (error) {
      toast(error.message, 'error');
      busy(form, false);
    }
  };
  const onInput = (event) => {
    if (event.target.name === 'code') event.target.value = event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6);
  };
  screen.addEventListener('submit', onSubmit);
  screen.addEventListener('input', onInput);
  return () => {
    disposed = true;
    screen.removeEventListener('submit', onSubmit);
    screen.removeEventListener('input', onInput);
  };
}

export function renderRoom(screen, code) {
  code = String(code || '').toUpperCase();
  const token = loadToken(code);
  if (!token) return renderInvite(screen, code);

  let room = null;
  let stream = null;
  let clock = null;
  let disposed = false;
  let input = '';
  let notes = {};
  let lastStatus = null;
  let lastGuessCount = 0;
  let submitting = false;
  const seenReactions = new Set();
  const waitingSince = Date.now();

  screen.innerHTML = '<section class="page"><div class="loading-block"><span class="spinner"></span> Connecting to room…</div></section>';

  function connect() {
    stream?.close();
    stream = new EventSource(`${API_BASE}/api/rooms/${code}/events?token=${encodeURIComponent(token)}`);
    const onEvent = async (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.room && typeof payload.room === 'object') apply(payload.room);
        else apply((await api(`/api/rooms/${code}`, { token })).room);
      } catch (error) {
        if (error.message) toast(error.message, 'error');
      }
    };
    stream.onmessage = onEvent;
    stream.addEventListener('update', onEvent);
    stream.onerror = () => {
      if (disposed) return;
      // EventSource retries on its own; make sure the room still exists.
      api(`/api/rooms/${code}`, { token }).catch((error) => {
        if (/not found|no longer/i.test(error.message)) {
          stream?.close();
          dropToken(code);
          toast('This room has closed.', 'error');
          navigate('/online');
        }
      });
    };
  }

  function apply(next) {
    normalize(next);
    const previous = room;
    room = next;
    if (lastStatus !== room.status) {
      if (room.status === 'playing' && lastStatus === 'waiting') { sfx('notify'); toast('The match has started. Good luck!'); }
      if (room.status === 'finished') onFinished();
      lastStatus = room.status;
    }
    const mine = room.history || [];
    if (mine.length > lastGuessCount) {
      const latest = mine[mine.length - 1];
      if (latest && previous) sfx(latest.bulls === 4 ? 'win' : latest.bulls > 0 ? 'bull' : 'submit');
      if (latest?.bulls === 4 && previous) confetti();
      if (store.settings().autoNotes) {
        for (const g of mine.slice(lastGuessCount)) {
          if (g.bulls + g.cows === 0) for (const d of g.value) notes[d] = 1;
          if (g.bulls + g.cows === 4) {
            for (let d = 0; d <= 9; d += 1) if (!g.value.includes(String(d))) notes[d] = 1;
            for (const d of g.value) if (notes[d] !== 1) notes[d] = 2;
          }
        }
      }
      lastGuessCount = mine.length;
    }
    for (const reaction of room.reactions || []) {
      if (seenReactions.has(reaction.id)) continue;
      seenReactions.add(reaction.id);
      if (previous && Date.now() - reaction.at < 8000) floatReaction(reaction);
    }
    render();
  }

  function onFinished() {
    clearInterval(clock);
    const me = room.players.find((p) => p.isYou);
    const flag = `bulls-cows:saved:${room.code}`;
    let saved = false;
    try { saved = Boolean(sessionStorage.getItem(flag)); } catch { /* ignore */ }
    if (!saved && room.secret && room.history?.length) {
      const won = me?.rank === 1 && me?.solved;
      const record = store.addGame({
        mode: 'online',
        length: 4,
        secret: room.secret,
        guesses: room.history.map((g) => g.value),
        result: me?.solved ? 'won' : 'lost',
        reason: me?.forfeited ? 'resign' : me?.solved ? 'solved' : 'timeout',
        durationMs: me?.solveSeconds != null ? me.solveSeconds * 1000 : room.durationMinutes * 60000,
        ratingDelta: 0,
        place: me?.rank,
        players: room.players.length,
        opponent: { name: room.players.filter((p) => !p.isYou).map((p) => p.name).join(', ') || 'Room' },
        roomCode: room.code,
      });
      try { sessionStorage.setItem(flag, record.id); } catch { /* ignore */ }
      if (won && room.players.length > 1) unlock('online-win');
    }
  }

  function savedRecordId() {
    try { return sessionStorage.getItem(`bulls-cows:saved:${code}`); } catch { return null; }
  }

  function floatReaction(reaction) {
    let layer = $('#reaction-overlay');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'reaction-overlay';
      layer.className = 'reaction-overlay';
      document.body.append(layer);
    }
    const el = document.createElement('div');
    el.className = 'float-reaction';
    el.style.left = `${15 + Math.random() * 70}%`;
    el.innerHTML = `<span>${esc(reaction.emoji)}</span><small>${esc(reaction.name)}</small>`;
    layer.append(el);
    setTimeout(() => el.remove(), 2600);
  }

  function standings() {
    return room.players.map((p) => {
      const state = p.forfeited ? 'Left' : p.solved ? `Solved · ${fmtTime(p.solveSeconds)}` : `${p.guessCount} ${p.guessCount === 1 ? 'guess' : 'guesses'}`;
      return `<div class="standing ${p.isYou ? 'you' : ''} ${p.solved ? 'solved' : ''}">
        <span class="standing-rank">${p.rank ? p.rank : '–'}</span>
        ${avatar(p.name)}
        <span class="standing-name">${esc(p.name)}${p.isYou ? ' <small>you</small>' : ''}${p.isHost && room.status === 'waiting' ? ' <small>host</small>' : ''}</span>
        <span class="standing-state">${state}</span>
      </div>`;
    }).join('');
  }

  function reactionBar() {
    return `<div class="reaction-bar">${REACTIONS.map((e) => `<button type="button" data-react="${e}" aria-label="React ${e}">${e}</button>`).join('')}</div>`;
  }

  function render() {
    if (disposed || !room) return;
    if (room.status === 'waiting') renderLobby();
    else if (room.status === 'playing') renderMatch();
    else renderResults();
  }

  function renderLobby() {
    const share = `${location.origin}${location.pathname}#/room/${room.code}`;
    if (room.isPublic) {
      screen.innerHTML = `
        <section class="page narrow center">
          <div class="searching">
            <div class="radar"><span></span><span></span><span></span>${icon('bolt', 30)}</div>
            <h1>Finding an opponent…</h1>
            <p>You'll be matched with the next player who hits Quick Match. The game starts automatically.</p>
            <div class="search-time mono" id="search-time">${fmtTime((Date.now() - waitingSince) / 1000)}</div>
            <p class="muted small">Tip: share <b>bullscows.xyz</b> with a friend and both press Quick Match.</p>
            <button class="button button-quiet" type="button" data-act="leave">Cancel</button>
          </div>
        </section>`;
      clearInterval(clock);
      clock = setInterval(() => { const el = $('#search-time'); if (el) el.textContent = fmtTime((Date.now() - waitingSince) / 1000); }, 1000);
      return;
    }
    const canStart = room.self.isHost && room.players.length >= 2;
    screen.innerHTML = `
      <section class="page">
        <header class="room-head">
          <div>
            <span class="eyebrow">${icon('users', 14)} Lobby · ${room.players.length} of ${room.maxPlayers}</span>
            <h1>Waiting for players <span class="live-dot"></span></h1>
            <p class="muted">${room.maxPlayers} players · ${room.durationMinutes} minute clock · 4 unique digits</p>
          </div>
          <div class="room-code-box"><span>Room code</span><strong class="mono">${esc(room.code)}</strong><button class="icon-button" type="button" data-act="copy-code" aria-label="Copy code">${icon('copy', 18)}</button></div>
        </header>
        <div class="lobby-grid">
          <div class="panel pad">
            <h2 class="panel-title">Players</h2>
            <div class="standings">${standings()}${Array.from({ length: Math.max(0, room.maxPlayers - room.players.length) }, () => '<div class="standing empty"><span class="standing-rank">+</span><span class="avatar ghost"></span><span class="standing-name muted">Waiting for a challenger…</span></div>').join('')}</div>
          </div>
          <aside class="stack">
            <div class="panel pad invite-card">
              <h2 class="panel-title">Invite friends</h2>
              <div class="share-link mono">${esc(share)}</div>
              <button class="button button-lime button-wide" type="button" data-act="copy-link">${icon('copy', 16)} Copy invite link</button>
            </div>
            <div class="panel pad">
              ${room.self.isHost
                ? `<button class="button button-ink button-wide" type="button" data-act="start" ${canStart ? '' : 'disabled'}>${icon('play', 16)} Start match</button><p class="muted small">${canStart ? 'The clock starts for everyone at once.' : 'You need at least one more player.'} The room also starts when it's full.</p>`
                : '<p class="waiting-line"><span class="spinner small"></span> Waiting for the host to start…</p>'}
              <button class="button button-quiet button-wide" type="button" data-act="leave" style="margin-top:10px">Leave room</button>
            </div>
          </aside>
        </div>
      </section>`;
  }

  function renderMatch() {
    const remaining = Math.max(0, Math.ceil((room.expiresAt - Date.now()) / 1000));
    const me = room.players.find((p) => p.isYou);
    const locked = room.self.solved || room.self.forfeited;
    const mine = room.history || [];
    const rows = mine.map((g, i) => `
      <div class="row ${i === mine.length - 1 ? 'reveal' : ''} ${g.bulls === 4 ? 'solved' : ''}">
        <span class="row-num">${i + 1}</span>
        <span class="tiles">${[...g.value].map((d, j) => `<span class="tile ${notes[d] === 1 ? 'note-out' : ''} ${notes[d] === 2 ? 'note-in' : ''}" style="--i:${j}">${d}</span>`).join('')}</span>
        ${pegs(g.bulls, g.cows, 4)}
        <span class="row-score"><b>${g.bulls}B</b> ${g.cows}C</span>
      </div>`);
    if (!locked) {
      rows.push(`<div class="row active"><span class="row-num">${mine.length + 1}</span><span class="tiles">${Array.from({ length: 4 }, (_, i) => `<span class="tile ${input[i] ? 'filled' : ''} ${i === input.length ? 'cursor' : ''}">${input[i] || ''}</span>`).join('')}</span><span class="row-hint">${input.length === 4 ? 'Press Enter' : 'Type a guess'}</span></div>`);
    }
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'enter'];
    screen.innerHTML = `
      <section class="game">
        <header class="game-top">
          <div class="game-title"><span class="mode-chip mode-online">${room.isPublic ? 'Quick Match' : `Room ${esc(room.code)}`}</span><h1>Crack the shared code</h1></div>
          <div class="clock-inline ${remaining <= 30 ? 'urgent' : ''}" id="match-clock">${icon('clock', 18)} <span>${fmtTime(remaining)}</span></div>
        </header>
        <div class="game-grid">
          <div class="game-main">
            ${room.self.solved ? `<div class="result-banner win"><div><strong>You cracked it!</strong><span>${mine.length} guesses · place ${me?.rank ?? '–'} so far. Watch the others race.</span></div></div>` : ''}
            ${room.self.forfeited ? '<div class="result-banner loss"><div><strong>You left this match</strong><span>Results appear when it ends.</span></div></div>' : ''}
            <div class="panel board">
              <div class="board-head"><div><h2>Your board</h2><span>Only you can see your guesses</span></div><span class="count-chip">${mine.length} ${mine.length === 1 ? 'guess' : 'guesses'}</span></div>
              <div class="rows" id="my-rows">${rows.join('')}</div>
            </div>
            ${locked ? '' : `<div class="keypad">${keys.map((k) => {
              if (k === 'back') return `<button class="key key-fn" type="button" data-key="Backspace" aria-label="Delete">${icon('backspace', 20)}</button>`;
              if (k === 'enter') return `<button class="key key-enter" type="button" data-key="Enter" ${input.length === 4 && !submitting ? '' : 'disabled'}>Guess</button>`;
              return `<button class="key ${notes[k] === 1 ? 'note-out' : ''} ${notes[k] === 2 ? 'note-in' : ''}" type="button" data-key="${k}" ${input.includes(k) ? 'disabled' : ''}>${k}</button>`;
            }).join('')}</div>`}
          </div>
          <aside class="game-side">
            <div class="panel side-card" style="position:relative">
              <div class="side-head"><h3>Live standings</h3><span class="live-dot"></span></div>
              <div class="standings compact">${standings()}</div>
              ${reactionBar()}
            </div>
            <div class="panel side-card">
              <div class="side-head"><h3>Notes</h3><button class="link-button" type="button" data-act="clear-notes">Clear</button></div>
              <div class="notes-grid">${Array.from({ length: 10 }, (_, d) => `<button type="button" class="note ${notes[d] === 1 ? 'out' : ''} ${notes[d] === 2 ? 'in' : ''}" data-note="${d}">${d}</button>`).join('')}</div>
            </div>
            <div class="side-actions"><button class="button button-quiet" type="button" data-act="leave">${icon('flag', 16)} Leave match</button></div>
          </aside>
        </div>
      </section>`;
    keepRowVisible($('#my-rows'));
    startClock();
  }

  function startClock() {
    clearInterval(clock);
    clock = setInterval(() => {
      const el = $('#match-clock');
      if (!el || !room?.expiresAt) return;
      const left = Math.max(0, Math.ceil((room.expiresAt - Date.now()) / 1000));
      el.querySelector('span').textContent = fmtTime(left);
      el.classList.toggle('urgent', left <= 30);
    }, 250);
  }

  function renderResults() {
    const winners = room.players.filter((p) => p.rank === 1 && p.solved);
    const me = room.players.find((p) => p.isYou);
    const iWon = winners.some((p) => p.isYou);
    const title = winners.length > 1 ? 'Dead even!' : iWon ? 'You win!' : winners[0] ? `${esc(winners[0].name)} wins` : 'Time\'s up';
    const recordId = savedRecordId();
    screen.innerHTML = `
      <section class="page">
        <div class="results-hero ${iWon ? 'win' : ''}">
          <span class="eyebrow">${icon('trophy', 14)} Match complete · ${room.isPublic ? 'Quick Match' : `Room ${esc(room.code)}`}</span>
          <h1>${title}</h1>
          <p>${winners[0] ? `Cracked in ${winners[0].guessCount} guesses and ${fmtTime(winners[0].solveSeconds)}.` : 'Nobody solved the code before the clock ran out.'}</p>
          <div class="secret-reveal">The secret was ${[...(room.secret || '????')].map((d) => `<span class="tile solved-tile">${d}</span>`).join('')}</div>
        </div>
        <div class="panel results-table">
          <div class="results-row head"><span>#</span><span>Player</span><span>Guesses</span><span>Time</span><span>Result</span></div>
          ${room.players.map((p) => `<div class="results-row ${p.isYou ? 'you' : ''}"><span class="mono">${p.rank ?? '–'}</span><span class="results-player">${avatar(p.name)} ${esc(p.name)}${p.isYou ? ' <small>you</small>' : ''}</span><span class="mono">${p.guessCount}</span><span class="mono">${p.solved ? fmtTime(p.solveSeconds) : '–'}</span><span>${p.forfeited ? '<span class="tag">Left</span>' : p.rank === 1 && p.solved ? '<span class="tag tag-win">Winner</span>' : p.solved ? '<span class="tag tag-good">Solved</span>' : '<span class="tag">Time up</span>'}</span></div>`).join('')}
        </div>
        ${room.rematch && room.rematch.by !== me?.name ? `<div class="rematch-offer">${icon('refresh', 18)} <b>${esc(room.rematch.by)}</b> wants a rematch! <button class="button button-small button-lime" type="button" data-act="rematch">Accept</button></div>` : ''}
        <div class="results-actions">
          ${recordId ? `<button class="button button-lime" type="button" data-act="review">${icon('analysis', 16)} Review my game</button>` : ''}
          <button class="button button-ink" type="button" data-act="rematch">${icon('refresh', 16)} ${room.rematch ? 'Join rematch' : 'Rematch'}</button>
          <button class="button button-quiet" type="button" data-act="new">${icon('bolt', 16)} New opponent</button>
          <button class="button button-quiet" type="button" data-act="home">Home</button>
        </div>
      </section>`;
  }

  async function submitGuess() {
    if (submitting || room?.status !== 'playing') return;
    if (!isValidCode(input, 4)) { toast('Use 4 different digits.', 'error'); sfx('error'); return; }
    if ((room.history || []).some((g) => g.value === input)) { toast('You already tried that one.', 'error'); sfx('error'); return; }
    submitting = true;
    const guess = input;
    try {
      const result = await api(`/api/rooms/${code}/guess`, { method: 'POST', token, body: { guess } });
      input = '';
      apply(result.room);
    } catch (error) {
      toast(error.message, 'error');
      sfx('error');
    } finally {
      submitting = false;
      render();
    }
  }

  async function leave() {
    try { await api(`/api/rooms/${code}/leave`, { method: 'POST', token, body: {} }); } catch { /* room may have expired */ }
    dropToken(code);
    navigate('/online');
  }

  function press(key) {
    if (room?.status !== 'playing' || room.self.solved || room.self.forfeited) return;
    if (/^\d$/.test(key)) {
      if (input.length >= 4 || input.includes(key)) return;
      input += key; sfx('key');
    } else if (key === 'Backspace') input = input.slice(0, -1);
    else if (key === 'Escape') input = '';
    else if (key === 'Enter') { submitGuess(); return; }
    render();
  }

  const onKey = (event) => {
    if (event.target.closest?.('input, textarea, select') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^\d$/.test(event.key) || ['Backspace', 'Enter', 'Escape'].includes(event.key)) {
      if (room?.status === 'playing') { event.preventDefault(); press(event.key); }
    }
  };

  const onClick = async (event) => {
    const key = event.target.closest('[data-key]')?.dataset.key;
    if (key) { press(key); return; }
    const note = event.target.closest('[data-note]')?.dataset.note;
    if (note !== undefined) { notes[note] = ((notes[note] || 0) + 1) % 3; render(); return; }
    const emoji = event.target.closest('[data-react]')?.dataset.react;
    if (emoji) {
      try { await api(`/api/rooms/${code}/react`, { method: 'POST', token, body: { emoji } }); } catch (error) { toast(error.message, 'error'); }
      return;
    }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    const control = event.target.closest('[data-act]');
    if (act === 'copy-code') copyText(room.code, 'Room code copied.');
    else if (act === 'copy-link') copyText(`${location.origin}${location.pathname}#/room/${room.code}`, 'Invite link copied.');
    else if (act === 'clear-notes') { notes = {}; render(); }
    else if (act === 'leave') leave();
    else if (act === 'home') navigate('/');
    else if (act === 'new') navigate('/online');
    else if (act === 'review') { const id = savedRecordId(); if (id) navigate(`/review/${id}`); }
    else if (act === 'start') {
      control.disabled = true;
      try { apply((await api(`/api/rooms/${code}/start`, { method: 'POST', token, body: {} })).room); } catch (error) { toast(error.message, 'error'); control.disabled = false; }
    } else if (act === 'rematch') {
      control.disabled = true;
      try {
        const result = await api(`/api/rooms/${code}/rematch`, { method: 'POST', token, body: {} });
        saveToken(result.room.code, result.playerToken);
        navigate(`/room/${result.room.code}`);
      } catch (error) { toast(error.message, 'error'); control.disabled = false; }
    }
  };

  screen.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);

  api(`/api/rooms/${code}`, { token })
    .then((result) => { if (!disposed) { normalize(result.room); lastStatus = result.room.status; lastGuessCount = (result.room.history || []).length; (result.room.reactions || []).forEach((r) => seenReactions.add(r.id)); apply(result.room); connect(); } })
    .catch((error) => {
      if (disposed) return;
      dropToken(code);
      toast(error.message, 'error');
      renderInvite(screen, code);
    });

  return () => {
    disposed = true;
    stream?.close();
    clearInterval(clock);
    screen.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
  };
}

function renderInvite(screen, code) {
  screen.innerHTML = `
    <section class="page narrow">
      <div class="panel pad invite-join">
        <span class="eyebrow">${icon('users', 14)} You've been challenged</span>
        <h1>Join room <span class="mono">${esc(code)}</span></h1>
        <p class="muted">Enter your name to take a seat. You can join any time before the match starts.</p>
        <form id="invite-form" class="stack">
          ${nameField('invite-name')}
          <button class="button button-lime button-wide" type="submit">Join the challenge ${icon('arrow', 16)}</button>
        </form>
        <p class="muted small">New to the game? <a class="text-link" href="#/learn">Learn the rules in 1 minute</a>.</p>
      </div>
    </section>`;
  const form = $('#invite-form');
  const onSubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const name = readName(form);
      const result = await api(`/api/rooms/${code}/join`, { method: 'POST', body: { name } });
      saveToken(result.room.code, result.playerToken);
      navigate(`/room/${result.room.code}`, { replace: true });
    } catch (error) {
      toast(error.message, 'error');
      button.disabled = false;
    }
  };
  form.addEventListener('submit', onSubmit);
  return () => form.removeEventListener('submit', onSubmit);
}
