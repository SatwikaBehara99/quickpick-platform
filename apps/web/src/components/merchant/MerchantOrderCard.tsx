'use client';

import {
  OrderItemKind,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ScheduleMode,
} from '@quickpick/shared-types';
import React, { useState } from 'react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ClockIcon } from '@/components/ui/Icons';
import { Textarea } from '@/components/ui/Input';
import { formatPriceMinor } from '@/data/demo-customer-data';

const STATUS_BADGE_MAP: Record<OrderStatus, { label: string; variant: BadgeVariant }> = {
  [OrderStatus.PENDING]: { label: 'Waiting for Acceptance', variant: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Accepted', variant: 'brand' },
  [OrderStatus.PREPARING]: { label: 'Preparing', variant: 'brand' },
  [OrderStatus.READY_FOR_PICKUP]: { label: 'Ready for Pickup', variant: 'success' },
  [OrderStatus.PICKED_UP]: { label: 'Picked Up', variant: 'success' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', variant: 'danger' },
  [OrderStatus.REJECTED]: { label: 'Rejected', variant: 'danger' },
};

const QUICK_REJECTION_REASONS = [
  'Requested item is currently out of stock',
  'Cannot prepare by the requested time',
  'Unpriced custom request cannot be fulfilled',
];

interface MerchantOrderCardProps {
  order: OrderSummary;
  onUpdateStatus: (
    orderId: string,
    status: OrderStatus,
    options?: { pickupCode?: string; rejectionReason?: string },
  ) => Promise<void>;
}

export function MerchantOrderCard({ order, onUpdateStatus }: MerchantOrderCardProps) {
  const [busy, setBusy] = useState(false);
  const [inlineCode, setInlineCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmRejectOpen, setConfirmRejectOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectFormError, setRejectFormError] = useState<string | null>(null);

  const badge = STATUS_BADGE_MAP[order.status] ?? {
    label: order.status,
    variant: 'neutral' as BadgeVariant,
  };

  const runAction = async (
    status: OrderStatus,
    options?: { pickupCode?: string; rejectionReason?: string },
  ) => {
    setError(null);
    setBusy(true);
    try {
      await onUpdateStatus(order.id, status, options);
      setInlineCode('');
      setConfirmRejectOpen(false);
      setRejectionReason('');
      setRejectFormError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = rejectionReason.trim();
    if (!clean) {
      setRejectFormError('Please enter a reason for rejecting this order.');
      return;
    }
    setRejectFormError(null);
    void runAction(OrderStatus.REJECTED, { rejectionReason: clean });
  };

  const otpVisible =
    order.status !== OrderStatus.PENDING &&
    order.status !== OrderStatus.CANCELLED &&
    order.status !== OrderStatus.REJECTED;

  return (
    <>
      <Card data-testid={`merchant-order-${order.orderNumber}`} className="p-5">
        <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-extrabold text-fg">
                {order.orderNumber}
              </span>
              <Badge variant={badge.variant}>{badge.label}</Badge>
              <Badge variant="neutral">
                {order.scheduleMode === ScheduleMode.PICKUP_AT ? 'Pickup At' : 'Ready By'}
              </Badge>
              <Badge
                variant={
                  order.paymentMethod === PaymentMethod.UPI_DEMO ? 'warning' : 'neutral'
                }
              >
                {order.paymentMethod === PaymentMethod.UPI_DEMO
                  ? `UPI Demo (${order.paymentStatus ?? PaymentStatus.DEMO_PENDING})`
                  : 'Cash at Shop'}
              </Badge>
              {order.shopName && <Badge variant="neutral">{order.shopName}</Badge>}
            </div>
            <div className="text-xs text-fg-secondary">
              Customer: <strong className="text-fg">{order.customerName ?? 'Customer'}</strong>
              {order.customerEmail ? (
                <span className="text-fg-muted"> · {order.customerEmail}</span>
              ) : null}
              {order.customerPhone ? (
                <span className="text-fg-muted"> · {order.customerPhone}</span>
              ) : null}
            </div>
            <div className="inline-flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
              <ClockIcon className="h-3.5 w-3.5 text-brand" />
              <span>{order.pickupWindowLabel}</span>
              <span>·</span>
              <span>{new Date(order.createdAt).toLocaleString()}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 sm:text-right">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                Total
              </div>
              <div className="text-lg font-extrabold text-fg">
                {formatPriceMinor(order.totalMinor)}
              </div>
            </div>

            <div className="shrink-0 rounded-xl border border-border bg-surface-muted px-3 py-1.5 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                Pickup OTP
              </div>
              <div
                data-testid={`merchant-pickup-code-${order.orderNumber}`}
                className="whitespace-nowrap font-mono text-sm font-bold tracking-[0.18em] text-fg tabular-nums"
              >
                {otpVisible ? order.pickupCode : 'Pending Accept'}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <ul className="space-y-1.5">
            {order.items.map((item) => {
              const customerRequestLabel = item.customText?.trim() || item.productNameSnapshot;
              const matchedCatalogDiffers =
                item.itemKind !== OrderItemKind.CUSTOM_TEXT &&
                Boolean(item.customText?.trim()) &&
                item.customText!.trim().toLowerCase() !== item.productNameSnapshot.toLowerCase();
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm text-fg-secondary"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>
                        <strong className="text-fg">{item.quantity}×</strong>{' '}
                        <strong className="text-fg">{customerRequestLabel}</strong>
                      </span>
                      {item.itemKind === OrderItemKind.CUSTOM_TEXT ? (
                        <Badge variant="warning">Price to be confirmed by shop</Badge>
                      ) : (
                        <Badge variant="neutral">Catalog Product</Badge>
                      )}
                    </div>
                    {matchedCatalogDiffers && (
                      <div className="text-[11px] font-medium text-fg-muted">
                        Matched catalog item: {item.productNameSnapshot} ·{' '}
                        {formatPriceMinor(item.unitPriceMinor)}/unit
                      </div>
                    )}
                  </div>
                  <span className="font-semibold text-fg">
                    {item.unitPriceMinor === 0 && item.itemKind === OrderItemKind.CUSTOM_TEXT
                      ? 'To confirm'
                      : formatPriceMinor(item.unitPriceMinor * item.quantity)}
                  </span>
                </li>
              );
            })}
          </ul>

          {order.notes && (
            <div className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-fg-secondary">
              <strong className="text-fg">Customer Note:</strong> {order.notes}
            </div>
          )}

          {order.status === OrderStatus.REJECTED && order.rejectionReason && (
            <div className="rounded-xl border border-rose-300/60 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <strong>Rejection Reason:</strong> {order.rejectionReason}
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
          {order.status === OrderStatus.PENDING && (
            <>
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                data-testid={`accept-order-${order.orderNumber}`}
                onClick={() => void runAction(OrderStatus.CONFIRMED)}
              >
                Accept Order
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                data-testid={`reject-order-${order.orderNumber}`}
                onClick={() => {
                  setRejectionReason('');
                  setRejectFormError(null);
                  setConfirmRejectOpen(true);
                }}
              >
                Reject Order
              </Button>
            </>
          )}

          {order.status === OrderStatus.CONFIRMED && (
            <Button
              size="sm"
              disabled={busy}
              data-testid={`prepare-order-${order.orderNumber}`}
              onClick={() => void runAction(OrderStatus.PREPARING)}
            >
              Start Preparing
            </Button>
          )}

          {order.status === OrderStatus.PREPARING && (
            <Button
              size="sm"
              disabled={busy}
              data-testid={`ready-order-${order.orderNumber}`}
              onClick={() => void runAction(OrderStatus.READY_FOR_PICKUP)}
            >
              Mark Ready for Pickup
            </Button>
          )}

          {order.status === OrderStatus.READY_FOR_PICKUP && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(OrderStatus.PICKED_UP, { pickupCode: inlineCode });
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={inlineCode}
                onChange={(e) => setInlineCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                aria-label={`Pickup code for ${order.orderNumber}`}
                data-testid={`inline-code-${order.orderNumber}`}
                className="h-8 w-32 rounded-lg border border-border-strong bg-surface-muted px-3 font-mono text-xs font-bold tracking-widest text-fg placeholder:font-sans placeholder:tracking-normal placeholder:text-fg-muted outline-none focus:border-brand"
              />
              <Button
                type="submit"
                size="sm"
                disabled={busy || inlineCode.length !== 6}
                data-testid={`complete-order-${order.orderNumber}`}
              >
                Verify & Complete
              </Button>
            </form>
          )}

          {order.status === OrderStatus.PICKED_UP && (
            <span className="text-xs font-semibold text-brand">
              Verified & handed over to customer
            </span>
          )}
        </div>
      </Card>

      <Dialog
        open={confirmRejectOpen}
        onClose={() => setConfirmRejectOpen(false)}
        title={`Reject ${order.orderNumber}?`}
        subtitle="Provide a reason so the customer knows why the order was declined. Item stock is automatically restored."
      >
        <form onSubmit={handleConfirmReject} className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REJECTION_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setRejectionReason(preset);
                  setRejectFormError(null);
                }}
                className="rounded-lg border border-border bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-fg-secondary transition hover:border-border-strong hover:text-fg"
              >
                {preset}
              </button>
            ))}
          </div>

          <Textarea
            id={`reject-reason-${order.orderNumber}`}
            data-testid={`reject-reason-input-${order.orderNumber}`}
            label="Reason for rejection (required)"
            required
            rows={3}
            value={rejectionReason}
            onChange={(e) => {
              setRejectionReason(e.target.value);
              if (e.target.value.trim()) setRejectFormError(null);
            }}
            placeholder="Explain why you cannot fulfil this order..."
          />

          {rejectFormError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {rejectFormError}
            </div>
          )}

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmRejectOpen(false)}
            >
              Keep Order
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              disabled={busy || !rejectionReason.trim()}
              data-testid={`confirm-reject-${order.orderNumber}`}
            >
              {busy ? 'Rejecting...' : 'Confirm Reject'}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
