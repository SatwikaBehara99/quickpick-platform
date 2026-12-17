'use client';

import { ShopSummary, SmartSearchResponse } from '@quickpick/shared-types';
import Link from 'next/link';
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CityAndLocationBar } from '@/components/customer/CityAndLocationBar';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { NaturalSearchBar } from '@/components/customer/NaturalSearchBar';
import { ShopCard } from '@/components/customer/ShopCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ArrowRightIcon, SearchIcon, SparklesIcon } from '@/components/ui/Icons';
import { ShopCardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorBanner } from '@/components/ui/StatePanels';
import { formatPriceMinor, SHOP_CATEGORIES } from '@/data/demo-customer-data';
import { fetchShops, smartSearchCatalog } from '@/lib/api';
import {
  parseNaturalLanguageQuery,
  StructuredSearchIntent,
} from '@/lib/search-intent';
import { ShopCategory } from '@/types/customer';

type SortOption = 'distance' | 'rating' | 'prep';
type RadiusSelection = 'auto' | 'all' | 1 | 3 | 5 | 10;

const RADIUS_OPTIONS: Array<{ label: string; value: 1 | 3 | 5 | 10 | 'all' }> = [
  { label: '1 km', value: 1 },
  { label: '3 km', value: 3 },
  { label: '5 km', value: 5 },
  { label: '10 km', value: 10 },
  { label: 'All City', value: 'all' },
];

