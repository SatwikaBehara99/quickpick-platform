import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getPreferenceItem, setPreferenceItem } from '../lib/storage';

export type MerchantThemeMode = 'light' | 'dark';

export interface MerchantPalette {
  canvas: string;
  surface: string;
  surfaceMuted: string;
  elevated: string;
  headerBg: string;
  headerBorder: string;
  border: string;
  borderStrong: string;
  fg: string;
  fgSecondary: string;
  fgMuted: string;
  brand: string;
  brandHover: string;
  brandSoft: string;
  brandSoftFg: string;
  accentPink: string;
  successBg: string;
  successFg: string;
  warningBg: string;
  warningFg: string;
  dangerBg: string;
  dangerFg: string;
  tabBarBg: string;
}

const LIGHT_PALETTE: MerchantPalette = {
  canvas: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  elevated: '#FFFFFF',
  headerBg: '#0F172A',
  headerBorder: '#1E293B',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  fg: '#0F172A',
  fgSecondary: '#334155',
  fgMuted: '#64748B',
  brand: '#2563EB',
  brandHover: '#1D4ED8',
  brandSoft: '#EFF6FF',
  brandSoftFg: '#1E40AF',
  accentPink: '#EC4899',
  successBg: '#ECFDF5',
  successFg: '#065F46',
  warningBg: '#FFFBEB',
  warningFg: '#92400E',
  dangerBg: '#FFF1F2',
  dangerFg: '#BE123C',
  tabBarBg: '#FFFFFF',
};

const DARK_PALETTE: MerchantPalette = {
  canvas: '#0B1120',
  surface: '#111827',
  surfaceMuted: '#1E293B',
  elevated: '#172033',
  headerBg: '#070B14',
  headerBorder: '#1E293B',
  border: '#1E293B',
  borderStrong: '#334155',
  fg: '#F8FAFC',
  fgSecondary: '#CBD5E1',
  fgMuted: '#94A3B8',
  brand: '#2563EB',
  brandHover: '#3B82F6',
  brandSoft: 'rgba(56, 189, 248, 0.16)',
  brandSoftFg: '#7DD3FC',
  accentPink: '#F472B6',
  successBg: 'rgba(16, 185, 129, 0.16)',
  successFg: '#6EE7B7',
  warningBg: 'rgba(245, 158, 11, 0.16)',
  warningFg: '#FCD34D',
  dangerBg: 'rgba(244, 63, 94, 0.16)',
  dangerFg: '#FDA4AF',
  tabBarBg: '#070B14',
};

const THEME_KEY = 'quickpick_merchant_mobile_theme';

interface MerchantThemeContextValue {
  mode: MerchantThemeMode;
  colors: MerchantPalette;
  toggleTheme: () => void;
  setTheme: (next: MerchantThemeMode) => void;
}

const MerchantThemeContext = createContext<MerchantThemeContextValue | null>(null);

export function MerchantThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<MerchantThemeMode>('light');

  useEffect(() => {
    void getPreferenceItem(THEME_KEY).then((stored) => {
      if (stored === 'dark' || stored === 'light') {
        setMode(stored);
      }
    });
  }, []);

  const setTheme = useCallback((next: MerchantThemeMode) => {
    setMode(next);
    void setPreferenceItem(THEME_KEY, next);
  }, []);

  const toggleTheme = useCallback(() => {
    setMode((prev) => {
      const next: MerchantThemeMode = prev === 'light' ? 'dark' : 'light';
      void setPreferenceItem(THEME_KEY, next);
      return next;
    });
  }, []);

  const value = useMemo<MerchantThemeContextValue>(
    () => ({
      mode,
      colors: mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE,
      toggleTheme,
      setTheme,
    }),
    [mode, setTheme, toggleTheme],
  );

  return (
    <MerchantThemeContext.Provider value={value}>
      {children}
    </MerchantThemeContext.Provider>
  );
}

export function useMerchantTheme(): MerchantThemeContextValue {
  const ctx = useContext(MerchantThemeContext);
  if (!ctx) {
    throw new Error('useMerchantTheme must be used within MerchantThemeProvider');
  }
  return ctx;
}
