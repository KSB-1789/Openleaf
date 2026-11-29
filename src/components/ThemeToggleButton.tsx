'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const THEME_KEY = 'openleaf-theme:v1';

export function applyOpenleafTheme(mode: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', mode === 'dark');
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
}

export default function ThemeToggleButton({ className = 'mini-icon-button' }: { className?: string }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const sync = () => {
      let next: 'light' | 'dark' = 'light';
      try {
        const stored = window.localStorage.getItem(THEME_KEY);
        if (stored === 'dark' || stored === 'light') {
          next = stored;
        } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
          next = 'dark';
        }
      } catch {
        /* ignore */
      }
      setTheme(next);
      applyOpenleafTheme(next);
    };

    sync();
    window.addEventListener('openleaf-theme-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('openleaf-theme-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyOpenleafTheme(next);
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event('openleaf-theme-updated'));
  };

  return (
    <button
      type="button"
      className={className}
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
    >
      {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  );
}
