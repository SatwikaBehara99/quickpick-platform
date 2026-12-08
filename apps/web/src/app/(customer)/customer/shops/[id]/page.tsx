'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useMemo, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { DemoBanner } from '@/components/customer/DemoBanner';
import { ProductCard } from '@/components/customer/ProductCard';
import {
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  ShoppingBagIcon,
  StarIcon,
} from '@/components/ui/Icons';
import {
  calculateDistanceKm,
  DEMO_SHOPS,
  formatPriceMinor,
} from '@/data/demo-customer-data';

export default function ShopDetailPage() {
  const params = useParams<{ id: string }>();
  const { activeCoordinates, cartItems, cartCount, cartSubtotalMinor, openCart } =
    useCustomerStore();

  const shop = useMemo(
    () => DEMO_SHOPS.find((s) => s.id === params.id) ?? null,
    [params.id],
  );

  const [selectedProductCategory, setSelectedProductCategory] = useState<string>('All');
  const [itemQuery, setItemQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  if (!shop) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="text-xl font-bold text-slate-900">Shop not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This demo storefront ID could not be located.
        </p>
        <Link
          href="/customer"
          className="mt-5 inline-block rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Back to nearby shops
        </Link>
      </div>
    );
  }

  const distanceKm = calculateDistanceKm(
    activeCoordinates.latitude,
    activeCoordinates.longitude,
    shop.latitude,
    shop.longitude,
  );

  const productCategories = ['All', ...Array.from(new Set(shop.products.map((p) => p.category)))];

  const filteredProducts = shop.products.filter((product) => {
    if (selectedProductCategory !== 'All' && product.category !== selectedProductCategory) {
      return false;
    }
    if (inStockOnly && (!product.isAvailable || product.stockCount <= 0)) {
      return false;
    }
    if (itemQuery.trim()) {
      const q = itemQuery.trim().toLowerCase();
      return (
        product.name.toLowerCase().includes(q) ||
        product.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const currentShopCartCount =
    cartItems[0]?.shopId === shop.id ? cartCount : 0;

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

      <DemoBanner
        title="Shop Catalog Preview"
        message="Inventory counts and prices are sample demo records until connected to PostgreSQL."
      />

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
            <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
              {shop.description}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-1 text-amber-700">
                <StarIcon className="h-4 w-4" />
                <strong className="text-slate-900">{shop.rating.toFixed(1)}</strong> (
                {shop.reviewCount} reviews)
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPinIcon className="h-4 w-4 text-emerald-700" />
                {distanceKm} km away · {shop.address}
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

      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredProducts.map((product) => (
          <ProductCard key={product.id} product={product} shop={shop} />
        ))}
      </section>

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
