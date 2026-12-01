import { createContext, useContext, useEffect, useMemo, useState } from 'react';

/** Each theme is a set of CSS variables in index.css under [data-theme="<id>"]. */
export const THEMES = [
  { id: 'system', label: 'Match device', swatch: ['#0f766e', '#0e7490', '#0d1117'] },
  { id: 'home', label: 'Light', swatch: ['#0f766e', '#0e7490', '#f6f7f9'] },
  { id: 'evening', label: 'Dark', swatch: ['#2dd4bf', '#38bdf8', '#0d1117'] },
];

const KEY = 'roomie_theme';
const ThemeContext = createContext(null);
const systemTheme = () => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'evening' : 'home');

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    // Older colour themes were retired; anyone who picked one goes back to following the device.
    try { const t = localStorage.getItem(KEY); return THEMES.some((x) => x.id === t) ? t : 'system'; } catch { return 'system'; }
  });

  useEffect(() => {
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? systemTheme() : theme; };
    apply();
    try { localStorage.setItem(KEY, theme); } catch { /* storage unavailable */ }
    if (theme !== 'system') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
