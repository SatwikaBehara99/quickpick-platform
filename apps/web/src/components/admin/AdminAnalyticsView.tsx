'use client';

import {
  AdminAnalyticsData,
  OrderStatus,
  ShopStatus,
} from '@quickpick/shared-types';
import React from 'react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/StatePanels';
import { formatPriceMinor } from '@/data/demo-customer-data';

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string; badge: BadgeVariant }
> = {
  [OrderStatus.PENDING]: {
    label: 'Pending',
    colorClass: 'bg-amber-500',
    badge: 'warning',
  },
  [OrderStatus.CONFIRMED]: {
    label: 'Confirmed',
    colorClass: 'bg-sky-500',
    badge: 'brand',
  },
  [OrderStatus.PREPARING]: {
    label: 'Preparing',
    colorClass: 'bg-indigo-500',
    badge: 'brand',
  },
  [OrderStatus.READY_FOR_PICKUP]: {
    label: 'Ready for Pickup',
    colorClass: 'bg-emerald-500',
    badge: 'success',
  },
  [OrderStatus.PICKED_UP]: {
    label: 'Picked Up',
    colorClass: 'bg-emerald-600',
    badge: 'success',
  },
  [OrderStatus.CANCELLED]: {
    label: 'Cancelled',
    colorClass: 'bg-rose-500',
    badge: 'danger',
  },
  [OrderStatus.REJECTED]: {
    label: 'Rejected',
    colorClass: 'bg-rose-600',
    badge: 'danger',
  },
};

const SHOP_STATUS_BADGE: Record<ShopStatus, { label: string; variant: BadgeVariant }> = {
  [ShopStatus.APPROVED]: { label: 'Approved', variant: 'success' },
  [ShopStatus.PENDING_APPROVAL]: { label: 'Pending', variant: 'warning' },
  [ShopStatus.SUSPENDED]: { label: 'Suspended', variant: 'danger' },
  [ShopStatus.REJECTED]: { label: 'Rejected', variant: 'danger' },
};

