import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        'surface-muted': 'var(--bg-surface-muted)',
        elevated: 'var(--bg-elevated)',
        fg: 'var(--text-primary)',
        'fg-secondary': 'var(--text-secondary)',
        'fg-muted': 'var(--text-muted)',
        border: 'var(--border-subtle)',
        'border-strong': 'var(--border-strong)',
        header: 'var(--header-bg)',
        'header-border': 'var(--header-border)',
        brand: 'var(--accent-primary)',
        'brand-hover': 'var(--accent-primary-hover)',
        'brand-soft': 'var(--accent-soft)',
        'brand-soft-fg': 'var(--accent-soft-text)',
        'accent-pink': 'var(--accent-pink)',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -12px rgba(15, 23, 42, 0.08)',
        elevated: '0 12px 32px -12px rgba(2, 6, 23, 0.25)',
      },
    },
  },
  plugins: [],
};

export default config;
