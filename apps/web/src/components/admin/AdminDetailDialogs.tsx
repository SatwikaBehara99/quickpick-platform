'use client';

import {
  AdminOrderRecord,
  AdminShopDetail,
  AdminUserDetail,
  OrderStatus,
  ProductModerationStatus,
  ShopStatus,
} from '@quickpick/shared-types';
import React from 'react';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { formatPriceMinor } from '@/data/demo-customer-data';

export const SHOP_STATUS_BADGE: Record<ShopStatus, { label: string; variant: BadgeVariant }> = {
  [ShopStatus.PENDING_APPROVAL]: { label: 'Pending Review', variant: 'warning' },
  [ShopStatus.APPROVED]: { label: 'Approved', variant: 'success' },
  [ShopStatus.SUSPENDED]: { label: 'Suspended', variant: 'danger' },
  [ShopStatus.REJECTED]: { label: 'Rejected', variant: 'danger' },
};

export const MODERATION_BADGE: Record<
  ProductModerationStatus,
  { label: string; variant: BadgeVariant }
> = {
  [ProductModerationStatus.APPROVED]: { label: 'Approved', variant: 'success' },
  [ProductModerationStatus.PENDING]: { label: 'Pending Review', variant: 'warning' },
  [ProductModerationStatus.REJECTED]: { label: 'Rejected', variant: 'danger' },
};

export const ORDER_STATUS_BADGE: Record<OrderStatus, { label: string; variant: BadgeVariant }> = {
  [OrderStatus.PENDING]: { label: 'Pending', variant: 'warning' },
  [OrderStatus.CONFIRMED]: { label: 'Confirmed', variant: 'brand' },
  [OrderStatus.PREPARING]: { label: 'Preparing', variant: 'brand' },
  [OrderStatus.READY_FOR_PICKUP]: { label: 'Ready for Pickup', variant: 'success' },
  [OrderStatus.PICKED_UP]: { label: 'Picked Up', variant: 'success' },
  [OrderStatus.CANCELLED]: { label: 'Cancelled', variant: 'danger' },
  [OrderStatus.REJECTED]: { label: 'Rejected', variant: 'danger' },
};

interface PaginationBarProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}

