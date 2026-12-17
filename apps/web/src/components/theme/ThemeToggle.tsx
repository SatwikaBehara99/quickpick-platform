'use client';

import React from 'react';
import { useTheme } from '@/components/theme/ThemeProvider';
import { MoonIcon, SunIcon } from '@/components/ui/Icons';

export function ThemeToggle() {
  const { theme, mounted, toggleTheme } = useTheme();
  const isDark = mounted && theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      data-testid="theme-toggle"
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-slate-100 transition hover:border-white/35 hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
    >
      {isDark ? (
        <>
          <SunIcon className="h-4 w-4 text-amber-300" />
          <span className="hidden sm:inline">Light</span>
        </>
      ) : (
        <>
          <MoonIcon className="h-4 w-4 text-sky-300" />
          <span className="hidden sm:inline">Dark</span>
        </>
      )}
    </button>
  );
}
