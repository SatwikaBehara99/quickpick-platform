'use client';

import {
  OrderItemKind,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ScheduleMode,
} from '@quickpick/shared-types';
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
import {
  cancelCustomerOrder,
  createSupportTicket,
  fetchOrderById,
  simulateOrderDemoPayment,
} from '@/lib/api';

const ORDER_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: OrderStatus.PENDING, label: 'Waiting for shop' },
  { status: OrderStatus.CONFIRMED, label: 'Accepted' },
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
  const [busyAction, setBusyAction] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportNotice, setSupportNotice] = useState<string | null>(null);
  const [copiedOtp, setCopiedOtp] = useState(false);

  const handleDemoPayment = async (outcome: 'APPROVE' | 'FAIL') => {
    if (!authToken || !order) return;
    setBusyAction(true);
    try {
      const updated = await simulateOrderDemoPayment(authToken, order.id, outcome);
      setOrder(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to simulate UPI payment.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !order) return;
    setBusyAction(true);
    try {
      await createSupportTicket(authToken, {
        orderId: order.id,
        subject: supportSubject,
        message: supportMessage,
      });
      setSupportOpen(false);
      setSupportSubject('');
      setSupportMessage('');
      setSupportNotice('Support ticket sent to Quick Pick Admin CRM.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support ticket.');
    } finally {
      setBusyAction(false);
    }
  };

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
    }
    if (!authToken) {
      setLoading(false);
      return;
    }

    const poll = (initial = false) => {
      if (initial && lastCreatedOrder?.id !== orderId) setLoading(true);
      fetchOrderById(authToken, orderId)
        .then((fetched) => {
          setOrder(fetched);
          setError(null);
        })
        .catch((err) => {
          if (initial) {
            setError(err instanceof Error ? err.message : 'Unable to load order confirmation.');
          }
        })
        .finally(() => {
          if (initial) setLoading(false);
        });
    };
    poll(true);
    const interval = setInterval(() => poll(false), 15000);
    return () => clearInterval(interval);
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
              {order.status === OrderStatus.PENDING
                ? 'Order Sent — Waiting for Shop'
                : order.status === OrderStatus.REJECTED
                  ? 'Order Rejected by Shop'
                  : order.status === OrderStatus.CANCELLED
                    ? 'Order Cancelled'
                    : 'Order Accepted'}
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
                      : order.status === OrderStatus.PENDING
                        ? 'warning'
                        : 'brand'
                }
              >
                {order.status === OrderStatus.PENDING ? 'Waiting for shop' : order.status}
              </Badge>
            </div>
          </div>

          {order.status === OrderStatus.PENDING ? (
            <div
              data-testid="pickup-code-pending"
              className="rounded-2xl border border-amber-300/70 bg-amber-50 px-5 py-4 text-center dark:border-amber-500/30 dark:bg-amber-500/10"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                Waiting for shop
              </div>
              <p className="mt-1 max-w-[230px] text-xs text-amber-800 dark:text-amber-300">
                Your 6-digit pickup OTP will appear here as soon as the shop accepts your order.
              </p>
            </div>
          ) : order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED ? (
            <div className="rounded-2xl border border-rose-300/70 bg-rose-50 px-5 py-4 text-center dark:border-rose-500/30 dark:bg-rose-500/10">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-800 dark:text-rose-200">
                {order.status === OrderStatus.REJECTED ? 'Order Rejected' : 'Order Cancelled'}
              </div>
              {order.rejectionReason && (
                <p className="mt-1 max-w-[240px] text-xs text-rose-700 dark:text-rose-300">
                  Reason: {order.rejectionReason}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-brand/50 bg-brand-soft px-6 py-4 text-center">
              <div className="text-[11px] font-bold uppercase tracking-widest text-brand-soft-fg">
                Pickup Verification OTP
              </div>
              <div
                data-testid="pickup-code"
                className="mt-1 inline-block whitespace-nowrap font-mono text-3xl font-black tracking-[0.28em] text-fg tabular-nums"
              >
                {order.pickupCode}
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(order.pickupCode);
                  setCopiedOtp(true);
                  setTimeout(() => setCopiedOtp(false), 2000);
                }}
                className="mt-2 inline-flex items-center rounded-lg border border-brand/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-brand hover:bg-surface-muted"
              >
                {copiedOtp ? 'OTP Copied!' : 'Copy OTP'}
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 grid gap-4 rounded-2xl border border-border bg-surface-muted p-4 sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <ClockIcon className="mt-0.5 h-4 w-4 text-brand" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                {order.scheduleMode === ScheduleMode.PICKUP_AT
                  ? 'Pickup At Schedule'
                  : 'Ready By Schedule'}
              </div>
              <div className="text-sm font-bold text-fg">{order.pickupWindowLabel}</div>
              {order.confirmedTime && (
                <div className="text-xs text-emerald-600 dark:text-emerald-400">
                  Merchant Confirmed: {new Date(order.confirmedTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <MapPinIcon className="mt-0.5 h-4 w-4 text-brand" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Payment & Pickup Location
              </div>
              <div className="text-sm font-semibold text-fg">
                {order.paymentMethod === PaymentMethod.UPI_DEMO
                  ? `UPI Demo (${order.paymentStatus ?? PaymentStatus.DEMO_PENDING})`
                  : 'Cash at Shop'}
              </div>
              <div className="text-xs text-fg-secondary">{order.shopAddress}</div>
              {order.pickupInstructions && (
                <div className="text-xs text-fg-secondary">{order.pickupInstructions}</div>
              )}
            </div>
          </div>
        </div>

          {order.status === OrderStatus.REJECTED && order.rejectionReason && (
            <div
              data-testid="confirmation-rejection-reason"
              className="mt-5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
            >
              <strong>Rejection reason from shop:</strong> {order.rejectionReason}
            </div>
          )}

        {order.paymentMethod === PaymentMethod.UPI_DEMO &&
          order.status !== OrderStatus.CANCELLED &&
          order.status !== OrderStatus.REJECTED && (
            <div
              data-testid="upi-demo-panel"
              className="mt-5 space-y-2 rounded-2xl border border-brand/30 bg-brand-soft/40 p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-fg">
                  UPI Demo Payment · {order.paymentStatus ?? PaymentStatus.DEMO_PENDING}
                </div>
                <Badge variant="warning">DEMO / SIMULATED</Badge>
              </div>
              <p className="text-fg-secondary">
                {order.paymentSimulatedNotice ||
                  'Portfolio UPI simulation only — zero real money or UPI PINs processed.'}
              </p>
              {(order.paymentStatus === PaymentStatus.DEMO_PENDING ||
                order.paymentStatus === PaymentStatus.DEMO_FAILED) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    disabled={busyAction}
                    data-testid="simulate-upi-approve-btn"
                    onClick={() => void handleDemoPayment('APPROVE')}
                  >
                    Simulate UPI Payment Success (Demo)
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyAction}
                    data-testid="simulate-upi-fail-btn"
                    onClick={() => void handleDemoPayment('FAIL')}
                  >
                    Simulate Payment Failure (Demo)
                  </Button>
                </div>
              )}
            </div>
          )}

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
                className="flex items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-fg">
                    {item.quantity} × {item.customText?.trim() || item.productNameSnapshot}
                  </span>
                  {item.itemKind === OrderItemKind.CUSTOM_TEXT && (
                    <Badge variant="warning">Price to be confirmed by shop</Badge>
                  )}
                </div>
                <span className="font-semibold text-fg">
                  {item.unitPriceMinor === 0 &&
                  item.itemKind === OrderItemKind.CUSTOM_TEXT
                    ? 'Shop to confirm'
                    : formatPriceMinor(item.unitPriceMinor * item.quantity)}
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
            <span className="text-sm font-semibold text-fg-secondary">Order Total</span>
            <span className="text-xl font-extrabold text-fg">
              {order.totalMinor === 0 &&
              order.items.some((i) => i.itemKind === OrderItemKind.CUSTOM_TEXT)
                ? 'To be confirmed by shop'
                : formatPriceMinor(order.totalMinor)}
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
        <div className="flex flex-wrap items-center gap-2">
          {authToken && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSupportOpen(true)}
              data-testid="order-help-btn"
            >
              Need Help?
            </Button>
          )}
          <Link href="/customer">
            <Button variant="secondary">Browse More Shops</Button>
          </Link>
        </div>
      </div>

      {supportNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          {supportNotice}
        </div>
      )}

      <Dialog
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        title="Contact Quick Pick Support"
        subtitle={`Order ${order.orderNumber}`}
      >
        <form onSubmit={(e) => void handleSubmitSupport(e)} className="space-y-3">
          <input
            type="text"
            required
            minLength={4}
            value={supportSubject}
            onChange={(e) => setSupportSubject(e.target.value)}
            placeholder="Subject (e.g. Pickup time clarification)"
            className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-brand"
          />
          <textarea
            rows={3}
            required
            minLength={6}
            value={supportMessage}
            onChange={(e) => setSupportMessage(e.target.value)}
            placeholder="Describe your question or issue for the Quick Pick Admin team..."
            className="w-full rounded-xl border border-border bg-surface p-3 text-sm text-fg outline-none focus:border-brand"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSupportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={busyAction}>
              {busyAction ? 'Sending...' : 'Submit Ticket'}
            </Button>
          </div>
        </form>
      </Dialog>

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
