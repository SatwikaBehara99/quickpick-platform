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
      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-surface-muted px-2.5 text-xs font-semibold text-fg-secondary transition hover:border-border-strong hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
    >
      {isDark ? (
        <>
          <SunIcon className="h-4 w-4 text-amber-400" />
          <span className="hidden sm:inline">Light</span>
        </>
      ) : (
        <>
          <MoonIcon className="h-4 w-4 text-fg-secondary" />
          <span className="hidden sm:inline">Dark</span>
        </>
      )}
    </button>
  );
}
