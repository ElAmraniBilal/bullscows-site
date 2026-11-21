// Hash router: works on GitHub Pages without server rewrites.
const routes = [];
let teardown = null;
let onChange = null;

export function route(pattern, handler) {
  const keys = [];
  const regex = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, key) => { keys.push(key); return '([^/]+)'; })}/?$`);
  routes.push({ regex, keys, handler });
}

export function currentPath() {
  return window.location.hash.replace(/^#/, '') || '/';
}

export function navigate(path, { replace = false } = {}) {
  const target = `#${path}`;
  if (window.location.hash === target) { resolve(); return; }
  if (replace) history.replaceState({}, '', `${window.location.pathname}${window.location.search}${target}`);
  else window.location.hash = path;
  if (replace) resolve();
}

export function onRouteChange(callback) { onChange = callback; }

export function resolve() {
  const path = currentPath().split('?')[0];
  if (typeof teardown === 'function') { try { teardown(); } catch { /* ignore */ } }
  teardown = null;
  for (const { regex, keys, handler } of routes) {
    const match = path.match(regex);
    if (match) {
      const params = Object.fromEntries(keys.map((key, i) => [key, decodeURIComponent(match[i + 1])]));
      onChange?.(path);
      teardown = handler(params) || null;
      window.scrollTo({ top: 0 });
      return;
    }
  }
  onChange?.(path);
  teardown = routes.find((r) => r.regex.test('/404'))?.handler({}) || null;
}

export function startRouter() {
  window.addEventListener('hashchange', resolve);
  resolve();
}