/** Accessible pagination bar shared across Admin searchable tables. */
export function PaginationBar({
  page,
  totalPages,
  total,
  pageSize,
  onPageChange,
}: PaginationBarProps) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-fg-muted">
      <span>
        Showing <strong className="text-fg">{start}–{end}</strong> of{' '}
        <strong className="text-fg">{total}</strong> records
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <span className="px-2 font-semibold text-fg">
          Page {page} / {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

/** Modal displaying full merchant owner, products, and recent orders for a shop. */
export function AdminShopDetailDialog({
  shop,
  onClose,
}: {
  shop: AdminShopDetail | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={Boolean(shop)}
      onClose={onClose}
      title={shop?.name ?? 'Shop Details'}
      subtitle={shop ? `${shop.cityName} · ${shop.category}` : undefined}
      maxWidthClass="max-w-2xl"
    >
      {shop && (
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={SHOP_STATUS_BADGE[shop.status].variant}>
              {SHOP_STATUS_BADGE[shop.status].label}
            </Badge>
            <Badge variant={shop.isOpen ? 'success' : 'neutral'}>
              {shop.isOpen ? 'Open for Pickup' : 'Currently Closed'}
            </Badge>
            <Badge variant={shop.ownerIsActive ? 'success' : 'danger'}>
              Owner: {shop.ownerIsActive ? 'Active' : 'Suspended'}
            </Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface-muted p-3">
              <div className="font-semibold uppercase tracking-wider text-fg-muted">
                Merchant Owner
              </div>
              <div className="mt-1 font-bold text-fg">{shop.ownerName}</div>
              <div className="text-fg-secondary">{shop.ownerEmail}</div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted p-3">
              <div className="font-semibold uppercase tracking-wider text-fg-muted">
                Address & Hours
              </div>
              <div className="mt-1 font-semibold text-fg">{shop.address}</div>
              <div className="text-fg-secondary">
                {shop.openHours} · Prep {shop.prepMinutesMin}–{shop.prepMinutesMax} mins
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 font-bold text-fg">
              Catalog Items ({shop.products?.length ?? 0})
            </div>
            {(shop.products?.length ?? 0) === 0 ? (
              <p className="rounded-xl border border-border bg-surface-muted p-3 text-fg-muted">
                No products listed yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {shop.products?.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-fg">{p.name}</span>
                      <span className="ml-2 text-fg-muted">({p.category})</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-bold text-fg">{formatPriceMinor(p.priceMinor)}</span>
                      <Badge
                        variant={
                          MODERATION_BADGE[p.moderationStatus ?? ProductModerationStatus.APPROVED]
                            .variant
                        }
                      >
                        {
                          MODERATION_BADGE[p.moderationStatus ?? ProductModerationStatus.APPROVED]
                            .label
                        }
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-2 font-bold text-fg">
              Recent Orders ({shop.recentOrders.length})
            </div>
            {shop.recentOrders.length === 0 ? (
              <p className="rounded-xl border border-border bg-surface-muted p-3 text-fg-muted">
                No orders placed for this shop yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {shop.recentOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted px-3 py-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-fg">{o.orderNumber}</span>
                      <span className="ml-2 text-fg-secondary">{o.customerName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-fg">{formatPriceMinor(o.totalMinor)}</span>
                      <Badge variant={ORDER_STATUS_BADGE[o.status].variant}>
                        {ORDER_STATUS_BADGE[o.status].label}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** Modal displaying user profile, owned merchant shops, and recent customer orders. */
export function AdminUserDetailDialog({
  user,
  onClose,
}: {
  user: AdminUserDetail | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={Boolean(user)}
      onClose={onClose}
      title={user?.fullName ?? 'Account Details'}
      subtitle={user?.email}
      maxWidthClass="max-w-xl"
    >
      {user && (
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">{user.role}</Badge>
            <Badge variant={user.isActive ? 'success' : 'danger'}>
              {user.isActive ? 'Active Account' : 'Suspended Account'}
            </Badge>
            <span className="text-fg-muted">
              Joined {new Date(user.createdAt).toLocaleDateString()}
            </span>
          </div>

          {user.shops.length > 0 && (
            <div>
              <div className="mb-2 font-bold text-fg">Owned Shops ({user.shops.length})</div>
              <div className="space-y-1.5">
                {user.shops.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-surface-muted px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-fg">{s.name}</span>
                      <span className="ml-2 text-fg-muted">{s.category}</span>
                    </div>
                    <Badge variant={SHOP_STATUS_BADGE[s.status].variant}>
                      {SHOP_STATUS_BADGE[s.status].label}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 font-bold text-fg">
              Customer Pre-Orders ({user.recentOrders.length})
            </div>
            {user.recentOrders.length === 0 ? (
              <p className="rounded-xl border border-border bg-surface-muted p-3 text-fg-muted">
                No customer orders found for this account.
              </p>
            ) : (
              <div className="space-y-1.5">
                {user.recentOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-surface-muted px-3 py-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-fg">{o.orderNumber}</span>
                      <span className="ml-2 text-fg-secondary">{o.shopName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-fg">{formatPriceMinor(o.totalMinor)}</span>
                      <Badge variant={ORDER_STATUS_BADGE[o.status].variant}>
                        {ORDER_STATUS_BADGE[o.status].label}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** Read-only modal inspecting platform order items, customer, and shop context. */
export function AdminOrderDetailDialog({
  order,
  onClose,
}: {
  order: AdminOrderRecord | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={Boolean(order)}
      onClose={onClose}
      title={order ? `Order ${order.orderNumber}` : 'Order Details'}
      subtitle={
        order ? `Placed ${new Date(order.createdAt).toLocaleString()} · ${order.pickupWindowLabel}` : undefined
      }
      maxWidthClass="max-w-xl"
    >
      {order && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant={ORDER_STATUS_BADGE[order.status].variant}>
              {ORDER_STATUS_BADGE[order.status].label}
            </Badge>
            <span className="text-sm font-extrabold text-fg">
              Total: {formatPriceMinor(order.totalMinor)} (Pay at Pickup)
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface-muted p-3">
              <div className="font-semibold uppercase tracking-wider text-fg-muted">Customer</div>
              <div className="mt-1 font-bold text-fg">{order.customerName ?? 'Customer'}</div>
              <div className="text-fg-secondary">{order.customerEmail}</div>
            </div>
            <div className="rounded-xl border border-border bg-surface-muted p-3">
              <div className="font-semibold uppercase tracking-wider text-fg-muted">Shop</div>
              <div className="mt-1 font-bold text-fg">{order.shopName ?? order.shopId}</div>
              <div className="text-fg-secondary">{order.shopAddress}</div>
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-border bg-surface-muted p-3">
            <div className="font-semibold uppercase tracking-wider text-fg-muted">
              Ordered Items
            </div>
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-1">
                <span className="text-fg">
                  <strong>{item.quantity}x</strong> {item.productNameSnapshot}
                </span>
                <span className="font-semibold text-fg">
                  {formatPriceMinor(item.unitPriceMinor * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {order.notes && (
            <div className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-fg-secondary">
              <strong className="text-fg">Customer Note:</strong> {order.notes}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
