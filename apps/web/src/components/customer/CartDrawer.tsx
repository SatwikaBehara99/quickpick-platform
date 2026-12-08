'use client';

import { UserRole } from '@quickpick/shared-types';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { formatPriceMinor, PICKUP_SLOTS } from '@/data/demo-customer-data';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { ClockIcon, CloseIcon, ShoppingBagIcon } from '@/components/ui/Icons';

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
      {shopConflict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Start a new pickup cart?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Your cart currently contains items from{' '}
              <strong className="text-slate-900">{shopConflict.existingShopName}</strong>. Quick
              Pick pre-orders are placed one shop at a time. Replace your cart with{' '}
              <strong className="text-slate-900">{shopConflict.incomingShop.name}</strong>?
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={dismissShopConflict}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep existing
              </button>
              <button
                type="button"
                onClick={confirmSwitchShop}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Switch shop
              </button>
            </div>
          </div>
        </div>
      )}

      {isCartOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBagIcon className="h-5 w-5 text-emerald-700" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">Pickup Cart</h2>
                  <p className="text-xs text-slate-500">
                    {activeShopName ?? 'No shop selected yet'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close pickup cart"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <ShoppingBagIcon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">
                    Your pickup cart is empty
                  </h3>
                  <p className="mt-1 max-w-xs text-sm text-slate-500">
                    Browse nearby shops and add in-stock items to select a pickup window.
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                    <strong>Pay at Pickup Counter:</strong> Totals are verified by the backend and
                    stock is reserved immediately upon placing your pre-order.
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Selected Items
                      </h3>
                      <button
                        type="button"
                        onClick={clearCart}
                        className="text-xs font-medium text-rose-600 hover:text-rose-700"
                      >
                        Clear cart
                      </button>
                    </div>

                    {cartItems.map((item) => (
                      <div
                        key={item.product.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {item.product.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatPriceMinor(item.product.priceMinor, item.product.currency)} ·{' '}
                            {item.product.unitLabel}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateItemQuantity(item.product.id, -1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50"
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
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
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
                                ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div>
                              <div className="text-sm font-semibold text-slate-900">
                                {slot.label}
                              </div>
                              <div className="text-xs text-slate-600">{slot.windowText}</div>
                            </div>
                            {slot.badge && (
                              <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                {slot.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pickup-notes"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                    >
                      Pickup Instructions for Merchant (Optional)
                    </label>
                    <textarea
                      id="pickup-notes"
                      rows={2}
                      value={pickupNotes}
                      onChange={(e) => setPickupNotes(e.target.value)}
                      placeholder="e.g. Pack hot drinks separately, arriving on two-wheeler..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                </>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50 px-6 py-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">Pickup Total</span>
                  <span className="text-lg font-bold text-slate-900">
                    {formatPriceMinor(cartSubtotalMinor)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Zero delivery fees · Collect at {activeShopNeighborhood}
                </p>

                {submitError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {submitError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handlePlaceOrder}
                  className="mt-4 w-full rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting
                    ? 'Submitting pre-order...'
                    : authUser
                      ? 'Confirm Pre-Order & Get Pickup Code'
                      : 'Sign In to Place Pre-Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
