// Day or night colours. The person picks one with the button in the header;
// until they do, the app follows the device setting.

const THEME_KEY = 'punchclock.theme';
export const THEMES = ['day', 'night'];

function saved() {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return THEMES.includes(value) ? value : null;
  } catch {
    return null; // private mode or blocked storage: follow the device
  }
}

/** The theme on screen now: the person's choice, or the device's. */
export function currentTheme() {
  if (typeof window === 'undefined') return 'day';
  return saved() ?? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'night' : 'day');
}

export function applyTheme() {
  if (typeof document === 'undefined') return;
  const choice = saved();
  if (choice) document.documentElement.dataset.theme = choice;
  else delete document.documentElement.dataset.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = currentTheme() === 'night' ? '#0f1226' : '#eceefe';
}

export function toggleTheme() {
  const next = currentTheme() === 'night' ? 'day' : 'night';
  try { window.localStorage.setItem(THEME_KEY, next); } catch { /* keeps working for this visit */ }
  document.documentElement.dataset.theme = next;
  applyTheme();
  return next;
}
