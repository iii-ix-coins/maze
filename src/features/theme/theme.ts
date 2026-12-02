export const SITE_THEMES = ['grass', 'dark', 'light'] as const;

export type SiteTheme = (typeof SITE_THEMES)[number];

const THEME_STORAGE_KEYS = ['maze-theme', 'hollld-theme'] as const;
let themeCommitVersion = 0;

export function normalizeSiteTheme(value: string | null | undefined): SiteTheme {
  return SITE_THEMES.includes(value as SiteTheme) ? (value as SiteTheme) : 'grass';
}

/**
 * The theme remains a document-level preference because the existing CSS,
 * background renderer and Maze engine all consume html[data-theme]. React is
 * the only UI writer; both historical storage keys remain synchronized.
 */
export function applySiteTheme(theme: string, persist = true): SiteTheme {
  const selectedTheme = normalizeSiteTheme(theme);
  const root = document.documentElement;
  const commitVersion = ++themeCommitVersion;

  // Suppress CSS transitions only for the theme commit itself. This makes all
  // theme-dependent colours switch in one paint without disabling component
  // hover/game animations for the rest of the session.
  root.classList.add('theme-change-static');
  root.dataset.theme = selectedTheme;
  window.dispatchEvent(new CustomEvent('site:themechange', { detail: { theme: selectedTheme } }));

  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (commitVersion === themeCommitVersion) root.classList.remove('theme-change-static');
    }));
  } else {
    root.classList.remove('theme-change-static');
  }

  if (persist) {
    try {
      for (const key of THEME_STORAGE_KEYS) {
        window.localStorage.setItem(key, selectedTheme);
      }
    } catch {
      // The current page can still change theme when storage is unavailable.
    }
  }


  return selectedTheme;
}
