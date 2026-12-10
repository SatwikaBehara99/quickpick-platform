'use client';

import { OrderStatus, OrderSummary, UserRole } from '@quickpick/shared-types';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ClockIcon, MapPinIcon, ShoppingBagIcon } from '@/components/ui/Icons';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorBanner } from '@/components/ui/StatePanels';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { cancelCustomerOrder, fetchMyOrders } from '@/lib/api';

const STATUS_BADGE: Record<
  OrderStatus,
  { label: string; variant: 'brand' | 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  [OrderStatus.PENDING]: { label: 'Pending Review', variant: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Confirmed', variant: 'brand' },
  [OrderStatus.PREPARING]: { label: 'Preparing', variant: 'brand' },
  [OrderStatus.READY_FOR_PICKUP]: { label: 'Ready for Pickup', variant: 'success' },
  [OrderStatus.PICKED_UP]: { label: 'Picked Up', variant: 'success' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', variant: 'neutral' },
  [OrderStatus.REJECTED]: { label: 'Rejected', variant: 'danger' },
};

const CANCELLABLE_STATUSES = new Set<OrderStatus>([
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
]);

export default function CustomerOrdersPage() {
  const { authUser, authToken, authLoading, openAuthModal, signOut } = useCustomerStore();

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [confirmCancelOrder, setConfirmCancelOrder] = useState<OrderSummary | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!authToken || authUser?.role !== UserRole.CUSTOMER) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMyOrders(authToken);
      setOrders(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your pickup orders.');
    } finally {
      setLoading(false);
    }
  }, [authToken, authUser?.role]);

  useEffect(() => {
    if (!authLoading) {
      void loadOrders();
    }
  }, [authLoading, loadOrders]);

  const handleConfirmCancel = async () => {
    if (!authToken || !confirmCancelOrder) return;
    setCancelling(true);
    setError(null);
    setActionFeedback(null);
    try {
      const updated = await cancelCustomerOrder(authToken, confirmCancelOrder.id);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setActionFeedback(`Order ${updated.orderNumber} was cancelled and reserved stock has been released.`);
      setConfirmCancelOrder(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel this order.');
      setConfirmCancelOrder(null);
    } finally {
      setCancelling(false);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (filter === 'ACTIVE') {
        return [
          OrderStatus.PENDING,
          OrderStatus.CONFIRMED,
          OrderStatus.PREPARING,
          OrderStatus.READY_FOR_PICKUP,
        ].includes(order.status);
      }
      if (filter === 'COMPLETED') return order.status === OrderStatus.PICKED_UP;
      if (filter === 'CANCELLED') {
        return order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED;
      }
      return true;
    });
  }, [filter, orders]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-12 w-60" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<ShoppingBagIcon className="h-6 w-6" />}
          title="Sign in to view your pickup orders"
          description="Track your 6-digit pickup pass, live order readiness, and manage pending pre-orders."
          action={
            <Button onClick={openAuthModal} data-testid="orders-signin-btn">
              Sign In / Create Account
            </Button>
          }
        />
      </div>
    );
  }

  if (authUser.role !== UserRole.CUSTOMER) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<ShoppingBagIcon className="h-6 w-6" />}
          title="Customer account required"
          description={`Signed in as ${authUser.email} (${authUser.role}). Sign out to browse personal customer pickup orders.`}
          action={
            <Button variant="outline" onClick={signOut}>
              Sign Out
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
            My Pickup Orders
          </h1>
          <p className="text-sm text-fg-secondary">
            Live order history, pickup verification passes, and pending order cancellations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadOrders()}
            disabled={loading}
            data-testid="refresh-my-orders"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
          <Link href="/customer">
            <Button variant="secondary" size="sm">
              Explore Shops
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'ALL', label: `All (${orders.length})` },
            { id: 'ACTIVE', label: 'Active' },
            { id: 'COMPLETED', label: 'Completed' },
            { id: 'CANCELLED', label: 'Cancelled / Rejected' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-fg text-canvas'
                  : 'bg-surface-muted text-fg-secondary hover:text-fg'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {actionFeedback && (
        <div
          data-testid="order-cancel-feedback"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
        >
          {actionFeedback}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => void loadOrders()} />}

      {loading && orders.length === 0 ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-2xl" />
        </div>
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBagIcon className="h-6 w-6" />}
          title="No pickup orders found"
          description={
            filter === 'ALL'
              ? 'Place a pre-order from a nearby approved shop to see it here.'
              : 'Try switching order filters above.'
          }
          action={
            <Link href="/customer">
              <Button>Discover Nearby Shops</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4" data-testid="customer-orders-list">
          {filteredOrders.map((order) => {
            const badge = STATUS_BADGE[order.status];
            const canCancel = CANCELLABLE_STATUSES.has(order.status);
            return (
              <Card key={order.id} data-testid={`customer-order-card-${order.orderNumber}`} className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-fg">
                        {order.orderNumber}
                      </span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <h2 className="text-lg font-bold text-fg">
                      {order.shopName ?? 'Quick Pick Store'}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="h-3.5 w-3.5 text-brand" />
                        {order.pickupWindowLabel}
                      </span>
                      {order.shopAddress && (
                        <span className="inline-flex items-center gap-1">
                          <MapPinIcon className="h-3.5 w-3.5 text-brand" />
                          {order.shopAddress}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-lg font-extrabold text-fg">
                      {formatPriceMinor(order.totalMinor)}
                    </div>
                    <div className="text-[11px] font-medium text-fg-muted">
                      Pay at pickup · Pickup Pass:{' '}
                      <span className="font-mono font-bold text-fg">{order.pickupCode}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between py-1">
                      <span className="font-medium text-fg">
                        {item.quantity} × {item.productNameSnapshot}
                      </span>
                      <span className="font-semibold text-fg-secondary">
                        {formatPriceMinor(item.unitPriceMinor * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Link href={`/customer/orders/confirmation?orderId=${encodeURIComponent(order.id)}`}>
                    <Button variant="outline" size="sm" data-testid={`view-order-${order.orderNumber}`}>
                      View Pickup Pass & Details →
                    </Button>
                  </Link>

                  {canCancel && (
                    <Button
                      variant="danger"
                      size="sm"
                      data-testid={`cancel-order-${order.orderNumber}`}
                      onClick={() => setConfirmCancelOrder(order)}
                    >
                      Cancel Pre-Order
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(confirmCancelOrder)}
        onClose={() => setConfirmCancelOrder(null)}
        title="Cancel this pre-order?"
        subtitle={confirmCancelOrder ? `Order ${confirmCancelOrder.orderNumber}` : undefined}
      >
        <p className="text-sm text-fg-secondary">
          Cancelling releases your reserved items back to{' '}
          <strong className="text-fg">{confirmCancelOrder?.shopName}</strong> stock immediately. This
          cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmCancelOrder(null)}
            disabled={cancelling}
          >
            Keep Order
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={cancelling}
            data-testid="confirm-cancel-order-btn"
            onClick={() => void handleConfirmCancel()}
          >
            {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
