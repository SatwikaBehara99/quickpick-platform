'use client';

import { ShopSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { CityAndLocationBar } from '@/components/customer/CityAndLocationBar';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { NaturalSearchBar } from '@/components/customer/NaturalSearchBar';
import { ShopCard } from '@/components/customer/ShopCard';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ArrowRightIcon, ClockIcon, MapPinIcon, SparklesIcon, StoreIcon } from '@/components/ui/Icons';
import { ShopCardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorBanner } from '@/components/ui/StatePanels';
import { SHOP_CATEGORIES } from '@/data/demo-customer-data';
import { fetchShops } from '@/lib/api';
import { StructuredSearchIntent } from '@/lib/search-intent';

const PICKUP_STEPS = [
  {
    step: '01',
    title: 'Tell Quick Pick what you need',
    body: 'Search naturally by item, quantity, neighborhood, or pickup window.',
  },
  {
    step: '02',
    title: 'Reserve in-stock items',
    body: 'See real shop availability and prices before heading out—no wasted trips.',
  },
  {
    step: '03',
    title: 'Pick up with your 6-digit code',
    body: 'Walk past the line, show your verification code, and collect your packed bag.',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { selectedCity, activeCoordinates } = useCustomerStore();
  const [query, setQuery] = useState('');
  const [previewIntent, setPreviewIntent] = useState<StructuredSearchIntent | null>(null);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNearbyShops = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const cityList = await fetchShops(
          {
            cityId: selectedCity?.id,
            lat: activeCoordinates?.latitude,
            lng: activeCoordinates?.longitude,
            sort: 'distance',
          },
          signal,
        );
        if (cityList.length > 0) {
          setShops(cityList);
        } else {
          const fallbackList = await fetchShops(
            {
              lat: activeCoordinates?.latitude,
              lng: activeCoordinates?.longitude,
              sort: 'distance',
            },
            signal,
          );
          setShops(fallbackList);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load nearby shops.');
      } finally {
        setLoading(false);
      }
    },
    [activeCoordinates?.latitude, activeCoordinates?.longitude, selectedCity?.id],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadNearbyShops(controller.signal);
    return () => controller.abort();
  }, [loadNearbyShops]);

  const handleSearchSubmit = (submittedQuery: string, intent: StructuredSearchIntent) => {
    setPreviewIntent(intent);
    router.push(`/customer?q=${encodeURIComponent(submittedQuery)}`);
  };

  return (
    <div className="space-y-12">
      {/* Search-First Hero */}
      <section className="mx-auto max-w-4xl space-y-6 pt-4 text-center sm:pt-8">
        <div className="flex justify-center">
          <Badge variant="brand">
            <SparklesIcon className="h-3.5 w-3.5" />
            AI-Assisted Local Discovery · Zero Delivery Fees
          </Badge>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl font-extrabold tracking-tight text-fg sm:text-5xl">
            What are you looking for today?
          </h1>
          <p className="mx-auto max-w-2xl text-base text-fg-secondary sm:text-lg">
            Tell us what you need. Discover nearby shops and order for pickup.
          </p>
        </div>

        <div className="text-left">
          <NaturalSearchBar
            value={query}
            onChange={setQuery}
            onSubmitQuery={handleSearchSubmit}
            onReset={() => {
              setQuery('');
              setPreviewIntent(null);
            }}
            activeIntent={previewIntent}
            availableShops={shops}
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-1 text-xs font-medium text-fg-muted">
          <span className="inline-flex items-center gap-1.5">
            <MapPinIcon className="h-3.5 w-3.5 text-brand" />
            {selectedCity?.name ?? 'Select city'} pickup
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ClockIcon className="h-3.5 w-3.5 text-brand" />
            10–20 min average prep
          </span>
          <span className="inline-flex items-center gap-1.5">
            <StoreIcon className="h-3.5 w-3.5 text-brand" />
            Live shop inventory
          </span>
        </div>
      </section>

      <CityAndLocationBar />

      {/* Popular Categories */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-fg">Popular Categories</h2>
          <Link
            href="/customer"
            className="text-xs font-semibold text-brand transition hover:text-brand-hover"
          >
            Explore all shops →
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {SHOP_CATEGORIES.map((category) => (
            <Link
              key={category}
              href={
                category === 'All'
                  ? '/customer'
                  : `/customer?category=${encodeURIComponent(category)}`
              }
              className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-fg-secondary shadow-sm transition hover:border-brand/50 hover:bg-brand-soft hover:text-brand-soft-fg"
            >
              {category}
            </Link>
          ))}
        </div>
      </section>

      {/* Nearby Shops Preview */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-fg">
              Nearby Shops Ready for Pickup
            </h2>
            <p className="text-sm text-fg-muted">
              Real local storefronts and available items in{' '}
              <strong className="text-fg">{selectedCity?.name ?? 'your area'}</strong>.
            </p>
          </div>
          <Link
            href="/customer"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand transition hover:text-brand-hover"
          >
            View all nearby shops
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <ShopCardSkeleton key={idx} />
            ))}
          </div>
        ) : error ? (
          <ErrorBanner message={error} onRetry={() => void loadNearbyShops()} />
        ) : shops.length === 0 ? (
          <EmptyState
            icon={<StoreIcon className="h-5 w-5" />}
            title="No approved shops available yet"
            description="Check back soon or switch cities above to view nearby storefronts."
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shops.slice(0, 3).map((shop) => (
              <ShopCard key={shop.id} shop={shop} />
            ))}
          </div>
        )}
      </section>

      {/* Pickup-First Workflow */}
      <section className="grid gap-4 md:grid-cols-3">
        {PICKUP_STEPS.map((item) => (
          <Card key={item.step} className="p-6">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-xs font-extrabold text-brand-soft-fg">
              {item.step}
            </span>
            <h3 className="mt-4 text-base font-bold text-fg">{item.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-fg-secondary">{item.body}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}
