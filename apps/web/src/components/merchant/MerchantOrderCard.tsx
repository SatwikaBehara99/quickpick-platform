'use client';

import { OrderStatus, OrderSummary } from '@quickpick/shared-types';
import React, { useState } from 'react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { ClockIcon } from '@/components/ui/Icons';
import { formatPriceMinor } from '@/data/demo-customer-data';

const STATUS_BADGE_MAP: Record<OrderStatus, { label: string; variant: BadgeVariant }> = {
  [OrderStatus.PENDING]: { label: 'Pending', variant: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Confirmed', variant: 'brand' },
  [OrderStatus.PREPARING]: { label: 'Preparing', variant: 'brand' },
  [OrderStatus.READY_FOR_PICKUP]: { label: 'Ready for Pickup', variant: 'success' },
  [OrderStatus.PICKED_UP]: { label: 'Picked Up', variant: 'success' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', variant: 'danger' },
  [OrderStatus.REJECTED]: { label: 'Rejected', variant: 'danger' },
};

interface MerchantOrderCardProps {
  order: OrderSummary;
  onUpdateStatus: (
    orderId: string,
    status: OrderStatus,
    pickupCode?: string,
  ) => Promise<void>;
}

export function MerchantOrderCard({
  order,
  onUpdateStatus,
}: MerchantOrderCardProps) {
  const [busy, setBusy] = useState(false);
  const [inlineCode, setInlineCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmRejectOpen, setConfirmRejectOpen] = useState(false);

  const badge = STATUS_BADGE_MAP[order.status] ?? {
    label: order.status,
    variant: 'neutral' as BadgeVariant,
  };

  const runAction = async (status: OrderStatus, code?: string) => {
    setError(null);
    setBusy(true);
    try {
      await onUpdateStatus(order.id, status, code);
      setInlineCode('');
      setConfirmRejectOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card data-testid={`merchant-order-${order.orderNumber}`} className="p-5">
        <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-extrabold text-fg">
                {order.orderNumber}
              </span>
              <Badge variant={badge.variant}>{badge.label}</Badge>
              {order.shopName && <Badge variant="neutral">{order.shopName}</Badge>}
            </div>
            <div className="text-xs text-fg-secondary">
              Customer:{' '}
              <strong className="text-fg">{order.customerName ?? 'Customer'}</strong>
              {order.customerEmail ? (
                <span className="text-fg-muted"> ({order.customerEmail})</span>
              ) : null}
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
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

            <div className="rounded-xl border border-border bg-surface-muted px-3 py-1.5 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                Pickup Code
              </div>
              <div className="font-mono text-xs font-bold tracking-widest text-fg">
                {order.status === OrderStatus.PICKED_UP ? order.pickupCode : '••••••'}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <ul className="space-y-1.5">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between text-sm text-fg-secondary"
              >
                <span>
                  <strong className="text-fg">{item.quantity}×</strong> {item.productNameSnapshot}
                </span>
                <span className="font-semibold text-fg">
                  {formatPriceMinor(item.unitPriceMinor * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {order.notes && (
            <div className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-fg-secondary">
              <strong className="text-fg">Customer Note:</strong> {order.notes}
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
                size="sm"
                disabled={busy}
                data-testid={`accept-order-${order.orderNumber}`}
                onClick={() => void runAction(OrderStatus.CONFIRMED)}
              >
                Accept Order
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                data-testid={`reject-order-${order.orderNumber}`}
                onClick={() => setConfirmRejectOpen(true)}
                className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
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
                void runAction(OrderStatus.PICKED_UP, inlineCode);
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
        subtitle="Rejecting restores item stock back to your shop inventory."
      >
        <p className="text-sm text-fg-secondary">
          Are you sure you want to reject this pre-order from{' '}
          <strong className="text-fg">{order.customerName ?? 'the customer'}</strong>?
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmRejectOpen(false)}
          >
            Keep Order
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={busy}
            data-testid={`confirm-reject-${order.orderNumber}`}
            onClick={() => void runAction(OrderStatus.REJECTED)}
          >
            Confirm Reject
          </Button>
        </div>
      </Dialog>
    </>
  );
}
