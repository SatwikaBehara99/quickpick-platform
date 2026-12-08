'use client';

import React, { useState } from 'react';
import { AI_SAMPLE_PROMPTS, formatPriceMinor, parseAiPreviewIntent } from '@/data/demo-customer-data';
import { AiParsedIntent } from '@/types/customer';
import { SparklesIcon } from '@/components/ui/Icons';

interface AiSearchPanelProps {
  activeIntent: AiParsedIntent | null;
  onApplyIntent: (intent: AiParsedIntent | null) => void;
}

export function AiSearchPanel({ activeIntent, onApplyIntent }: AiSearchPanelProps) {
  const [promptText, setPromptText] = useState(activeIntent?.rawQuery ?? '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptText.trim()) {
      onApplyIntent(null);
      return;
    }
    onApplyIntent(parseAiPreviewIntent(promptText));
  };

  const handleSampleClick = (sample: string) => {
    setPromptText(sample);
    onApplyIntent(parseAiPreviewIntent(sample));
  };

  const handleClear = () => {
    setPromptText('');
    onApplyIntent(null);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 p-5 text-white shadow-lg sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
            <SparklesIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-white">
              AI Natural-Language Discovery
            </h2>
            <p className="text-xs text-slate-300">
              Describe what you want to pick up, your budget, or how soon you need it.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-medium text-emerald-200">
          UI Preview • Gemini API connects in backend sprint
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <label htmlFor="ai-nl-search" className="sr-only">
          Describe what you are looking for
        </label>
        <input
          id="ai-nl-search"
          type="text"
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
          placeholder='e.g. "Fresh sourdough bread or croissants under ₹250 open now"'
          className="flex-1 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-slate-400 outline-none transition focus:border-emerald-400 focus:bg-white/15 focus:ring-2 focus:ring-emerald-400/20"
        />
        <div className="flex gap-2">
          <button
            type="submit"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 sm:flex-initial"
          >
            <SparklesIcon className="h-4 w-4" />
            Match Intent
          </button>
          {(activeIntent || promptText) && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-xl border border-white/15 px-3.5 py-3 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              Reset
            </button>
          )}
        </div>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400">Try:</span>
        {AI_SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => handleSampleClick(sample)}
            className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200 transition hover:border-emerald-400/40 hover:bg-emerald-500/15"
          >
            {sample}
          </button>
        ))}
      </div>

      {activeIntent && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/60 px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-emerald-300">Preview Intent Filters:</span>
          {activeIntent.detectedCategory && (
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-100">
              Category: {activeIntent.detectedCategory}
            </span>
          )}
          {activeIntent.maxPriceMinor !== null && (
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-100">
              Max Price: {formatPriceMinor(activeIntent.maxPriceMinor)}
            </span>
          )}
          {activeIntent.openOnly && (
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-100">
              Open Now
            </span>
          )}
          {activeIntent.fastPrepOnly && (
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-100">
              Fast Prep (≤15 mins)
            </span>
          )}
          {activeIntent.keywords.map((kw) => (
            <span key={kw} className="rounded-full bg-white/10 px-2.5 py-0.5 text-slate-200">
              Keyword: {kw}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
