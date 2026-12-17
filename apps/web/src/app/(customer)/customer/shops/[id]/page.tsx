'use client';

import { ProductSummary, ShopSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { ProductCard } from '@/components/customer/ProductCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  ShoppingCartIcon,
  StarIcon,
} from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorBanner } from '@/components/ui/StatePanels';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { fetchShopById, fetchShopProducts } from '@/lib/api';

export default function ShopDetailPage() {
  const params = useParams<{ id: string }>();
  const {
    activeCoordinates,
    cartItems,
    addCustomItemToCart,
    cartCount,
    cartSubtotalMinor,
    openCart,
  } = useCustomerStore();
  const [customRequestText, setCustomRequestText] = useState('');
  const [customRequestQty, setCustomRequestQty] = useState(1);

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

  const groupedProducts = useMemo(() => {
    const map = new Map<string, ProductSummary[]>();
    for (const product of products) {
      const cat = product.category || 'General';
      const list = map.get(cat) ?? [];
      list.push(product);
      map.set(cat, list);
    }
    return Array.from(map.entries());
  }, [products]);

  if (loadingShop) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-52 w-full rounded-3xl" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <Skeleton key={idx} className="h-52 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="space-y-4">
        <ErrorBanner
          title={error ? 'Unable to load shop' : 'Shop not found'}
          message={error ?? 'This storefront could not be located.'}
          onRetry={() => void loadShop()}
        />
        <Link href="/customer" className="inline-block text-sm font-semibold text-brand">
          ← Back to nearby shops
        </Link>
      </div>
    );
  }

  const currentShopCartCount = cartItems[0]?.shopId === shop.id ? cartCount : 0;

  return (
    <div className="space-y-6 pb-20">
      <div>
        <Link
          href="/customer"
          className="text-sm font-semibold text-fg-secondary transition hover:text-fg"
        >
          ← Back to nearby shops
        </Link>
      </div>

      <Card className="p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral">{shop.category}</Badge>
              <Badge variant={shop.isOpen ? 'success' : 'neutral'}>
                {shop.isOpen ? 'Open for Pickup' : 'Currently Closed'}
              </Badge>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-4xl">
              {shop.name}
            </h1>
            {shop.description && (
              <p className="text-sm leading-relaxed text-fg-secondary sm:text-base">
                {shop.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-fg-muted">
              <span className="inline-flex items-center gap-1 text-amber-500">
                <StarIcon className="h-4 w-4" />
                <strong className="text-fg">{shop.rating.toFixed(1)}</strong> ({shop.reviewCount}{' '}
                reviews)
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPinIcon className="h-4 w-4 text-brand" />
                {shop.distanceKm !== undefined ? `${shop.distanceKm} km away · ` : ''}
                {shop.address}
              </span>
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="h-4 w-4" />
                Prep {shop.prepMinutesMin}–{shop.prepMinutesMax} mins · Hours {shop.openHours}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface-muted p-4 text-xs text-fg-secondary lg:max-w-xs">
            <div className="font-bold uppercase tracking-wider text-brand">
              Pickup Counter Note
            </div>
            <p className="mt-1 leading-relaxed">{shop.pickupInstructions}</p>
          </div>
        </div>
      </Card>

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {productCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedProductCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedProductCategory === cat
                  ? 'bg-fg text-canvas'
                  : 'bg-surface-muted text-fg-secondary hover:text-fg'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
            <input
              type="text"
              value={itemQuery}
              onChange={(e) => setItemQuery(e.target.value)}
              placeholder="Search items..."
              className="rounded-xl border border-border-strong bg-surface-muted py-2 pl-9 pr-3 text-xs text-fg placeholder:text-fg-muted outline-none focus:border-brand focus:bg-surface"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-fg-secondary">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
            />
            In stock only
          </label>
        </div>
      </Card>

      {loadingProducts ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <Skeleton key={idx} className="h-48 w-full rounded-2xl" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-5 w-5" />}
          title="No matching products"
          description="Try clearing the item search or category filter."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelectedProductCategory('All');
                setItemQuery('');
                setInStockOnly(false);
              }}
            >
              Show all items
            </Button>
          }
        />
      ) : selectedProductCategory === 'All' && groupedProducts.length > 1 ? (
        <div className="space-y-8" data-testid="shop-grouped-catalog">
          {groupedProducts.map(([categoryName, categoryItems]) => (
            <section key={categoryName} className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <h2 className="text-base font-extrabold tracking-tight text-fg">
                  {categoryName}
                </h2>
                <Badge variant="neutral">{categoryItems.length} items</Badge>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {categoryItems.map((product) => (
                  <ProductCard key={product.id} product={product} shop={shop} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} shop={shop} />
          ))}
        </section>
      )}

      <Card className="space-y-3 border-dashed border-brand/40 p-5">
        <div>
          <h2 className="text-sm font-bold text-fg">
            Need something not listed in {shop.name}&apos;s catalog?
          </h2>
          <p className="text-xs text-fg-muted">
            Add a free-text item request. Catalog totals only cover listed products; {shop.name} can accept the order or reject it with a reason if unavailable.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!customRequestText.trim()) return;
            addCustomItemToCart(shop, customRequestText.trim(), customRequestQty);
            setCustomRequestText('');
            setCustomRequestQty(1);
            openCart();
          }}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            data-testid="shop-custom-item-input"
            value={customRequestText}
            onChange={(e) => setCustomRequestText(e.target.value)}
            placeholder="e.g. 1 Open Notebook Packet or Fresh Homemade Ghee 500g"
            className="flex-1 rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-sm text-fg outline-none focus:border-brand focus:bg-surface"
          />
          <input
            type="number"
            min={1}
            max={50}
            value={customRequestQty}
            onChange={(e) => setCustomRequestQty(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
            aria-label="Custom item quantity"
            className="w-20 rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-fg outline-none focus:border-brand"
          />
          <Button type="submit" size="sm" data-testid="shop-custom-item-btn" disabled={!customRequestText.trim() || !shop.isOpen}>
            + Add Custom Request
          </Button>
        </form>
      </Card>

      {currentShopCartCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-20 mx-auto max-w-3xl">
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-brand/40 bg-elevated px-5 py-3.5 text-fg shadow-elevated">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
                <ShoppingCartIcon className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-bold">
                  {currentShopCartCount} {currentShopCartCount === 1 ? 'item' : 'items'} in pickup
                  cart
                </div>
                <div className="text-xs text-fg-muted">
                  Subtotal {formatPriceMinor(cartSubtotalMinor)} · Select pickup slot
                </div>
              </div>
            </div>
            <Button size="sm" onClick={openCart} data-testid="floating-cart-btn">
              Choose Pickup Time →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
