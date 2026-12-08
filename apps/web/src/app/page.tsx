'use client';

import { ShopSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { CityAndLocationBar } from '@/components/customer/CityAndLocationBar';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { ShopCard } from '@/components/customer/ShopCard';
import {
  ArrowRightIcon,
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  SparklesIcon,
} from '@/components/ui/Icons';
import { SHOP_CATEGORIES } from '@/data/demo-customer-data';
import { fetchShops } from '@/lib/api';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Discover nearby shops',
    body: 'Pick your city or share device location to see approved neighborhood bakeries, cafes, grocers, and pharmacies around you.',
  },
  {
    step: '02',
    title: 'Pre-order & choose a slot',
    body: 'Check live stock before heading out, reserve your basket, and select an express or scheduled pickup window.',
  },
  {
    step: '03',
    title: 'Walk in & flash your code',
    body: 'Skip the billing line. Show your pickup verification code at the shop counter and collect your packed order in seconds.',
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { selectedCity, activeCoordinates } = useCustomerStore();
  const [heroQuery, setHeroQuery] = useState('');
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeaturedShops = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const list = await fetchShops(
          {
            cityId: selectedCity?.id,
            lat: activeCoordinates?.latitude,
            lng: activeCoordinates?.longitude,
            sort: 'distance',
          },
          signal,
        );
        if (list.length > 0) {
          setShops(list.slice(0, 3));
        } else {
          const all = await fetchShops(
            {
              lat: activeCoordinates?.latitude,
              lng: activeCoordinates?.longitude,
              sort: 'distance',
            },
            signal,
          );
          setShops(all.slice(0, 3));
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
    void loadFeaturedShops(controller.signal);
    return () => controller.abort();
  }, [loadFeaturedShops]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroQuery.trim();
    if (trimmed) {
      router.push(`/customer?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push('/customer');
    }
  };

  return (
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 p-7 text-white shadow-xl sm:p-12">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1 text-xs font-semibold text-emerald-200">
            <SparklesIcon className="h-3.5 w-3.5" />
            Live Local Storefronts · Express Pickup
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Skip the neighborhood line.{' '}
            <span className="text-emerald-400">Pre-order local, pick up fast.</span>
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Discover nearby bakeries, coffee bars, farm pantries, and pharmacies in{' '}
            <strong className="text-white">{selectedCity?.name ?? 'your city'}</strong>. Reserve
            in-stock items ahead of time and walk out with your packed order—zero delivery fees.
          </p>

          <form onSubmit={handleHeroSearch} className="flex flex-col gap-3 pt-2 sm:flex-row">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={heroQuery}
                onChange={(e) => setHeroQuery(e.target.value)}
                placeholder="Search sourdough, iced oat latte, pharmacies, or try AI discovery..."
                className="w-full rounded-2xl border border-white/15 bg-white/10 py-3.5 pl-11 pr-4 text-sm text-white placeholder:text-slate-400 outline-none transition focus:border-emerald-400 focus:bg-white/15"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              Explore Nearby Shops
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon className="h-4 w-4 text-emerald-400" />
              10–20 min average prep
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPinIcon className="h-4 w-4 text-emerald-400" />
              Device geolocation ready
            </span>
          </div>
        </div>
      </section>

      <CityAndLocationBar />

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Browse by Local Category
          </h2>
          <Link
            href="/customer"
            className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            View all shops →
          </Link>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {SHOP_CATEGORIES.map((category) => (
            <Link
              key={category}
              href={
                category === 'All'
                  ? '/customer'
                  : `/customer?category=${encodeURIComponent(category)}`
              }
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
            >
              {category}
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Featured Nearby Shops
            </h2>
            <p className="text-sm text-slate-600">
              Live storefronts from PostgreSQL sorted by distance from your city or device
              location.
            </p>
          </div>
          <Link
            href="/customer"
            className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Open full discovery
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 sm:flex-row sm:items-center">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadFeaturedShops()}
              className="rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          </div>
        ) : shops.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
            No approved shops are available yet.
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {shops.map((shop) => (
              <ShopCard key={shop.id} shop={shop} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-5">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">How Quick Pick Works</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-xs font-extrabold text-emerald-700">
                {item.step}
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            For Local Businesses
          </span>
          <h3 className="mt-1 text-lg font-bold text-slate-900">Merchant Fulfillment Portal</h3>
          <p className="mt-1 text-sm text-slate-600">
            Manage store inventory, prepare incoming pre-orders, and verify pickup codes.
          </p>
          <Link
            href="/merchant"
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Open Merchant Portal →
          </Link>
        </div>
        <div className="border-t border-slate-100 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Platform Governance
          </span>
          <h3 className="mt-1 text-lg font-bold text-slate-900">Admin Console</h3>
          <p className="mt-1 text-sm text-slate-600">
            Verify local shop registrations, manage approval status, and monitor operations.
          </p>
          <Link
            href="/admin"
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Open Admin Console →
          </Link>
        </div>
      </section>
    </div>
  );
}
