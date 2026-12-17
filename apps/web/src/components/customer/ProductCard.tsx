'use client';

import { ProductSummary, ShopSummary } from '@quickpick/shared-types';
import React, { useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ShoppingCartIcon } from '@/components/ui/Icons';
import { formatPriceMinor } from '@/data/demo-customer-data';

interface ProductCardProps {
  product: ProductSummary;
  shop: ShopSummary;
}

export function ProductCard({ product, shop }: ProductCardProps) {
  const { cartItems, addToCart, updateItemQuantity } = useCustomerStore();
  const [imageFailed, setImageFailed] = useState(false);
  const [pendingQty, setPendingQty] = useState(1);

  const cartItem = cartItems.find((item) => item.product.id === product.id);
  const inStock = product.isAvailable && product.stockCount > 0;
  const lowStock = inStock && product.stockCount <= 4;
  const showImage = Boolean(product.imageUrl && !imageFailed);

  return (
    <Card
      className={`flex flex-col justify-between p-5 ${
        inStock ? 'hover:border-border-strong' : 'opacity-70'
      }`}
    >
      <div>
        <div className="mb-3 overflow-hidden rounded-xl border border-border bg-surface-muted">
          {showImage ? (
            <img
              src={product.imageUrl!}
              alt={product.name}
              onError={() => setImageFailed(true)}
              className="h-36 w-full object-cover"
            />
          ) : (
            <div
              data-testid={`product-image-fallback-${product.id}`}
              className="flex h-24 w-full items-center justify-center gap-2 text-xs font-semibold text-fg-muted"
            >
              <ShoppingCartIcon className="h-4 w-4 text-brand" />
              <span>{product.category}</span>
            </div>
          )}
        </div>

        <div className="flex items-start justify-between gap-2">
          <Badge variant="neutral">{product.category}</Badge>
          {!inStock ? (
            <Badge variant="danger">Out of stock</Badge>
          ) : lowStock ? (
            <Badge variant="warning">Only {product.stockCount} left</Badge>
          ) : (
            <Badge variant="success">In stock ({product.stockCount})</Badge>
          )}
        </div>

        <h3 className="mt-3 text-base font-bold text-fg">{product.name}</h3>
        {product.description && (
          <p className="mt-1 text-sm leading-relaxed text-fg-secondary">{product.description}</p>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
        <div>
          <div className="text-base font-bold text-fg">
            {formatPriceMinor(product.priceMinor, product.currency)}
          </div>
          <div className="text-xs text-fg-muted">{product.unitLabel}</div>
        </div>

        {!inStock ? (
          <Button variant="outline" size="sm" disabled>
            Unavailable
          </Button>
        ) : cartItem ? (
          <div className="inline-flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-soft p-1">
            <button
              type="button"
              onClick={() => updateItemQuantity(product.id, -1)}
              aria-label={`Decrease ${product.name} quantity`}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface text-sm font-bold text-fg shadow-sm transition hover:bg-surface-muted"
            >
              −
            </button>
            <span className="min-w-[1.25rem] text-center text-sm font-bold text-brand-soft-fg">
              {cartItem.quantity}
            </span>
            <button
              type="button"
              onClick={() => updateItemQuantity(product.id, 1)}
              disabled={cartItem.quantity >= product.stockCount}
              aria-label={`Increase ${product.name} quantity`}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white shadow-sm transition hover:bg-brand-hover disabled:opacity-40"
            >
              +
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-border bg-surface-muted p-0.5">
              <button
                type="button"
                onClick={() => setPendingQty((q) => Math.max(1, q - 1))}
                aria-label={`Decrease quantity before adding ${product.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-fg hover:bg-surface"
              >
                −
              </button>
              <span className="min-w-[1.25rem] text-center text-xs font-bold text-fg">
                {pendingQty}
              </span>
              <button
                type="button"
                onClick={() => setPendingQty((q) => Math.min(product.stockCount, q + 1))}
                disabled={pendingQty >= product.stockCount}
                aria-label={`Increase quantity before adding ${product.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-fg hover:bg-surface disabled:opacity-40"
              >
                +
              </button>
            </div>
            <Button
              variant="primary"
              size="sm"
              data-testid={`add-product-${product.id}`}
              onClick={() => {
                addToCart(product, shop, pendingQty);
                setPendingQty(1);
              }}
            >
              + Add
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
