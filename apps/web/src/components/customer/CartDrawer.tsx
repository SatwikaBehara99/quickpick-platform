'use client';

import { UserRole } from '@quickpick/shared-types';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ClockIcon, CloseIcon, ShoppingBagIcon } from '@/components/ui/Icons';
import { Textarea } from '@/components/ui/Input';
import { formatPriceMinor, PICKUP_SLOTS } from '@/data/demo-customer-data';

export function CartDrawer() {
  const router = useRouter();
  const {
    authUser,
    openAuthModal,
    cartItems,
    cartSubtotalMinor,
    isCartOpen,
    closeCart,
    updateItemQuantity,
    clearCart,
    shopConflict,
    confirmSwitchShop,
    dismissShopConflict,
    selectedPickupSlot,
    setSelectedPickupSlot,
    pickupNotes,
    setPickupNotes,
    submitPreOrder,
  } = useCustomerStore();

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeCart, isCartOpen]);

  const activeShopName = cartItems[0]?.shopName ?? null;
  const activeShopNeighborhood = cartItems[0]?.shopNeighborhood ?? '';

  const handlePlaceOrder = async () => {
    setSubmitError(null);
    if (!authUser) {
      openAuthModal();
      return;
    }
    if (authUser.role !== UserRole.CUSTOMER) {
      setSubmitError('Please sign in with a Customer account to place pre-orders.');
      return;
    }

    setSubmitting(true);
    try {
      const order = await submitPreOrder();
      router.push(`/customer/orders/confirmation?orderId=${encodeURIComponent(order.id)}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to place pre-order. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Dialog
        open={Boolean(shopConflict)}
        onClose={dismissShopConflict}
        title="Start a new pickup cart?"
      >
        <p className="text-sm text-fg-secondary">
          Your cart currently contains items from{' '}
          <strong className="text-fg">{shopConflict?.existingShopName}</strong>. Quick Pick
          pre-orders are placed one shop at a time. Replace your cart with{' '}
          <strong className="text-fg">{shopConflict?.incomingShop.name}</strong>?
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <Button variant="outline" size="sm" onClick={dismissShopConflict}>
            Keep existing
          </Button>
          <Button size="sm" onClick={confirmSwitchShop}>
            Switch shop
          </Button>
        </div>
      </Dialog>

      {isCartOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-slate-950/55 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCart();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pickup cart"
            className="flex h-full w-full max-w-md flex-col border-l border-border bg-elevated text-fg shadow-elevated"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBagIcon className="h-5 w-5 text-brand" />
                <div>
                  <h2 className="text-base font-bold text-fg">Pickup Cart</h2>
                  <p className="text-xs text-fg-muted">{activeShopName ?? 'No shop selected yet'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close pickup cart"
                className="rounded-lg p-1.5 text-fg-muted transition hover:bg-surface-muted hover:text-fg"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-fg-muted">
                    <ShoppingBagIcon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-fg">
                    Your pickup cart is empty
                  </h3>
                  <p className="mt-1 max-w-xs text-sm text-fg-muted">
                    Browse nearby shops and add in-stock items to select a pickup window.
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs text-fg-secondary">
                    <strong className="text-fg">Pay at Pickup Counter:</strong> Totals are verified
                    by the server and stock is reserved upon placing your order.
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                        Selected Items
                      </h3>
                      <button
                        type="button"
                        onClick={clearCart}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-500 dark:text-rose-400"
                      >
                        Clear cart
                      </button>
                    </div>

                    {cartItems.map((item) => (
                      <div
                        key={item.product.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-fg">
                            {item.product.name}
                          </div>
                          <div className="text-xs text-fg-muted">
                            {formatPriceMinor(item.product.priceMinor, item.product.currency)} ·{' '}
                            {item.product.unitLabel}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateItemQuantity(item.product.id, -1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-muted text-sm font-bold text-fg hover:border-border-strong"
                          >
                            −
                          </button>
                          <span className="w-5 text-center text-sm font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateItemQuantity(item.product.id, 1)}
                            disabled={item.quantity >= item.product.stockCount}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-muted text-sm font-bold text-fg hover:border-border-strong disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-muted">
                      <ClockIcon className="h-3.5 w-3.5" />
                      Select Pickup Window
                    </div>
                    <div className="grid gap-2">
                      {PICKUP_SLOTS.map((slot) => {
                        const active = selectedPickupSlot.id === slot.id;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => setSelectedPickupSlot(slot)}
                            className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${
                              active
                                ? 'border-brand bg-brand-soft ring-1 ring-brand'
                                : 'border-border bg-surface hover:border-border-strong'
                            }`}
                          >
                            <div>
                              <div className="text-sm font-semibold text-fg">{slot.label}</div>
                              <div className="text-xs text-fg-muted">{slot.windowText}</div>
                            </div>
                            {slot.badge && <Badge variant="success">{slot.badge}</Badge>}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Textarea
                    id="pickup-notes"
                    label="Pickup Instructions for Merchant (Optional)"
                    rows={2}
                    value={pickupNotes}
                    onChange={(e) => setPickupNotes(e.target.value)}
                    placeholder="e.g. Pack hot drinks separately, arriving on two-wheeler..."
                  />
                </>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="border-t border-border bg-surface px-6 py-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-fg-secondary">Pickup Total</span>
                  <span className="text-lg font-bold text-fg">
                    {formatPriceMinor(cartSubtotalMinor)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-fg-muted">
                  Zero delivery fees · Collect at {activeShopNeighborhood}
                </p>

                {submitError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                    {submitError}
                  </div>
                )}

                <Button
                  disabled={submitting}
                  onClick={handlePlaceOrder}
                  data-testid="checkout-submit-btn"
                  className="mt-4 w-full"
                  size="lg"
                >
                  {submitting
                    ? 'Submitting pre-order...'
                    : authUser
                      ? 'Confirm Pre-Order & Get Pickup Code'
                      : 'Sign In to Place Pre-Order'}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
