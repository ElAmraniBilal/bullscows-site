(() => {
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  window.BULLS_COWS_API_BASE = isLocal ? '' : 'https://api.bullscows.xyz';

  // Apply the saved theme before first paint to avoid a flash.
  try {
    const saved = JSON.parse(localStorage.getItem('bulls-cows:v2') || '{}');
    const theme = saved.settings && saved.settings.theme;
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch { /* storage unavailable */ }
})();
