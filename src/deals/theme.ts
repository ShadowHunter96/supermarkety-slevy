export type Theme = 'light' | 'dark'

// The same key and colours are used by the inline script in index.html,
// which applies the theme before the first paint.
const STORAGE_KEY = 'slevy-theme'
const BROWSER_BAR_COLOR: Record<Theme, string> = { light: '#f4f6f3', dark: '#0f1512' }

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_BAR_COLOR[theme])
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Private browsing may block storage; the theme then lasts only for this visit.
  }
}
