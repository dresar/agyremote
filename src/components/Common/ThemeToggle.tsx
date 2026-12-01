import React, { useState, useEffect } from 'react';

export type AppTheme = 'dark' | 'light';

const THEME_KEY = 'agyremote_theme';
const THEME_EVENT = 'agyremote-theme-change';

export function getStoredTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    return window.localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#f3f6fb' : '#0a0c10');
  }
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {}
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
}

export function useAppTheme(): [AppTheme, (next: AppTheme) => void, () => void] {
  const [theme, setTheme] = useState<AppTheme>(() => getStoredTheme());

  useEffect(() => {
    const sync = () => setTheme(getStoredTheme());
    const handleCustom = (e: Event) => {
      const detail = (e as CustomEvent<AppTheme>).detail;
      if (detail === 'light' || detail === 'dark') setTheme(detail);
    };
    window.addEventListener('storage', sync);
    window.addEventListener(THEME_EVENT, handleCustom);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(THEME_EVENT, handleCustom);
    };
  }, []);

  const updateTheme = (next: AppTheme) => {
    applyTheme(next);
    setTheme(next);
  };

  const toggleTheme = () => {
    updateTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return [theme, updateTheme, toggleTheme];
}

export const ThemeToggleButton: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [theme, , toggleTheme] = useAppTheme();
  const isLight = theme === 'light';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`p-2 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-[#181922] transition-all cursor-pointer active:scale-95 ${className}`}
      title={isLight ? 'Mode Gelap' : 'Mode Terang'}
      aria-label={isLight ? 'Aktifkan Mode Gelap' : 'Aktifkan Mode Terang'}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        className="transition-transform duration-300"
        style={{ transform: isLight ? 'rotate(0deg)' : 'rotate(-18deg)' }}
      >
        {isLight ? (
          <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity="0.18" />
            <path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
          </g>
        ) : (
          <path
            d="M20.2 14.5A8.5 8.5 0 0 1 9.5 3.8a8.5 8.5 0 1 0 10.7 10.7Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="currentColor"
            fillOpacity="0.14"
          />
        )}
      </svg>
    </button>
  );
};
