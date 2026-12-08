'use client';

import { ShopSummary } from '@quickpick/shared-types';
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CityAndLocationBar } from '@/components/customer/CityAndLocationBar';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { NaturalSearchBar } from '@/components/customer/NaturalSearchBar';
import { ShopCard } from '@/components/customer/ShopCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SearchIcon } from '@/components/ui/Icons';
import { ShopCardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorBanner } from '@/components/ui/StatePanels';
import { SHOP_CATEGORIES } from '@/data/demo-customer-data';
import { fetchShops } from '@/lib/api';
import {
  parseNaturalLanguageQuery,
  StructuredSearchIntent,
} from '@/lib/search-intent';
import { ShopCategory } from '@/types/customer';

type SortOption = 'distance' | 'rating' | 'prep';

function CustomerDiscoveryContent() {
  const searchParams = useSearchParams();
  const { selectedCity, activeCoordinates, selectPickupSlotById } = useCustomerStore();

  const initialCategory = (searchParams.get('category') as ShopCategory) || 'All';
  const initialQuery = searchParams.get('q') || '';

  const [selectedCategory, setSelectedCategory] = useState<ShopCategory>(
    SHOP_CATEGORIES.includes(initialCategory) ? initialCategory : 'All',
  );
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [showAllCities, setShowAllCities] = useState(false);
  const [activeIntent, setActiveIntent] = useState<StructuredSearchIntent | null>(() =>
    initialQuery.trim() ? parseNaturalLanguageQuery(initialQuery) : null,
  );

  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramCat = searchParams.get('category') as ShopCategory | null;
    if (paramCat && SHOP_CATEGORIES.includes(paramCat)) {
      setSelectedCategory(paramCat);
    }
    const paramQ = searchParams.get('q');
    if (paramQ) {
      setSearchQuery(paramQ);
      const parsed = parseNaturalLanguageQuery(paramQ);
      setActiveIntent(parsed);
      if (parsed.category) setSelectedCategory(parsed.category);
      if (parsed.openOnly) setOpenNowOnly(true);
      if (parsed.pickupSlotId) selectPickupSlotById(parsed.pickupSlotId);
    }
  }, [searchParams, selectPickupSlotById]);

  const handleIntentSubmit = (queryText: string, intent: StructuredSearchIntent) => {
    setSearchQuery(queryText);
    setActiveIntent(intent);
    if (intent.category) {
      setSelectedCategory(intent.category);
    }
    if (intent.openOnly) {
      setOpenNowOnly(true);
    }
  };

  const resetAllFilters = () => {
    setSelectedCategory('All');
    setSearchQuery('');
    setOpenNowOnly(false);
    setActiveIntent(null);
  };

  const loadShops = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const searchTerm = activeIntent
          ? activeIntent.productQuery || activeIntent.keywords[0] || ''
          : searchQuery.trim();

        const data = await fetchShops(
          {
            cityId: showAllCities ? undefined : selectedCity?.id,
            category: selectedCategory,
            search: searchTerm || undefined,
            isOpen: openNowOnly ? true : undefined,
            lat: activeCoordinates?.latitude,
            lng: activeCoordinates?.longitude,
            sort: sortBy,
          },
          signal,
        );
        setShops(data);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to fetch nearby shops.');
      } finally {
        setLoading(false);
      }
    },
    [
      activeCoordinates?.latitude,
      activeCoordinates?.longitude,
      activeIntent,
      openNowOnly,
      searchQuery,
      selectedCategory,
      selectedCity?.id,
      showAllCities,
      sortBy,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadShops(controller.signal);
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadShops]);

  const displayedShops = useMemo(() => {
    const queryTerm = (activeIntent?.productQuery || searchQuery).trim().toLowerCase();
    return shops.map((shop) => {
      const products = shop.products ?? [];
      const matchingProducts = queryTerm
        ? products.filter(
            (p) =>
              p.name.toLowerCase().includes(queryTerm) ||
              (p.description ?? '').toLowerCase().includes(queryTerm) ||
              p.category.toLowerCase().includes(queryTerm),
          )
        : [];
      return { shop, matchingProducts };
    });
  }, [activeIntent?.productQuery, searchQuery, shops]);

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
          Discover Nearby Shops
        </h1>
        <p className="text-sm text-fg-secondary">
          Search naturally or filter by category to pre-order from verified neighborhood stores.
        </p>
      </div>

      <NaturalSearchBar
        compact
        value={searchQuery}
        onChange={(val) => {
          setSearchQuery(val);
          if (!val.trim()) setActiveIntent(null);
        }}
        onSubmitQuery={handleIntentSubmit}
        onReset={resetAllFilters}
        activeIntent={activeIntent}
        availableShops={shops}
      />

      <CityAndLocationBar />

      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2">
            {SHOP_CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-fg text-canvas shadow-sm'
                      : 'bg-surface-muted text-fg-secondary hover:text-fg'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg-secondary">
              <input
                type="checkbox"
                checked={openNowOnly}
                onChange={(e) => setOpenNowOnly(e.target.checked)}
                className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
              />
              Open now
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg-secondary">
              <input
                type="checkbox"
                checked={showAllCities}
                onChange={(e) => setShowAllCities(e.target.checked)}
                className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
              />
              All cities
            </label>

            <select
              aria-label="Sort shops"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-fg outline-none focus:border-brand"
            >
              <option value="distance">Sort: Nearest first</option>
              <option value="prep">Sort: Fastest prep</option>
              <option value="rating">Sort: Highest rated</option>
            </select>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <ShopCardSkeleton key={idx} />
          ))}
        </div>
      ) : error ? (
        <ErrorBanner
          title="Could not load shops from API"
          message={error}
          onRetry={() => void loadShops()}
        />
      ) : displayedShops.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-5 w-5" />}
          title="No matching nearby shops"
          description={
            activeIntent?.productQuery
              ? `No currently seeded shops in ${
                  showAllCities ? 'all cities' : selectedCity?.name ?? 'this city'
                } matched "${activeIntent.productQuery}". Try browsing all nearby shops or resetting filters.`
              : 'Try disabling "Open now", switching to all cities, or clearing filters.'
          }
          action={
            <>
              {!showAllCities && (
                <Button variant="outline" size="sm" onClick={() => setShowAllCities(true)}>
                  Search all cities
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={resetAllFilters}>
                Browse all nearby shops
              </Button>
            </>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {displayedShops.map(({ shop, matchingProducts }) => (
            <ShopCard
              key={shop.id}
              shop={shop}
              highlightedProductNames={matchingProducts.map((p) => p.name)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CustomerDiscoveryPage() {
  return (
    <Suspense
      fallback={
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <ShopCardSkeleton key={idx} />
          ))}
        </div>
      }
    >
      <CustomerDiscoveryContent />
    </Suspense>
  );
}
