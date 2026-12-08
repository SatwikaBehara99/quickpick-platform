'use client';

import { OrderStatus, OrderSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { CheckCircleIcon, ClockIcon, MapPinIcon } from '@/components/ui/Icons';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { fetchOrderById } from '@/lib/api';

const ORDER_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: OrderStatus.PENDING, label: 'Order Placed' },
  { status: OrderStatus.CONFIRMED, label: 'Confirmed' },
  { status: OrderStatus.PREPARING, label: 'Preparing' },
  { status: OrderStatus.READY_FOR_PICKUP, label: 'Ready for Pickup' },
  { status: OrderStatus.PICKED_UP, label: 'Picked Up' },
];

function OrderConfirmationContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId');
  const { authToken, lastCreatedOrder } = useCustomerStore();

  const [order, setOrder] = useState<OrderSummary | null>(lastCreatedOrder);
  const [loading, setLoading] = useState(Boolean(orderId && !lastCreatedOrder));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;
    if (lastCreatedOrder?.id === orderId) {
      setOrder(lastCreatedOrder);
      setLoading(false);
      return;
    }
    if (!authToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchOrderById(authToken, orderId)
      .then((fetched) => {
        setOrder(fetched);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load order confirmation.');
      })
      .finally(() => setLoading(false));
  }, [authToken, lastCreatedOrder, orderId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
        Loading your order confirmation...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">
          {error ? 'Could not load order' : 'No pre-order selected'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {error ??
            'Sign in, add items from a nearby shop, and place a pre-order to view your pickup verification code.'}
        </p>
        <Link
          href="/customer"
          className="mt-5 inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Discover Nearby Shops
        </Link>
      </div>
    );
  }

  const currentIdx = ORDER_STEPS.findIndex((s) => s.status === order.status);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircleIcon className="h-5 w-5" />
              Pre-Order Confirmed in PostgreSQL
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {order.shopName ?? 'Quick Pick Store'}
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Order Number:{' '}
              <span className="font-mono font-semibold text-slate-800">{order.orderNumber}</span>
              {' · '}Status: <strong className="text-emerald-700">{order.status}</strong>
            </p>
          </div>

          <div className="rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-50/70 px-6 py-4 text-center">
            <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-800">
              Pickup Verification Code
            </div>
            <div className="mt-1 font-mono text-3xl font-extrabold tracking-widest text-slate-950">
              {order.pickupCode}
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <ClockIcon className="mt-0.5 h-4 w-4 text-emerald-700" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pickup Window
              </div>
              <div className="text-sm font-bold text-slate-900">{order.pickupWindowLabel}</div>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPinIcon className="mt-0.5 h-4 w-4 text-emerald-700" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pickup Location
              </div>
              <div className="text-sm font-semibold text-slate-900">{order.shopAddress}</div>
              {order.pickupInstructions && (
                <div className="text-xs text-slate-600">{order.pickupInstructions}</div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Fulfillment Status
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-5">
            {ORDER_STEPS.map((step, index) => {
              const reached = currentIdx >= index;
              return (
                <div
                  key={step.status}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                    reached
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {step.label}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Order Items
          </h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <span className="font-semibold text-slate-900">
                  {item.quantity} × {item.productNameSnapshot}
                </span>
                <span className="font-semibold text-slate-900">
                  {formatPriceMinor(item.unitPriceMinor * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {order.notes && (
            <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <strong>Note:</strong> {order.notes}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4">
            <span className="text-sm font-semibold text-slate-600">Server-Verified Total</span>
            <span className="text-xl font-extrabold text-slate-900">
              {formatPriceMinor(order.totalMinor)}
            </span>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/customer/shops/${order.shopId}`}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          ← Back to {order.shopName ?? 'Shop'}
        </Link>
        <Link
          href="/customer"
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Browse More Shops
        </Link>
      </div>
    </div>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Loading order confirmation...
        </div>
      }
    >
      <OrderConfirmationContent />
    </Suspense>
  );
}