function CustomerDiscoveryContent() {
  const searchParams = useSearchParams();
  const { selectedCity, activeCoordinates, selectPickupSlotById } = useCustomerStore();

  const initialCategory = (searchParams.get('category') as ShopCategory) || 'All';
  const initialQuery = searchParams.get('q') || '';

  const [selectedCategory, setSelectedCategory] = useState<ShopCategory>(
    SHOP_CATEGORIES.includes(initialCategory) ? initialCategory : 'All',
  );
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery.trim());
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [showAllCities, setShowAllCities] = useState(false);
  const [radiusMode, setRadiusMode] = useState<RadiusSelection>('auto');
  const [activeIntent, setActiveIntent] = useState<StructuredSearchIntent | null>(() =>
    initialQuery.trim() ? parseNaturalLanguageQuery(initialQuery) : null,
  );
  const [smartResult, setSmartResult] = useState<SmartSearchResponse | null>(null);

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
      const trimmed = paramQ.trim();
      setSearchQuery(paramQ);
      setSubmittedQuery(trimmed);
      const parsed = parseNaturalLanguageQuery(paramQ);
      setActiveIntent(parsed);
      if (parsed.pickupSlotId) selectPickupSlotById(parsed.pickupSlotId);
    }
  }, [searchParams, selectPickupSlotById]);

  const handleIntentSubmit = (queryText: string, intent: StructuredSearchIntent) => {
    const trimmed = queryText.trim();
    setSearchQuery(queryText);
    setSubmittedQuery(trimmed);
    setActiveIntent(intent);
    setRadiusMode('auto');
    if (intent.openOnly) {
      setOpenNowOnly(true);
    }
  };

  const resetAllFilters = () => {
    setSelectedCategory('All');
    setSearchQuery('');
    setSubmittedQuery('');
    setOpenNowOnly(false);
    setRadiusMode('auto');
    setShowAllCities(false);
    setActiveIntent(null);
    setSmartResult(null);
  };

  const loadShops = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      const explicitRadiusKm = typeof radiusMode === 'number' ? radiusMode : undefined;
      const forceAllCity = radiusMode === 'all' || showAllCities;

      try {
        if (submittedQuery) {
          const aiResponse = await smartSearchCatalog(
            {
              query: submittedQuery,
              cityId: showAllCities ? undefined : selectedCity?.id,
              category: selectedCategory !== 'All' ? selectedCategory : undefined,
              openOnly: openNowOnly ? true : undefined,
              lat: activeCoordinates?.latitude,
              lng: activeCoordinates?.longitude,
              radiusKm: explicitRadiusKm,
              allCities: forceAllCity ? true : undefined,
            },
            signal,
          );
          setSmartResult(aiResponse);
          setShops(aiResponse.shops.map((m) => m.shop));
          if (aiResponse.intent.pickupSlotId) {
            selectPickupSlotById(aiResponse.intent.pickupSlotId);
          }
          return;
        }

        setSmartResult(null);
        const data = await fetchShops(
          {
            cityId: showAllCities ? undefined : selectedCity?.id,
            category: selectedCategory,
            isOpen: openNowOnly ? true : undefined,
            lat: activeCoordinates?.latitude,
            lng: activeCoordinates?.longitude,
            radiusKm: explicitRadiusKm,
            sort: sortBy,
          },
          signal,
        );
        setShops(data);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        // Network/API resilient deterministic fallback when smart-search fails unexpectedly
        if (submittedQuery) {
          try {
            const parsed = parseNaturalLanguageQuery(submittedQuery);
            const fallbackTerm = parsed.productQuery || parsed.keywords[0] || '';
            const fallbackShops = await fetchShops(
              {
                cityId: showAllCities ? undefined : selectedCity?.id,
                category:
                  selectedCategory !== 'All'
                    ? selectedCategory
                    : parsed.category ?? undefined,
                search: fallbackTerm || undefined,
                isOpen: openNowOnly ? true : undefined,
                lat: activeCoordinates?.latitude,
                lng: activeCoordinates?.longitude,
                sort: sortBy,
              },
              signal,
            );
            setSmartResult({
              query: submittedQuery,
              source: 'fallback',
              aiAvailable: false,
              notice:
                'Smart search service could not be reached — showing local deterministic catalog results.',
              model: null,
              intent: {
                rawQuery: submittedQuery,
                productQuery: parsed.productQuery,
                keywords: parsed.keywords,
                quantity: parsed.quantity,
                unit: null,
                category: parsed.category,
                cityId: selectedCity?.id ?? null,
                cityName: selectedCity?.name ?? null,
                locationPreference: parsed.locationPreference,
                pickupPreference: parsed.pickupPreference,
                pickupSlotId: parsed.pickupSlotId,
                openOnly: parsed.openOnly,
                confidence: 0.7,
                needsClarification: false,
                clarificationPrompt: null,
              },
              shops: fallbackShops.map((shop) => ({
                shop,
                relevanceScore: 50,
                matchedProducts: [],
                matchReasons: ['Local catalog fallback'],
              })),
              products: [],
              totalMatchedShops: fallbackShops.length,
              totalMatchedProducts: 0,
            });
            setShops(fallbackShops);
            return;
          } catch {
            // Fall through to ErrorBanner if even catalog endpoint is unreachable
          }
        }
        setError(err instanceof Error ? err.message : 'Unable to fetch nearby shops.');
      } finally {
        setLoading(false);
      }
    },
    [
      activeCoordinates?.latitude,
      activeCoordinates?.longitude,
      openNowOnly,
      radiusMode,
      selectPickupSlotById,
      selectedCategory,
      selectedCity?.id,
      selectedCity?.name,
      showAllCities,
      sortBy,
      submittedQuery,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadShops(controller.signal);
    return () => controller.abort();
  }, [loadShops]);

  const effectiveRadiusDisplay = useMemo(() => {
    if (radiusMode === 'all' || showAllCities) return 'all' as const;
    if (typeof radiusMode === 'number') return radiusMode;
    const aiRadius = smartResult?.intent.radiusKm ?? activeIntent?.radiusKm;
    return aiRadius ?? ('all' as const);
  }, [activeIntent?.radiusKm, radiusMode, showAllCities, smartResult?.intent.radiusKm]);

  const displayedShops = useMemo(() => {
    if (smartResult) {
      const items = [...smartResult.shops];
      if (sortBy === 'rating') {
        items.sort((a, b) => b.shop.rating - a.shop.rating);
      } else if (sortBy === 'prep') {
        items.sort((a, b) => a.shop.prepMinutesMin - b.shop.prepMinutesMin);
      }
      return items.map((match) => ({
        shop: match.shop,
        matchingProducts: match.matchedProducts,
        bundleMatchLabel:
          match.matchedItemTerms && match.matchedItemTerms.length >= 2
            ? `All ${match.matchedItemTerms.length} items in stock (${match.matchedItemTerms.join(' + ')})`
            : undefined,
      }));
    }

    const queryTerm = (activeIntent?.productQuery || searchQuery).trim().toLowerCase();
    return shops.map((shop) => {
      const products = (shop.products ?? []).filter((p) => p.isAvailable && p.stockCount > 0);
      const matchingProducts = queryTerm
        ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(queryTerm) ||
            (p.description ?? '').toLowerCase().includes(queryTerm) ||
            p.category.toLowerCase().includes(queryTerm),
        )
        : [];
      return { shop, matchingProducts, bundleMatchLabel: undefined };
    });
  }, [activeIntent?.productQuery, searchQuery, shops, smartResult, sortBy]);

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
          Discover Nearby Shops
        </h1>
        <p className="text-sm text-fg-secondary">
          Ask naturally in plain language or filter by category to pre-order from verified neighborhood stores.
        </p>
      </div>

      <NaturalSearchBar
        compact
        value={searchQuery}
        loading={loading && Boolean(submittedQuery)}
        smartResult={smartResult}
        onChange={(val) => {
          setSearchQuery(val);
          if (!val.trim()) {
            setSubmittedQuery('');
            setActiveIntent(null);
            setSmartResult(null);
          }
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
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${active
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

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <span className="text-xs font-semibold text-fg-muted">Nearby Radius:</span>
          {RADIUS_OPTIONS.map((opt) => {
            const active = effectiveRadiusDisplay === opt.value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                data-testid={`radius-pill-${opt.value}`}
                onClick={() => {
                  setRadiusMode(opt.value);
                  if (opt.value !== 'all' && showAllCities) {
                    setShowAllCities(false);
                  }
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${active
                  ? 'bg-brand text-white shadow-sm'
                  : 'bg-surface-muted text-fg-secondary hover:text-fg'
                  }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </Card>

      {!loading && !error && smartResult && smartResult.products.length > 0 && (
        <section className="space-y-3" data-testid="smart-matched-products">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight text-fg">
              <SparklesIcon className="h-4 w-4 text-brand" />
              Matched Products Ready to Pre-Order ({smartResult.products.length})
            </h2>
            <span className="text-xs text-fg-muted">Live catalog inventory</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {smartResult.products.slice(0, 6).map((item) => (
              <Card key={item.product.id} className="flex flex-col justify-between p-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="neutral">{item.product.category}</Badge>
                    <Badge variant={item.product.stockCount > 0 ? 'success' : 'danger'}>
                      {item.product.stockCount > 0
                        ? `${item.product.stockCount} in stock`
                        : 'Out of stock'}
                    </Badge>
                  </div>
                  <h3 className="text-sm font-bold text-fg">{item.product.name}</h3>
                  <p className="text-xs text-fg-muted">
                    {item.shopName} · {item.shopNeighborhood}
                    {item.distanceKm !== undefined ? ` · ${item.distanceKm.toFixed(1)} km` : ''}
                  </p>
                  <p className="text-[11px] font-medium text-brand-soft-fg">{item.matchReason}</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <div>
                    <span className="text-sm font-extrabold text-fg">
                      {formatPriceMinor(item.product.priceMinor, item.product.currency)}
                    </span>
                    <span className="ml-1 text-[11px] text-fg-muted">
                      · {item.product.unitLabel}
                    </span>
                  </div>
                  <Link href={`/customer/shops/${item.shopId}`}>
                    <Button variant="secondary" size="sm">
                      Order
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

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
            smartResult?.intent.clarificationPrompt
              ? smartResult.intent.clarificationPrompt
              : (smartResult ? smartResult.intent.productQuery : activeIntent?.productQuery)
                ? `No currently seeded shops in ${showAllCities ? 'all cities' : selectedCity?.name ?? 'this city'
                } matched "${smartResult ? smartResult.intent.productQuery : activeIntent?.productQuery
                }". Try browsing all nearby shops or resetting filters.`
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
          {displayedShops.map(({ shop, matchingProducts, bundleMatchLabel }) => (
            <ShopCard
              key={shop.id}
              shop={shop}
              highlightedProductNames={matchingProducts.map((p) => p.name)}
              bundleMatchLabel={bundleMatchLabel}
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
