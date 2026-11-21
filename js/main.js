import { route, startRouter, onRouteChange, navigate } from './router.js';
import { store } from './store.js';
import { $, $$, icon, LOGO, applyTheme, esc, avatar } from './ui.js';
import {
  renderHome, renderDaily, renderPractice, renderComputer, renderPuzzles, renderReview,
  renderAnalysis, renderLearn, renderStats, renderSettings, renderNotFound,
} from './pages.js';
import { renderOnlineHub, renderRoom } from './online.js';
import { dailyNumber } from './engine.js';

const NAV = [
  { path: '/', label: 'Home', icon: 'home' },
  { path: '/daily', label: 'Daily', icon: 'daily' },
  { path: '/online', label: 'Play Online', icon: 'bolt', match: ['/online', '/room'] },
  { path: '/computer', label: 'vs Computer', icon: 'bot' },
  { path: '/puzzles', label: 'Puzzles', icon: 'target' },
  { path: '/practice', label: 'Practice', icon: 'dice' },
  { path: '/learn', label: 'Learn', icon: 'learn' },
  { path: '/analysis', label: 'Analysis', icon: 'analysis' },
  { path: '/stats', label: 'Profile', icon: 'stats', match: ['/stats', '/review'] },
];
const MOBILE_NAV = ['/', '/daily', '/online', '/computer', '/stats'];

function renderShell() {
  const name = store.profile().name;
  const daily = store.dailyEntry(dailyNumber());
  $('#sidebar').innerHTML = `
    <a class="brand" href="#/" aria-label="Bulls and Cows home"><span class="brand-mark">${LOGO}</span><span class="brand-type">BULLS<span>&amp;</span>COWS</span></a>
    <a class="button button-lime button-wide nav-cta" href="#/online">${icon('bolt', 17)} Play now</a>
    <nav class="side-nav" aria-label="Main">
      ${NAV.map((item) => `<a href="#${item.path}" data-path="${item.path}" data-match="${(item.match || [item.path]).join(',')}">${icon(item.icon, 19)}<span>${item.label}</span>${item.path === '/daily' && !daily?.finished ? '<i class="nav-dot" title="Today\'s puzzle is waiting"></i>' : ''}</a>`).join('')}
    </nav>
    <div class="side-bottom">
      <a class="side-profile" href="#/stats">${avatar(name || 'Guest')}<span><strong>${esc(name || 'Guest')}</strong><small>${store.rating('puzzle')} · ${store.rating('computer')}</small></span></a>
      <div class="side-tools">
        <button class="icon-button" type="button" data-shell="theme" aria-label="Toggle theme">${icon(document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches) ? 'sun' : 'moon', 18)}</button>
        <button class="icon-button" type="button" data-shell="sound" aria-label="Toggle sound">${icon(store.settings().sound ? 'sound' : 'mute', 18)}</button>
        <a class="icon-button" href="#/settings" aria-label="Settings">${icon('settings', 18)}</a>
      </div>
    </div>`;
  $('#tabbar').innerHTML = MOBILE_NAV.map((path) => {
    const item = NAV.find((n) => n.path === path);
    return `<a href="#${path}" data-path="${path}" data-match="${(item.match || [path]).join(',')}">${icon(item.icon, 21)}<span>${item.label.replace('Play ', '').replace('vs ', '')}</span></a>`;
  }).join('');
}

function highlight(path) {
  $$('[data-match]').forEach((link) => {
    const matches = link.dataset.match.split(',');
    const active = matches.some((m) => (m === '/' ? path === '/' : path === m || path.startsWith(`${m}/`)));
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  document.body.dataset.route = path.split('/')[1] || 'home';
}

document.addEventListener('click', (event) => {
  const action = event.target.closest('[data-shell]')?.dataset.shell;
  if (action === 'theme') {
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    store.setSetting('theme', dark ? 'light' : 'dark');
    applyTheme();
    renderShell();
    highlight(location.hash.replace(/^#/, '').split('?')[0] || '/');
  }
  if (action === 'sound') {
    store.setSetting('sound', !store.settings().sound);
    renderShell();
    highlight(location.hash.replace(/^#/, '').split('?')[0] || '/');
  }
});

route('/', renderHome);
route('/daily', renderDaily);
route('/practice', renderPractice);
route('/computer', renderComputer);
route('/puzzles', renderPuzzles);
route('/online', () => renderOnlineHub($('#screen')));
route('/room/:code', ({ code }) => renderRoom($('#screen'), code));
route('/review/:id', renderReview);
route('/analysis', renderAnalysis);
route('/learn', renderLearn);
route('/stats', renderStats);
route('/settings', renderSettings);
route('/404', renderNotFound);

onRouteChange((path) => {
  renderShell();
  highlight(path.split('?')[0]);
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  window.__installPrompt = event;
});

applyTheme();
document.body.classList.toggle('hide-keypad', !store.settings().keypad);

// Old invite links looked like /?room=ABC234. Send them to the new room page.
const legacyRoom = new URLSearchParams(location.search).get('room');
if (legacyRoom) {
  history.replaceState({}, '', `${location.pathname}#/room/${encodeURIComponent(legacyRoom.toUpperCase())}`);
}

startRouter();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('/sw.js').catch(() => { /* offline support is optional */ });
}

export { navigate };
