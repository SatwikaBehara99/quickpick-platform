import { ShopSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import React from 'react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ArrowRightIcon, ClockIcon, MapPinIcon, StarIcon, StoreIcon } from '@/components/ui/Icons';
import { formatPriceMinor } from '@/data/demo-customer-data';

interface ShopCardProps {
  shop: ShopSummary;
  highlightedProductNames?: string[];
  bundleMatchLabel?: string;
}

export function ShopCard({
  shop,
  highlightedProductNames = [],
  bundleMatchLabel,
}: ShopCardProps) {
  const products = shop.products ?? [];
  const availableProducts = products.filter((p) => p.isAvailable && p.stockCount > 0);
  const availableCount = shop.availableProductCount ?? availableProducts.length;
  const startingPrice =
    shop.startingPriceMinor ??
    products.reduce(
      (min, p) => (p.priceMinor < min ? p.priceMinor : min),
      products[0]?.priceMinor ?? 0,
    );

  const previewItems =
    highlightedProductNames.length > 0
      ? availableProducts.filter((p) => highlightedProductNames.includes(p.name)).slice(0, 2)
      : availableProducts.slice(0, 2);

  return (
    <Link
      href={`/customer/shops/${shop.id}`}
      data-testid={`shop-card-${shop.id}`}
      className="group block h-full"
    >
      <Card className="flex h-full flex-col justify-between p-5 transition duration-200 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <StoreIcon className="h-4 w-4" />
              </span>
              <Badge variant="neutral">{shop.category}</Badge>
            </div>
            <Badge variant={shop.isOpen ? 'success' : 'neutral'}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  shop.isOpen ? 'bg-emerald-500' : 'bg-fg-muted'
                }`}
              />
              {shop.isOpen ? 'Open for pickup' : 'Closed'}
            </Badge>
          </div>

          <div className="mt-4">
            {bundleMatchLabel && (
              <div className="mb-2">
                <Badge variant="brand">{bundleMatchLabel}</Badge>
              </div>
            )}
            <h3 className="text-lg font-bold tracking-tight text-fg transition group-hover:text-brand">
              {shop.name}
            </h3>
            <p className="mt-1 line-clamp-2 text-sm text-fg-secondary">{shop.tagline}</p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-fg-muted">
            <span className="inline-flex items-center gap-1 text-amber-500">
              <StarIcon className="h-3.5 w-3.5" />
              <strong className="text-fg">{shop.rating.toFixed(1)}</strong>
              <span>({shop.reviewCount})</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="h-3.5 w-3.5 text-brand" />
              {shop.distanceKm !== undefined ? `${shop.distanceKm} km · ` : ''}
              {shop.neighborhood}
            </span>
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="h-3.5 w-3.5" />
              {shop.prepMinutesMin}–{shop.prepMinutesMax} mins
            </span>
          </div>

          {previewItems.length > 0 && (
            <div className="mt-4 space-y-1.5 border-t border-border pt-3">
              {previewItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate font-medium text-fg-secondary">{item.name}</span>
                  <span className="shrink-0 font-semibold text-fg">
                    {formatPriceMinor(item.priceMinor, item.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5 text-xs">
          <span className="text-fg-muted">
            {availableCount} ready
            {startingPrice > 0 ? (
              <>
                {' '}
                · from <strong className="text-fg">{formatPriceMinor(startingPrice)}</strong>
              </>
            ) : null}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-brand transition group-hover:translate-x-0.5">
            Pre-order
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </span>
        </div>
      </Card>
    </Link>
  );
}
