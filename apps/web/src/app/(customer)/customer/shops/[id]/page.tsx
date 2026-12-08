'use client';

import { ProductSummary, ShopSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { ProductCard } from '@/components/customer/ProductCard';
import {
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  ShoppingBagIcon,
  StarIcon,
} from '@/components/ui/Icons';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { fetchShopById, fetchShopProducts } from '@/lib/api';

export default function ShopDetailPage() {
  const params = useParams<{ id: string }>();
  const { activeCoordinates, cartItems, cartCount, cartSubtotalMinor, openCart } =
    useCustomerStore();

  const [shop, setShop] = useState<ShopSummary | null>(null);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [loadingShop, setLoadingShop] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedProductCategory, setSelectedProductCategory] = useState<string>('All');
  const [itemQuery, setItemQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  const loadShop = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingShop(true);
      setError(null);
      try {
        const fetched = await fetchShopById(
          params.id,
          activeCoordinates?.latitude,
          activeCoordinates?.longitude,
          signal,
        );
        setShop(fetched);
        setProducts(fetched.products ?? []);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load shop details.');
      } finally {
        setLoadingShop(false);
      }
    },
    [activeCoordinates?.latitude, activeCoordinates?.longitude, params.id],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadShop(controller.signal);
    return () => controller.abort();
  }, [loadShop]);

  useEffect(() => {
    if (!shop) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingProducts(true);
      try {
        const filtered = await fetchShopProducts(
          shop.id,
          {
            category: selectedProductCategory,
            search: itemQuery,
            inStockOnly,
          },
          controller.signal,
        );
        setProducts(filtered);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Unable to filter products.');
        }
      } finally {
        setLoadingProducts(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inStockOnly, itemQuery, selectedProductCategory, shop]);

  const productCategories = useMemo(() => {
    const base = shop?.products ?? products;
    return ['All', ...Array.from(new Set(base.map((p) => p.category)))];
  }, [products, shop?.products]);

  if (loadingShop) {
    return (
      <div className="space-y-6">
        <div className="h-52 animate-pulse rounded-3xl border border-slate-200 bg-white" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="text-xl font-bold text-slate-900">
          {error ? 'Unable to load shop' : 'Shop not found'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {error ?? 'This storefront could not be located.'}
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void loadShop()}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Retry
          </button>
          <Link
            href="/customer"
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Back to nearby shops
          </Link>
        </div>
      </div>
    );
  }

  const currentShopCartCount = cartItems[0]?.shopId === shop.id ? cartCount : 0;

  return (
    <div className="space-y-8 pb-20">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/customer"
          className="text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          ← Back to nearby shops
        </Link>
      </div>

      <section
        className={`rounded-3xl border border-slate-200 bg-gradient-to-br ${shop.accentGradient} p-6 shadow-sm sm:p-8`}
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm">
                {shop.category}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  shop.isOpen
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-100'
                }`}
              >
                {shop.isOpen ? 'Open for Pickup' : 'Currently Closed'}
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {shop.name}
            </h1>
            {shop.description && (
              <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
                {shop.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-1 text-amber-700">
                <StarIcon className="h-4 w-4" />
                <strong className="text-slate-900">{shop.rating.toFixed(1)}</strong> (
                {shop.reviewCount} reviews)
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPinIcon className="h-4 w-4 text-emerald-700" />
                {shop.distanceKm !== undefined ? `${shop.distanceKm} km away · ` : ''}
                {shop.address}
              </span>
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="h-4 w-4 text-slate-600" />
                Prep {shop.prepMinutesMin}–{shop.prepMinutesMax} mins · Hours {shop.openHours}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/60 bg-white/85 p-4 text-xs text-slate-700 shadow-sm backdrop-blur lg:max-w-xs">
            <div className="font-bold uppercase tracking-wider text-emerald-800">
              Pickup Counter Note
            </div>
            <p className="mt-1 leading-relaxed">{shop.pickupInstructions}</p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {productCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedProductCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedProductCategory === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={itemQuery}
              onChange={(e) => setItemQuery(e.target.value)}
              placeholder="Search items..."
              className="rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            In stock only
          </label>
        </div>
      </section>

      {loadingProducts ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h3 className="text-base font-bold text-slate-900">No matching products</h3>
          <p className="mt-1 text-sm text-slate-600">
            Try clearing the item search or category filter.
          </p>
        </div>
      ) : (
        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} shop={shop} />
          ))}
        </section>
      )}

      {currentShopCartCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-20 mx-auto max-w-3xl">
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-700 bg-slate-900 px-5 py-3.5 text-white shadow-xl">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
                <ShoppingBagIcon className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-bold">
                  {currentShopCartCount} {currentShopCartCount === 1 ? 'item' : 'items'} in pickup
                  cart
                </div>
                <div className="text-xs text-slate-300">
                  Subtotal {formatPriceMinor(cartSubtotalMinor)} · Select pickup slot
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={openCart}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              Choose Pickup Time →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
