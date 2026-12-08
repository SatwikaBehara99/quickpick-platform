'use client';

import { ProductSummary, ShopSummary } from '@quickpick/shared-types';
import React from 'react';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';

interface ProductCardProps {
  product: ProductSummary;
  shop: ShopSummary;
}

export function ProductCard({ product, shop }: ProductCardProps) {
  const { cartItems, addToCart, updateItemQuantity } = useCustomerStore();
  const cartItem = cartItems.find((item) => item.product.id === product.id);
  const inStock = product.isAvailable && product.stockCount > 0;
  const lowStock = inStock && product.stockCount <= 4;

  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition ${
        inStock
          ? 'border-slate-200 shadow-sm hover:border-slate-300'
          : 'border-slate-200/70 bg-slate-50/70 opacity-75'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {product.category}
          </span>
          {!inStock ? (
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
              Out of stock
            </span>
          ) : lowStock ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Only {product.stockCount} left
            </span>
          ) : (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              In stock ({product.stockCount})
            </span>
          )}
        </div>

        <h3 className="mt-3 text-base font-bold text-slate-900">{product.name}</h3>
        {product.description && (
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{product.description}</p>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <div>
          <div className="text-base font-bold text-slate-900">
            {formatPriceMinor(product.priceMinor, product.currency)}
          </div>
          <div className="text-xs text-slate-500">{product.unitLabel}</div>
        </div>

        {!inStock ? (
          <button
            type="button"
            disabled
            className="cursor-not-allowed rounded-xl bg-slate-200 px-4 py-2 text-xs font-semibold text-slate-500"
          >
            Unavailable
          </button>
        ) : cartItem ? (
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-1">
            <button
              type="button"
              onClick={() => updateItemQuantity(product.id, -1)}
              aria-label={`Decrease ${product.name} quantity`}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              −
            </button>
            <span className="min-w-[1.25rem] text-center text-sm font-bold text-emerald-900">
              {cartItem.quantity}
            </span>
            <button
              type="button"
              onClick={() => updateItemQuantity(product.id, 1)}
              disabled={cartItem.quantity >= product.stockCount}
              aria-label={`Increase ${product.name} quantity`}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-40"
            >
              +
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => addToCart(product, shop)}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            + Add to pickup
          </button>
        )}
      </div>
    </div>
  );
}
