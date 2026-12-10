'use client';

import { OrderStatus, OrderSummary } from '@quickpick/shared-types';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { CheckCircleIcon, ClockIcon, MapPinIcon } from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/StatePanels';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { cancelCustomerOrder, fetchOrderById } from '@/lib/api';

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
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const handleCancelOrder = async () => {
    if (!authToken || !order) return;
    setCancelling(true);
    try {
      const updated = await cancelCustomerOrder(authToken, order.id);
      setOrder(updated);
      setConfirmCancel(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel order.');
      setConfirmCancel(false);
    } finally {
      setCancelling(false);
    }
  };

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
      <div className="mx-auto max-w-3xl">
        <Skeleton className="h-80 w-full rounded-3xl" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          title={error ? 'Could not load order' : 'No pre-order selected'}
          description={
            error ??
            'Sign in, add items from a nearby shop, and place a pre-order to view your pickup verification code.'
          }
          action={
            <Link href="/customer">
              <Button>Discover Nearby Shops</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const currentIdx = ORDER_STEPS.findIndex((s) => s.status === order.status);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="border-brand/30 p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-brand">
              <CheckCircleIcon className="h-5 w-5" />
              Pre-Order Confirmed
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
              {order.shopName ?? 'Quick Pick Store'}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-fg-muted">
              <span>
                Order Number:{' '}
                <span className="font-mono font-semibold text-fg" data-testid="order-number">
                  {order.orderNumber}
                </span>
              </span>
              <Badge
                variant={
                  order.status === OrderStatus.CANCELLED ||
                  order.status === OrderStatus.REJECTED
                    ? 'danger'
                    : order.status === OrderStatus.PICKED_UP ||
                        order.status === OrderStatus.READY_FOR_PICKUP
                      ? 'success'
                      : 'brand'
                }
              >
                {order.status}
              </Badge>
            </div>
          </div>

          <div className="rounded-2xl border-2 border-dashed border-brand/50 bg-brand-soft px-6 py-4 text-center">
            <div className="text-[11px] font-bold uppercase tracking-widest text-brand-soft-fg">
              Pickup Verification Code
            </div>
            <div
              data-testid="pickup-code"
              className="mt-1 font-mono text-3xl font-extrabold tracking-widest text-fg"
            >
              {order.pickupCode}
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 rounded-2xl border border-border bg-surface-muted p-4 sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <ClockIcon className="mt-0.5 h-4 w-4 text-brand" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Pickup Window
              </div>
              <div className="text-sm font-bold text-fg">{order.pickupWindowLabel}</div>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPinIcon className="mt-0.5 h-4 w-4 text-brand" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Pickup Location
              </div>
              <div className="text-sm font-semibold text-fg">{order.shopAddress}</div>
              {order.pickupInstructions && (
                <div className="text-xs text-fg-secondary">{order.pickupInstructions}</div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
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
                      ? 'border-brand/30 bg-brand-soft text-brand-soft-fg'
                      : 'border-border bg-surface-muted text-fg-muted'
                  }`}
                >
                  {step.label}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 border-t border-border pt-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
            Order Items
          </h2>
          <ul className="mt-3 divide-y divide-border">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <span className="font-semibold text-fg">
                  {item.quantity} × {item.productNameSnapshot}
                </span>
                <span className="font-semibold text-fg">
                  {formatPriceMinor(item.unitPriceMinor * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {order.notes && (
            <div className="mt-3 rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs text-fg-secondary">
              <strong className="text-fg">Note:</strong> {order.notes}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
            <span className="text-sm font-semibold text-fg-secondary">Server-Verified Total</span>
            <span className="text-xl font-extrabold text-fg">
              {formatPriceMinor(order.totalMinor)}
            </span>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href={`/customer/shops/${order.shopId}`}>
            <Button variant="outline">← Back to {order.shopName ?? 'Shop'}</Button>
          </Link>
          <Link href="/customer/orders">
            <Button variant="outline">View All My Orders</Button>
          </Link>
          {(order.status === OrderStatus.PENDING || order.status === OrderStatus.CONFIRMED) &&
            authToken && (
              <Button
                variant="danger"
                data-testid="confirmation-cancel-order-btn"
                onClick={() => setConfirmCancel(true)}
              >
                Cancel Pre-Order
              </Button>
            )}
        </div>
        <Link href="/customer">
          <Button variant="secondary">Browse More Shops</Button>
        </Link>
      </div>

      <Dialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this pre-order?"
        subtitle={`Order ${order.orderNumber}`}
      >
        <p className="text-sm text-fg-secondary">
          Reserved items will be restored to {order.shopName ?? 'the shop'} immediately.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="outline" size="sm" onClick={() => setConfirmCancel(false)}>
            Keep Order
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={cancelling}
            onClick={() => void handleCancelOrder()}
          >
            {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl">
          <Skeleton className="h-80 w-full rounded-3xl" />
        </div>
      }
    >
      <OrderConfirmationContent />
    </Suspense>
  );
}
