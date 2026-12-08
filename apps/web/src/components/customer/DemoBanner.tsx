import React from 'react';

interface DemoBannerProps {
  title?: string;
  message?: string;
}

export function DemoBanner({
  title = 'Demo UI Preview',
  message = 'Showing realistic sample neighborhood shops, catalog items, and preview checkout until backend APIs & Gemini integration go live.',
}: DemoBannerProps) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-950">
          {title}
        </span>
        <span className="text-amber-900/90">{message}</span>
      </div>
    </div>
  );
}
