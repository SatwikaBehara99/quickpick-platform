'use client';

import { ShopSummary } from '@quickpick/shared-types';
import React, { useMemo, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { HistoryIcon, SearchIcon, SparklesIcon } from '@/components/ui/Icons';
import {
  HERO_EXAMPLE_SEARCHES,
  parseNaturalLanguageQuery,
  StructuredSearchIntent,
} from '@/lib/search-intent';

interface NaturalSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmitQuery: (query: string, intent: StructuredSearchIntent) => void;
  onReset?: () => void;
  activeIntent?: StructuredSearchIntent | null;
  availableShops?: ShopSummary[];
  compact?: boolean;
}

export function NaturalSearchBar({
  value,
  onChange,
  onSubmitQuery,
  onReset,
  activeIntent,
  availableShops = [],
  compact = false,
}: NaturalSearchBarProps) {
  const { recentSearches, addRecentSearch, clearRecentSearches, selectPickupSlotById } =
    useCustomerStore();
  const [focused, setFocused] = useState(false);

  const liveSuggestions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q || q.length < 2) return [];

    const suggestions = new Set<string>();
    for (const shop of availableShops) {
      if (shop.name.toLowerCase().includes(q)) suggestions.add(shop.name);
      for (const product of shop.products ?? []) {
        if (product.name.toLowerCase().includes(q)) {
          suggestions.add(product.name);
        }
      }
    }
    return Array.from(suggestions).slice(0, 5);
  }, [availableShops, value]);

  const triggerSearch = (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      onReset?.();
      return;
    }
    const parsed = parseNaturalLanguageQuery(trimmed);
    addRecentSearch(trimmed);
    if (parsed.pickupSlotId) {
      selectPickupSlotById(parsed.pickupSlotId);
    }
    setFocused(false);
    onSubmitQuery(trimmed, parsed);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerSearch(value);
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <form
          onSubmit={handleSubmit}
          className={`flex flex-col gap-2 rounded-2xl border border-border-strong bg-surface p-2 shadow-soft transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 sm:flex-row sm:items-center ${
            compact ? '' : 'sm:p-2.5'
          }`}
        >
          <div className="relative flex flex-1 items-center">
            <SearchIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-fg-muted" />
            <input
              type="text"
              aria-label="What are you looking for today?"
              data-testid="natural-search-input"
              value={value}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 160)}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Search items, quantities, or shops near you..."
              className={`w-full bg-transparent pl-10 pr-3 text-fg placeholder:text-fg-muted outline-none ${
                compact ? 'py-2 text-sm' : 'py-2.5 text-sm sm:text-base'
              }`}
            />
          </div>

          <div className="flex items-center gap-2">
            {(value || activeIntent) && onReset && (
              <Button type="button" variant="ghost" size="sm" onClick={onReset}>
                Clear
              </Button>
            )}
            <Button type="submit" size={compact ? 'md' : 'lg'} data-testid="natural-search-submit">
              <SparklesIcon className="h-4 w-4" />
              Search Shops
            </Button>
          </div>
        </form>

        {focused && (liveSuggestions.length > 0 || recentSearches.length > 0) && (
          <div className="absolute left-0 right-0 top-full z-20 mt-2 rounded-2xl border border-border bg-elevated p-3 shadow-elevated">
            {liveSuggestions.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                  Matching Catalog Items & Shops
                </div>
                {liveSuggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onMouseDown={() => {
                      onChange(item);
                      triggerSearch(item);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-fg transition hover:bg-surface-muted"
                  >
                    <SearchIcon className="h-3.5 w-3.5 text-brand" />
                    <span>{item}</span>
                  </button>
                ))}
              </div>
            )}

            {recentSearches.length > 0 && (
              <div className={liveSuggestions.length > 0 ? 'mt-2 border-t border-border pt-2' : ''}>
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                    Recent Searches
                  </span>
                  <button
                    type="button"
                    onMouseDown={clearRecentSearches}
                    className="text-[11px] font-semibold text-fg-muted hover:text-fg"
                  >
                    Clear
                  </button>
                </div>
                {recentSearches.map((recent) => (
                  <button
                    key={recent}
                    type="button"
                    onMouseDown={() => {
                      onChange(recent);
                      triggerSearch(recent);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-fg-secondary transition hover:bg-surface-muted hover:text-fg"
                  >
                    <HistoryIcon className="h-3.5 w-3.5 text-fg-muted" />
                    <span className="truncate">{recent}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-fg-muted">Try asking:</span>
        {HERO_EXAMPLE_SEARCHES.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              onChange(sample);
              triggerSearch(sample);
            }}
            className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-fg-secondary transition hover:border-brand/50 hover:bg-brand-soft hover:text-brand-soft-fg"
          >
            {sample}
          </button>
        ))}
      </div>

      {activeIntent && (
        <div
          data-testid="search-intent-preview"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-brand/25 bg-brand-soft px-4 py-3 text-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-brand-soft-fg">
            <SparklesIcon className="h-3.5 w-3.5" />
            Query Intent (UI Preview · Gemini AI pending):
          </span>
          {activeIntent.productQuery && (
            <Badge variant="brand">Item: {activeIntent.productQuery}</Badge>
          )}
          {activeIntent.quantity !== null && (
            <Badge variant="brand">Qty: {activeIntent.quantity}</Badge>
          )}
          {activeIntent.category && (
            <Badge variant="brand">Category: {activeIntent.category}</Badge>
          )}
          {activeIntent.locationPreference && (
            <Badge variant="neutral">Location: {activeIntent.locationPreference}</Badge>
          )}
          {activeIntent.pickupPreference && (
            <Badge variant="success">Pickup: {activeIntent.pickupPreference}</Badge>
          )}
        </div>
      )}
    </div>
  );
}
