import { ShopSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import React from 'react';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { ArrowRightIcon, ClockIcon, MapPinIcon, StarIcon } from '@/components/ui/Icons';

interface ShopCardProps {
  shop: ShopSummary;
  highlightedProductNames?: string[];
}

export function ShopCard({
  shop,
  highlightedProductNames = [],
}: ShopCardProps) {
  const products = shop.products ?? [];
  const availableCount =
    shop.availableProductCount ??
    products.filter((p) => p.isAvailable && p.stockCount > 0).length;
  const startingPrice =
    shop.startingPriceMinor ??
    products.reduce(
      (min, p) => (p.priceMinor < min ? p.priceMinor : min),
      products[0]?.priceMinor ?? 0,
    );

  return (
    <Link
      href={`/customer/shops/${shop.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
    >
      <div className={`relative bg-gradient-to-br ${shop.accentGradient} p-5`}>
        <div className="flex items-start justify-between gap-2">
          <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm">
            {shop.category}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              shop.isOpen
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800/85 text-slate-100'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                shop.isOpen ? 'bg-emerald-200' : 'bg-slate-400'
              }`}
            />
            {shop.isOpen ? 'Open now' : 'Closed'}
          </span>
        </div>

        <div className="mt-6">
          <h3 className="text-lg font-bold tracking-tight text-slate-900 group-hover:text-emerald-800">
            {shop.name}
          </h3>
          <p className="mt-1 line-clamp-2 text-sm text-slate-700">{shop.tagline}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1 text-amber-600">
              <StarIcon className="h-3.5 w-3.5" />
              <strong className="text-slate-900">{shop.rating.toFixed(1)}</strong>
              <span className="text-slate-400">({shop.reviewCount})</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="h-3.5 w-3.5 text-emerald-700" />
              {shop.distanceKm !== undefined ? `${shop.distanceKm} km · ` : ''}
              {shop.neighborhood}
            </span>
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="h-3.5 w-3.5 text-slate-500" />
              {shop.prepMinutesMin}–{shop.prepMinutesMax} mins
            </span>
          </div>

          {highlightedProductNames.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {highlightedProductNames.slice(0, 3).map((name) => (
                <span
                  key={name}
                  className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                >
                  {name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
          <span className="text-slate-500">
            {availableCount} items ready
            {startingPrice > 0 ? (
              <>
                {' '}
                · from <strong className="text-slate-900">{formatPriceMinor(startingPrice)}</strong>
              </>
            ) : null}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 transition group-hover:translate-x-0.5">
            Browse menu
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
