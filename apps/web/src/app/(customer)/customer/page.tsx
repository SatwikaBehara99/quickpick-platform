'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AiSearchPanel } from '@/components/customer/AiSearchPanel';
import { CityAndLocationBar } from '@/components/customer/CityAndLocationBar';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { DemoBanner } from '@/components/customer/DemoBanner';
import { ShopCard } from '@/components/customer/ShopCard';
import { SearchIcon } from '@/components/ui/Icons';
import {
  calculateDistanceKm,
  DEMO_SHOPS,
  parseAiPreviewIntent,
  SHOP_CATEGORIES,
} from '@/data/demo-customer-data';
import { AiParsedIntent, ShopCategory } from '@/types/customer';

type SortOption = 'distance' | 'rating' | 'prep';

function CustomerDiscoveryContent() {
  const searchParams = useSearchParams();
  const { selectedCity, activeCoordinates } = useCustomerStore();

  const initialCategory = (searchParams.get('category') as ShopCategory) || 'All';
  const initialQuery = searchParams.get('q') || '';

  const [selectedCategory, setSelectedCategory] = useState<ShopCategory>(
    SHOP_CATEGORIES.includes(initialCategory) ? initialCategory : 'All',
  );
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('distance');
  const [showAllCities, setShowAllCities] = useState(false);
  const [aiIntent, setAiIntent] = useState<AiParsedIntent | null>(() =>
    initialQuery.trim().split(/\s+/).length >= 3 ? parseAiPreviewIntent(initialQuery) : null,
  );

  useEffect(() => {
    const paramCat = searchParams.get('category') as ShopCategory | null;
    if (paramCat && SHOP_CATEGORIES.includes(paramCat)) {
      setSelectedCategory(paramCat);
    }
  }, [searchParams]);

  const handleApplyAiIntent = (intent: AiParsedIntent | null) => {
    setAiIntent(intent);
    if (intent?.detectedCategory) {
      setSelectedCategory(intent.detectedCategory);
    } else if (!intent) {
      setSelectedCategory('All');
    }
    if (intent?.openOnly) {
      setOpenNowOnly(true);
    }
  };

  const filteredShops = useMemo(() => {
    const cityScoped = showAllCities
      ? DEMO_SHOPS
      : DEMO_SHOPS.filter((s) => s.cityId === selectedCity.id);

    const baseList = cityScoped.length > 0 ? cityScoped : DEMO_SHOPS;

    const queryLower = searchQuery.trim().toLowerCase();

    return baseList
      .map((shop) => {
        const distanceKm = calculateDistanceKm(
          activeCoordinates.latitude,
          activeCoordinates.longitude,
          shop.latitude,
          shop.longitude,
        );

        const matchingProducts = shop.products.filter((product) => {
          const matchesQuery =
            !queryLower ||
            product.name.toLowerCase().includes(queryLower) ||
            product.description.toLowerCase().includes(queryLower) ||
            product.category.toLowerCase().includes(queryLower);

          const matchesAiKeywords =
            !aiIntent ||
            aiIntent.keywords.length === 0 ||
            aiIntent.keywords.some(
              (kw) =>
                product.name.toLowerCase().includes(kw) ||
                product.description.toLowerCase().includes(kw) ||
                shop.name.toLowerCase().includes(kw) ||
                shop.category.toLowerCase().includes(kw),
            );

          const matchesPrice =
            !aiIntent?.maxPriceMinor || product.priceMinor <= aiIntent.maxPriceMinor;

          return matchesQuery && matchesAiKeywords && matchesPrice;
        });

        const shopTextMatch =
          !queryLower ||
          shop.name.toLowerCase().includes(queryLower) ||
          shop.tagline.toLowerCase().includes(queryLower) ||
          shop.neighborhood.toLowerCase().includes(queryLower) ||
          shop.category.toLowerCase().includes(queryLower);

        return {
          shop,
          distanceKm,
          matchingProducts,
          shopTextMatch,
        };
      })
      .filter(({ shop, matchingProducts, shopTextMatch }) => {
        if (selectedCategory !== 'All' && shop.category !== selectedCategory) return false;
        if (openNowOnly && !shop.isOpen) return false;
        if (aiIntent?.fastPrepOnly && shop.prepMinutesMax > 15) return false;
        if (aiIntent && matchingProducts.length === 0) return false;
        if (queryLower && !shopTextMatch && matchingProducts.length === 0) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rating') return b.shop.rating - a.shop.rating;
        if (sortBy === 'prep') return a.shop.prepMinutesMin - b.shop.prepMinutesMin;
        return a.distanceKm - b.distanceKm;
      });
  }, [
    activeCoordinates.latitude,
    activeCoordinates.longitude,
    aiIntent,
    openNowOnly,
    searchQuery,
    selectedCategory,
    selectedCity.id,
    showAllCities,
    sortBy,
  ]);

  const hasCityShops = DEMO_SHOPS.some((s) => s.cityId === selectedCity.id);

  return (
    <div className="space-y-8">
      <DemoBanner
        title="Customer Discovery Preview"
        message="City selection, geolocation distance sorting, and AI intent matching run locally against demo shops until backend endpoints are connected."
      />

      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Discover Nearby Shops
        </h1>
        <p className="text-sm text-slate-600">
          Browse in-stock local businesses, compare pickup prep times, and reserve ahead.
        </p>
      </div>

      <CityAndLocationBar />

      <AiSearchPanel activeIntent={aiIntent} onApplyIntent={handleApplyAiIntent} />

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by shop name, neighborhood, or item..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={openNowOnly}
                onChange={(e) => setOpenNowOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              Open now only
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={showAllCities}
                onChange={(e) => setShowAllCities(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              All demo cities
            </label>

            <select
              aria-label="Sort shops"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
            >
              <option value="distance">Sort: Nearest first</option>
              <option value="prep">Sort: Fastest prep</option>
              <option value="rating">Sort: Highest rated</option>
            </select>
          </div>
        </div>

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
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </section>

      {!hasCityShops && !showAllCities && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          No sample shops are seeded specifically for <strong>{selectedCity.name}</strong> yet, so
          showing all available demo storefronts sorted by distance.
        </div>
      )}

      {filteredShops.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h3 className="text-base font-bold text-slate-900">No matching shops found</h3>
          <p className="mt-1 text-sm text-slate-600">
            Try clearing your search filters, disabling &quot;Open now only&quot;, or switching to
            all demo cities.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSearchQuery('');
              setOpenNowOnly(false);
              setAiIntent(null);
            }}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredShops.map(({ shop, distanceKm, matchingProducts }) => (
            <ShopCard
              key={shop.id}
              shop={shop}
              distanceKm={distanceKm}
              highlightedProductNames={
                aiIntent || searchQuery.trim()
                  ? matchingProducts.map((p) => p.name)
                  : []
              }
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
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          Loading nearby shops...
        </div>
      }
    >
      <CustomerDiscoveryContent />
    </Suspense>
  );
}
