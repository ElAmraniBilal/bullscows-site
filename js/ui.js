// Shared UI helpers: escaping, icons, toasts, sound, confetti, modals.
import { store } from './store.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function fmtTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export function fmtDuration(ms) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function timeAgo(at) {
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function initials(name) {
  return String(name || 'P').trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || 'P';
}

export function avatar(name, extraClass = '') {
  let hash = 0;
  for (const c of String(name)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const tone = ['a', 'b', 'c', 'd', 'e'][hash % 5];
  return `<span class="avatar tone-${tone} ${extraClass}">${esc(initials(name))}</span>`;
}

const ICONS = {
  home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  daily: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/><path d="m9.5 14.5 2 2 3.5-4"/>',
  bot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16h5"/><circle cx="12" cy="3.5" r="1"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.2 5 2.5 5 5.8"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  learn: '<path d="M3 8.5 12 4l9 4.5-9 4.5z"/><path d="M7 10.5V15c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5"/>',
  analysis: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 11h5M11 8.5v5"/>',
  stats: '<path d="M5 20V11M10 20V5M15 20v-7M20 20V9"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>',
  fire: '<path d="M12 21c4 0 6.5-2.6 6.5-6.2 0-4.3-3.8-6.6-4.6-10.8-2.6 1.7-4 4.5-3.6 7-1.2-.6-2-1.8-2.2-3.2C6.5 9.5 5.5 11.7 5.5 14.8 5.5 18.4 8 21 12 21z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  backspace: '<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m12 9 5 6M17 9l-5 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
};

export function icon(name, size = 20) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export const LOGO = '<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M12 8v11a8 8 0 0 0 16 0V8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M9 8h6M25 8h6M20 27v5m-6 0h12" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="8" r="2" fill="currentColor"/><circle cx="28" cy="8" r="2" fill="currentColor"/></svg>';

let toastTimer = null;
export function toast(message, tone = 'info') {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.dataset.tone = tone;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

export async function copyText(value, message = 'Copied to clipboard.') {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea');
    field.value = value;
    field.style.cssText = 'position:fixed;opacity:0';
    document.body.append(field);
    field.select();
    document.execCommand('copy');
    field.remove();
  }
  toast(message, 'success');
}

export async function shareText(text, title = 'Bulls & Cows') {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, text }); return; } catch { /* fall back to copy */ }
  }
  await copyText(text, 'Result copied. Paste it anywhere.');
}

// Sound effects generated with Web Audio, so no files to download.
let audio = null;
function tone(freq, start, duration, type = 'sine', gain = 0.06) {
  const ctx = audio;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
  vol.gain.setValueAtTime(0, ctx.currentTime + start);
  vol.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.01);
  vol.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
  osc.connect(vol).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.02);
}
export function sfx(name) {
  if (!store.settings().sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const patterns = {
      key: () => tone(660, 0, 0.05, 'triangle', 0.03),
      submit: () => { tone(420, 0, 0.08, 'triangle'); tone(560, 0.06, 0.1, 'triangle'); },
      bull: () => { tone(740, 0, 0.12); tone(988, 0.08, 0.16); },
      error: () => tone(180, 0, 0.18, 'sawtooth', 0.04),
      win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3, 'triangle', 0.07)),
      lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.32, 'triangle', 0.06)),
      tick: () => tone(1000, 0, 0.04, 'square', 0.02),
      notify: () => { tone(880, 0, 0.1); tone(1320, 0.1, 0.14); },
    };
    patterns[name]?.();
  } catch { /* Audio is optional. */ }
}

export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const colors = ['#d7f27c', '#e47d5c', '#4f9d6a', '#f4c95d', '#7ab8e8'];
  const pieces = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 13 - 4,
    size: 5 + Math.random() * 6,
    spin: Math.random() * Math.PI,
    vs: (Math.random() - 0.5) * 0.3,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
  let frame = 0;
  const step = () => {
    frame += 1;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of pieces) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.spin += p.vs;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - frame / 160);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (frame < 160) requestAnimationFrame(step);
    else canvas.remove();
  };
  requestAnimationFrame(step);
}

export function modal(html, { onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}<button class="modal-close" type="button" aria-label="Close">${icon('x', 18)}</button></div>`;
  const close = () => { wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 180); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  wrap.addEventListener('click', (event) => {
    if (event.target === wrap || event.target.closest('.modal-close') || event.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  return { el: wrap, close };
}

export function applyTheme() {
  const theme = store.settings().theme;
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

// Keep the row being typed (or the newest guess) visible inside a scrolling board.
export function keepRowVisible(rowsEl) {
  if (!rowsEl) return;
  const target = rowsEl.querySelector('.row.active') || [...rowsEl.querySelectorAll('.row:not(.empty)')].pop();
  if (!target) return;
  const top = target.offsetTop; // .rows is position:relative, so this is relative to the board
  const bottom = top + target.offsetHeight;
  if (bottom > rowsEl.scrollTop + rowsEl.clientHeight) rowsEl.scrollTop = bottom - rowsEl.clientHeight + 4;
  else if (top < rowsEl.scrollTop) rowsEl.scrollTop = Math.max(0, top - 4);
}

export function pegs(bulls, cows, length) {
  const items = [];
  for (let i = 0; i < length; i += 1) items.push(`<i class="peg ${i < bulls ? 'bull' : i < bulls + cows ? 'cow' : ''}"></i>`);
  return `<span class="pegs" aria-label="${bulls} bulls, ${cows} cows">${items.join('')}</span>`;
}