/** Responsive PostgreSQL-backed admin charts and summaries cleanly distinguishing pay-at-pickup order totals. */
export function AdminAnalyticsView({ data }: { data: AdminAnalyticsData }) {
  const maxDailyOrders = Math.max(1, ...data.ordersOverTime.map((d) => d.orders));
  const maxDailyTotal = Math.max(1, ...data.ordersOverTime.map((d) => d.orderTotalMinor));
  const totalOrdersCount = data.statusDistribution.reduce((sum, s) => sum + s.count, 0);
  const maxShopTotal = Math.max(1, ...data.shopPerformance.map((s) => s.orderTotalMinor));

  return (
    <div className="space-y-6" data-testid="admin-analytics-view">
      {/* Pay-at-Pickup Clarification Banner */}
      <Card className="border-brand/25 bg-brand-soft/60 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="brand">Pay-at-Pickup Accounting</Badge>
          <span className="font-medium text-fg">{data.totalsNote}</span>
        </div>
      </Card>

      {/* Orders & Order Value Over Last 14 Days */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-fg">Orders Over Time (14 Days)</h2>
              <p className="text-xs text-fg-muted">
                Daily customer pre-orders vs completed pickups
              </p>
            </div>
            <Badge variant="neutral" className="shrink-0 whitespace-nowrap">
              Live PostgreSQL
            </Badge>
          </div>

          <div className="flex h-48 items-end gap-1.5 rounded-2xl border border-border bg-surface-muted px-3 pb-3 pt-6">
            {data.ordersOverTime.map((day) => {
              const totalHeightPct = Math.round((day.orders / maxDailyOrders) * 100);
              const completedHeightPct = Math.round(
                (day.completedOrders / maxDailyOrders) * 100,
              );
              const dayNum = day.date.slice(8);
              return (
                <div
                  key={day.date}
                  title={`${day.label}: ${day.orders} orders (${day.completedOrders} picked up)`}
                  className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                >
                  <div className="text-[10px] font-semibold text-fg-muted opacity-0 transition group-hover:opacity-100">
                    {day.orders}
                  </div>
                  <div className="relative flex h-28 w-full items-end justify-center gap-0.5">
                    <div
                      className={`w-full max-w-[14px] rounded-t transition-all ${
                        day.orders > 0
                          ? 'bg-brand/40 dark:bg-brand/50'
                          : 'bg-border/60 dark:bg-border/70'
                      }`}
                      style={{
                        height: `${day.orders > 0 ? Math.max(14, totalHeightPct) : 6}%`,
                      }}
                    />
                    {day.completedOrders > 0 && (
                      <div
                        className="w-full max-w-[8px] rounded-t bg-brand transition-all"
                        style={{ height: `${Math.max(14, completedHeightPct)}%` }}
                      />
                    )}
                  </div>
                  <span className="w-full truncate text-center text-[10px] font-medium text-fg-muted">
                    {dayNum}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-fg">Gross Order Value Trend (14 Days)</h2>
              <p className="text-xs text-fg-muted">
                Daily pre-order totals excluding cancelled & rejected orders
              </p>
            </div>
            <Badge variant="success" className="shrink-0 whitespace-nowrap">
              Pay-at-Pickup Value
            </Badge>
          </div>

          <div className="flex h-48 items-end gap-1.5 rounded-2xl border border-border bg-surface-muted px-3 pb-3 pt-6">
            {data.ordersOverTime.map((day) => {
              const heightPct = Math.round((day.orderTotalMinor / maxDailyTotal) * 100);
              const dayNum = day.date.slice(8);
              return (
                <div
                  key={day.date}
                  title={`${day.label}: ${formatPriceMinor(day.orderTotalMinor)}`}
                  className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                >
                  <div className="truncate text-[9px] font-semibold text-fg-muted opacity-0 transition group-hover:opacity-100">
                    {day.orderTotalMinor > 0 ? formatPriceMinor(day.orderTotalMinor) : '₹0'}
                  </div>
                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-[18px] rounded-t transition-all ${
                        day.orderTotalMinor > 0
                          ? 'bg-emerald-500/85 dark:bg-emerald-400/85'
                          : 'bg-border/60 dark:bg-border/70'
                      }`}
                      style={{
                        height: `${day.orderTotalMinor > 0 ? Math.max(14, heightPct) : 6}%`,
                      }}
                    />
                  </div>
                  <span className="w-full truncate text-center text-[10px] font-medium text-fg-muted">
                    {dayNum}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Order Status Distribution & Top Products */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-bold text-fg">Order Status Distribution</h2>
            <p className="text-xs text-fg-muted">
              Across {totalOrdersCount} platform pre-order{totalOrdersCount === 1 ? '' : 's'}
            </p>
          </div>

          <div className="space-y-3">
            {data.statusDistribution.map((row) => {
              const meta = ORDER_STATUS_META[row.status];
              const pct =
                totalOrdersCount > 0 ? Math.round((row.count / totalOrdersCount) * 100) : 0;
              return (
                <div key={row.status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <Badge variant={meta.badge}>{meta.label}</Badge>
                    <span className="font-semibold text-fg">
                      {row.count} <span className="text-fg-muted">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className={`h-full rounded-full ${meta.colorClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-bold text-fg">Top Ordered Products</h2>
            <p className="text-xs text-fg-muted">
              Ranked by reserved & completed units across active pre-orders
            </p>
          </div>

          {data.topProducts.length === 0 ? (
            <EmptyState
              title="No product order volume yet"
              description="Once customers place pre-orders, top-ordered local items appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {data.topProducts.map((item, idx) => (
                <div
                  key={item.productId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand-soft-fg">
                        {idx + 1}
                      </span>
                      <span className="truncate font-bold text-fg">{item.productName}</span>
                    </div>
                    <div className="mt-0.5 pl-7 text-[11px] text-fg-muted">{item.shopName}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold text-fg">{item.unitsOrdered} units</div>
                    <div className="text-[11px] text-fg-muted">
                      {formatPriceMinor(item.grossOrderTotalMinor)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Shop Performance Table */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-fg">Shop Performance Breakdown</h2>
          <p className="text-xs text-fg-muted">
            Comparing order volume, gross pre-order totals, and picked-up store totals
          </p>
        </div>

        <div className="space-y-3">
          {data.shopPerformance.map((shop) => {
            const widthPct = Math.round((shop.orderTotalMinor / maxShopTotal) * 100);
            const statusInfo = SHOP_STATUS_BADGE[shop.status];
            return (
              <div
                key={shop.shopId}
                className="rounded-xl border border-border bg-surface-muted p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-fg">{shop.shopName}</span>
                    <Badge variant="neutral">{shop.category}</Badge>
                    <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="text-fg-secondary">
                      Orders: <strong className="text-fg">{shop.totalOrders}</strong> (
                      {shop.completedOrders} picked up)
                    </span>
                    <span className="text-fg-secondary">
                      Gross:{' '}
                      <strong className="text-fg">
                        {formatPriceMinor(shop.orderTotalMinor)}
                      </strong>
                    </span>
                    <span className="text-fg-secondary">
                      Picked Up:{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {formatPriceMinor(shop.pickedUpTotalMinor)}
                      </strong>
                    </span>
                  </div>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${shop.orderTotalMinor > 0 ? Math.max(4, widthPct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
