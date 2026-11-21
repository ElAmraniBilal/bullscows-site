import { store } from './store.js';
import { toast, sfx } from './ui.js';
import { dailyNumber } from './engine.js';

export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Crack', desc: 'Solve your first code.', icon: '🔓' },
  { id: 'sharpshooter', name: 'Sharpshooter', desc: 'Solve a 4-digit code in 4 guesses or fewer.', icon: '🎯' },
  { id: 'hole-in-one', name: 'Mind Reader', desc: 'Solve a code on your very first guess.', icon: '🔮' },
  { id: 'speed', name: 'Lightning', desc: 'Solve a 4-digit code in under 60 seconds.', icon: '⚡' },
  { id: 'five-digit', name: 'Big Brain', desc: 'Solve a 5-digit code.', icon: '🧠' },
  { id: 'daily-3', name: 'On a Roll', desc: 'Reach a 3-day Daily streak.', icon: '🔥' },
  { id: 'daily-7', name: 'Unstoppable', desc: 'Reach a 7-day Daily streak.', icon: '🌋' },
  { id: 'beat-clover', name: 'Gardener', desc: 'Beat Clover.', icon: '🌱' },
  { id: 'beat-marlow', name: 'Hat Trick', desc: 'Beat Marlow.', icon: '🎩' },
  { id: 'beat-vex', name: 'Scorpion Tamer', desc: 'Beat Vex, the strongest bot.', icon: '🦂' },
  { id: 'online-win', name: 'Arena Champion', desc: 'Win an online match.', icon: '🏆' },
  { id: 'perfect', name: 'Flawless', desc: 'Get 100% accuracy in a Game Review.', icon: '💎' },
];

export function unlock(id) {
  if (!store.unlock(id)) return;
  const a = ACHIEVEMENTS.find((item) => item.id === id);
  if (!a) return;
  setTimeout(() => { toast(`${a.icon} Achievement unlocked: ${a.name}`, 'success'); sfx('notify'); }, 1600);
}

export function checkAchievements(game) {
  if (game.result !== 'won') return;
  unlock('first-win');
  if (game.length === 4 && game.guesses.length <= 4) unlock('sharpshooter');
  if (game.guesses.length === 1) unlock('hole-in-one');
  if (game.length === 4 && game.durationMs < 60000) unlock('speed');
  if (game.length === 5) unlock('five-digit');
  if (game.opponent?.id) unlock(`beat-${game.opponent.id}`);
  if (game.mode === 'daily') {
    const streak = store.dailyStreak(dailyNumber()).current;
    if (streak >= 3) unlock('daily-3');
    if (streak >= 7) unlock('daily-7');
  }
}
