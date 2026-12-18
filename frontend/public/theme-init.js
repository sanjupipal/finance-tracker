/* global window, document */
// Applies the cached look before first paint (CSP script-src 'self', so this cannot be inline).
// The cache is written by context/UserPreferencesContext.tsx and wiped on sign-out.
// With no cache the stylesheet default applies: light.
(function () {
  try {
    // The old header toggle stored its own theme; the server preference is now the only owner.
    window.localStorage.removeItem('finance-tracker-theme');
    var look = JSON.parse(window.localStorage.getItem('finance-tracker-look') || 'null');
    if (!look) return;
    var theme = look.theme;
    if (theme === 'system') {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    var root = document.documentElement;
    if (theme === 'dark' || theme === 'light') root.setAttribute('data-theme', theme);
    if (look.density === 'compact') root.setAttribute('data-density', 'compact');
    if (look.motion === 'reduced') root.setAttribute('data-motion', 'reduced');
    if (look.contrast === 'high') root.setAttribute('data-contrast', 'high');
  } catch {
    // Storage unavailable or corrupt: keep the default look.
  }
})();
