'use client';

import {
  OrderItemKind,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ScheduleMode,
  UserRole,
} from '@quickpick/shared-types';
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
import {
  cancelCustomerOrder,
  fetchMyOrders,
  simulateOrderDemoPayment,
} from '@/lib/api';

const STATUS_BADGE: Record<
  OrderStatus,
  { label: string; variant: 'brand' | 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  [OrderStatus.PENDING]: { label: 'Waiting for shop', variant: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Accepted', variant: 'brand' },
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
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async (silent = false) => {
    if (!authToken || authUser?.role !== UserRole.CUSTOMER) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await fetchMyOrders(authToken);
      setOrders(data);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to load your pickup orders.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [authToken, authUser?.role]);

  useEffect(() => {
    if (!authLoading) {
      void loadOrders();
    }
  }, [authLoading, loadOrders]);

  useEffect(() => {
    if (!authToken || authUser?.role !== UserRole.CUSTOMER) return;
    const timer = setInterval(() => void loadOrders(true), 15000);
    return () => clearInterval(timer);
  }, [authToken, authUser?.role, loadOrders]);

  const handleSimulateUpi = async (orderId: string, outcome: 'APPROVE' | 'FAIL') => {
    if (!authToken) return;
    setBusyOrderId(orderId);
    setError(null);
    try {
      const updated = await simulateOrderDemoPayment(authToken, orderId, outcome);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setActionFeedback(
        outcome === 'APPROVE'
          ? `Simulated UPI demo payment marked Paid for ${updated.orderNumber}.`
          : `Simulated UPI demo payment marked Failed for ${updated.orderNumber}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update simulated UPI payment.');
    } finally {
      setBusyOrderId(null);
    }
  };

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
                      {order.paymentMethod === PaymentMethod.UPI_DEMO
                        ? `UPI Demo (${order.paymentStatus ?? PaymentStatus.DEMO_PENDING})`
                        : 'Cash at Shop'}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-brand">
                      {order.scheduleMode === ScheduleMode.PICKUP_AT ? 'Pickup At' : 'Ready By'}
                    </div>
                  </div>
                </div>

                {order.status === OrderStatus.PENDING ? (
                  <div
                    data-testid={`customer-order-waiting-${order.orderNumber}`}
                    className="rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-xs dark:border-amber-500/30 dark:bg-amber-500/10"
                  >
                    <div className="font-bold text-amber-900 dark:text-amber-200">
                      Waiting for shop
                    </div>
                    <div className="mt-0.5 text-amber-800 dark:text-amber-300">
                      Your order was sent to {order.shopName ?? 'the shop'}. Your 6-digit pickup OTP will be visible here once accepted.
                    </div>
                  </div>
                ) : order.status === OrderStatus.REJECTED ? (
                  <div
                    data-testid={`customer-order-rejected-${order.orderNumber}`}
                    className="rounded-xl border border-rose-300/70 bg-rose-50 px-4 py-3 text-xs dark:border-rose-500/30 dark:bg-rose-500/10"
                  >
                    <div className="font-bold text-rose-800 dark:text-rose-200">
                      Order rejected by shop
                    </div>
                    {order.rejectionReason && (
                      <div className="mt-0.5 text-rose-700 dark:text-rose-300">
                        Reason: {order.rejectionReason}
                      </div>
                    )}
                  </div>
                ) : order.status !== OrderStatus.CANCELLED && (
                  <div
                    data-testid={`customer-order-otp-box-${order.orderNumber}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-brand/50 bg-brand-soft/70 px-4 py-3"
                  >
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-brand-soft-fg">
                        Pickup Verification OTP
                      </div>
                      <div className="text-xs text-fg-secondary">
                        Share this 6-digit code at {order.shopName ?? 'the counter'} to collect your order.
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        data-testid={`customer-order-otp-${order.orderNumber}`}
                        className="inline-block shrink-0 whitespace-nowrap rounded-xl border border-brand/30 bg-surface px-4 py-1.5 font-mono text-2xl font-black tracking-[0.25em] text-fg tabular-nums shadow-sm"
                      >
                        {order.pickupCode}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid={`copy-otp-${order.orderNumber}`}
                        onClick={() => {
                          void navigator.clipboard?.writeText(order.pickupCode);
                          setCopiedOrderId(order.id);
                          setTimeout(() => setCopiedOrderId((prev) => (prev === order.id ? null : prev)), 2000);
                        }}
                      >
                        {copiedOrderId === order.id ? 'Copied!' : 'Copy OTP'}
                      </Button>
                    </div>
                  </div>
                )}

                {order.paymentMethod === PaymentMethod.UPI_DEMO &&
                  (order.paymentStatus === PaymentStatus.DEMO_PENDING ||
                    order.paymentStatus === PaymentStatus.DEMO_FAILED) &&
                  order.status !== OrderStatus.CANCELLED &&
                  order.status !== OrderStatus.REJECTED && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/30 bg-brand-soft/40 p-3 text-xs">
                      <div>
                        <span className="font-bold text-fg">DEMO / SIMULATED UPI Payment:</span>{' '}
                        <span className="text-fg-secondary">
                          No real money or PINs required. Simulate outcome cleanly.
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={busyOrderId === order.id}
                          onClick={() => void handleSimulateUpi(order.id, 'APPROVE')}
                        >
                          Simulate UPI Success
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyOrderId === order.id}
                          onClick={() => void handleSimulateUpi(order.id, 'FAIL')}
                        >
                          Simulate Failure
                        </Button>
                      </div>
                    </div>
                  )}

                <div className="rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 py-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-fg">
                          {item.quantity} × {item.customText?.trim() || item.productNameSnapshot}
                        </span>
                        {item.itemKind === OrderItemKind.CUSTOM_TEXT && (
                          <Badge variant="warning">Price to be confirmed by shop</Badge>
                        )}
                      </div>
                      <span className="font-semibold text-fg-secondary">
                        {item.unitPriceMinor === 0 &&
                        item.itemKind === OrderItemKind.CUSTOM_TEXT
                          ? 'Shop to confirm'
                          : formatPriceMinor(item.unitPriceMinor * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                {(canCancel || order.pickupInstructions) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {order.pickupInstructions ? (
                      <span className="text-xs text-fg-muted">
                        Counter note: <strong className="text-fg-secondary">{order.pickupInstructions}</strong>
                      </span>
                    ) : (
                      <span />
                    )}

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
                )}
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
