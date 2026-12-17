'use client';

import { PaymentMethod, UserRole } from '@quickpick/shared-types';
import { buildKolkataDateTimeIso } from '@quickpick/validation';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import {
  CalendarIcon,
  ClipboardListIcon,
  ClockIcon,
  CloseIcon,
  ShoppingCartIcon,
  TrashIcon,
} from '@/components/ui/Icons';
import { Textarea } from '@/components/ui/Input';
import { formatPriceMinor } from '@/data/demo-customer-data';
import { resolvePortalFromPortOrPath } from '@/lib/portal';

function toKolkataDateStr(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function toKolkataClockStr(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '10';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

function getDefaultKolkataPickupDateTime(): { dateStr: string; clockStr: string } {
  const target = new Date(Date.now() + 45 * 60 * 1000);
  const dateStr = toKolkataDateStr(target);
  const clockStr = toKolkataClockStr(target);
  const [hStr, mStr] = clockStr.split(':');
  const minsOfDay = Number(hStr) * 60 + Number(mStr);
  // If late night after 8:30 PM IST, default to tomorrow morning 10:00 IST cleanly
  if (minsOfDay >= 20 * 60 + 30 || minsOfDay < 8 * 60) {
    const tomorrow = new Date(Date.now() + (minsOfDay >= 20 * 60 + 30 ? 24 * 60 * 60 * 1000 : 0));
    return { dateStr: toKolkataDateStr(tomorrow), clockStr: '10:00' };
  }
  return { dateStr, clockStr };
}

export function CartDrawer() {
  const pathname = usePathname();
  const router = useRouter();
  const [clientPort, setClientPort] = useState<string | null>(null);
  const submitInFlightRef = useRef(false);
  const didInitScheduleRef = useRef(false);
  const nativeTimeRef = useRef<HTMLInputElement>(null);
  const {
    authUser,
    openAuthModal,
    cartItems,
    customCartItems,
    removeCustomCartItem,
    resolveCustomCartItemToProduct,
    cartSubtotalMinor,
    isCartOpen,
    openShoppingList,
    closeCart,
    updateItemQuantity,
    clearCart,
    shopConflict,
    confirmSwitchShop,
    dismissShopConflict,
    requestedTimeIso,
    setRequestedTimeIso,
    paymentMethod,
    setPaymentMethod,
    pickupNotes,
    setPickupNotes,
    submitPreOrder,
  } = useCustomerStore();

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [customDateStr, setCustomDateStr] = useState<string>(() => getDefaultKolkataPickupDateTime().dateStr);
  const [customClockText, setCustomClockText] = useState<string>(
    () => getDefaultKolkataPickupDateTime().clockStr,
  );
  const [customTimeError, setCustomTimeError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientPort(window.location.port || null);
    }
  }, []);

  const activeShopName = cartItems[0]?.shopName || customCartItems[0]?.shopName || null;
  const activeShopNeighborhood =
    cartItems[0]?.shopNeighborhood || customCartItems[0]?.shopNeighborhood || '';
  const hasItems = cartItems.length > 0 || customCartItems.length > 0;

  useEffect(() => {
    if (!isCartOpen || !hasItems) {
      didInitScheduleRef.current = false;
      return;
    }
    if (!didInitScheduleRef.current) {
      didInitScheduleRef.current = true;
      if (requestedTimeIso) {
        const parsed = new Date(requestedTimeIso);
        if (!Number.isNaN(parsed.getTime()) && parsed.getTime() >= Date.now() + 5 * 60 * 1000) {
          setCustomDateStr(toKolkataDateStr(parsed));
          setCustomClockText(toKolkataClockStr(parsed));
          setCustomTimeError(null);
          return;
        }
      }
      const defaults = getDefaultKolkataPickupDateTime();
      setCustomDateStr(defaults.dateStr);
      setCustomClockText(defaults.clockStr);
      const iso = buildKolkataDateTimeIso(defaults.dateStr, defaults.clockStr);
      if (iso) setRequestedTimeIso(iso);
      setCustomTimeError(null);
    }
  }, [hasItems, isCartOpen, requestedTimeIso, setRequestedTimeIso]);

  useEffect(() => {
    if (!isCartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeCart, isCartOpen]);

  const evaluatePickupDateTime = (
    dateVal: string,
    clockVal: string,
  ): { iso: string | null; error: string | null } => {
    if (!dateVal.trim()) {
      return { iso: null, error: 'Please select a pickup date.' };
    }
    const iso = buildKolkataDateTimeIso(dateVal, clockVal);
    if (!iso) {
      return {
        iso: null,
        error: 'Enter time in 24-hour HH:MM format (for example 17:30).',
      };
    }
    const ms = Date.parse(iso);
    if (ms < Date.now() + 5 * 60 * 1000) {
      return {
        iso: null,
        error: 'Please choose a pickup time at least 5 minutes from now.',
      };
    }
    if (ms > Date.now() + 48 * 60 * 60 * 1000) {
      return {
        iso: null,
        error: 'Pickup date and time must be within the next 48 hours.',
      };
    }
    return { iso, error: null };
  };

  const handleDateInputChange = (nextDate: string) => {
    setCustomDateStr(nextDate);
    setSubmitError(null);
    const { iso, error } = evaluatePickupDateTime(nextDate, customClockText);
    setCustomTimeError(error);
    setRequestedTimeIso(iso);
  };

  const handleClockInputChange = (nextClock: string) => {
    // Preserve exact intermediate typing state (including empty string "" during Backspace)
    setCustomClockText(nextClock);
    setSubmitError(null);
    const trimmed = nextClock.trim();
    if (!trimmed) {
      setCustomTimeError(null);
      setRequestedTimeIso(null);
      return;
    }
    if (!/^([01]?\d|2[0-3]):([0-5]\d)$/.test(trimmed)) {
      // Allow partial HH / HH: / HH:M typing cleanly without showing jarring error yet
      setCustomTimeError(null);
      setRequestedTimeIso(null);
      return;
    }
    const { iso, error } = evaluatePickupDateTime(customDateStr, nextClock);
    setCustomTimeError(error);
    setRequestedTimeIso(iso);
  };

  const handleClockInputBlur = () => {
    const { iso, error } = evaluatePickupDateTime(customDateStr, customClockText);
    setCustomTimeError(error);
    setRequestedTimeIso(iso);
  };

  const handleNativeClockPickerChange = (pickerValue: string) => {
    setCustomClockText(pickerValue);
    setSubmitError(null);
    const { iso, error } = evaluatePickupDateTime(customDateStr, pickerValue);
    setCustomTimeError(error);
    setRequestedTimeIso(iso);
  };

  const portal = resolvePortalFromPortOrPath(pathname, clientPort);
  if (portal !== 'customer') {
    return null;
  }

  const handlePlaceOrder = async () => {
    if (submitInFlightRef.current || submitting) return;
    setSubmitError(null);
    if (!authUser) {
      setSubmitError('Please sign in to place your order.');
      openAuthModal();
      return;
    }
    if (authUser.role !== UserRole.CUSTOMER) {
      setSubmitError('Please sign in with a Customer account to place orders.');
      return;
    }

    const { iso: verifiedIso, error: timeValidationError } = evaluatePickupDateTime(
      customDateStr,
      customClockText,
    );
    setCustomTimeError(timeValidationError);
    setRequestedTimeIso(verifiedIso);
    if (!verifiedIso) {
      setSubmitError(
        timeValidationError ?? 'Please choose a future pickup date and time (e.g. 17:30).',
      );
      return;
    }

    submitInFlightRef.current = true;
    setSubmitting(true);
    try {
      const order = await submitPreOrder({
        requestedTimeIso: verifiedIso,
        customClockText,
      });
      router.push(`/customer/orders/confirmation?orderId=${encodeURIComponent(order.id)}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to place pre-order. Please try again.',
      );
    } finally {
      submitInFlightRef.current = false;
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
            className="flex h-full w-full sm:max-w-lg md:max-w-xl flex-col overflow-hidden border-l border-border bg-elevated text-fg shadow-elevated"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingCartIcon className="h-5 w-5 text-brand" />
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
              {!hasItems ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-fg-muted">
                    <ShoppingCartIcon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-fg">
                    Nothing in your cart yet
                  </h3>
                  <p className="mt-1 max-w-xs text-sm text-fg-muted">
                    Open a local shop&apos;s menu to add products, or use your Shopping List to build an order and pick a collection window.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        closeCart();
                        openShoppingList();
                      }}
                    >
                      <ClipboardListIcon className="h-4 w-4" />
                      Open Shopping List
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        closeCart();
                        router.push('/customer');
                      }}
                    >
                      Explore Shops
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                        Selected Items
                      </h3>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={clearCart}
                        className="border-rose-200 text-rose-600 hover:border-rose-300 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                        Clear Cart
                      </Button>
                    </div>

                    {cartItems.map((item) => (
                      <div
                        key={item.product.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-fg">
                            {item.requestedLabel ?? item.product.name}
                          </div>
                          {item.requestedLabel &&
                            item.requestedLabel.toLowerCase() !== item.product.name.toLowerCase() && (
                              <div className="truncate text-[11px] font-medium text-brand-soft-fg">
                                Catalog unit price: {item.product.name}
                              </div>
                            )}
                          <div className="text-xs text-fg-muted">
                            {formatPriceMinor(item.product.priceMinor, item.product.currency)} each ·{' '}
                            {item.product.unitLabel} ·{' '}
                            <strong className="text-fg">
                              Line total {formatPriceMinor(item.product.priceMinor * item.quantity, item.product.currency)}
                            </strong>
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

                    {customCartItems.map((custom) => (
                      <div
                        key={custom.id}
                        data-testid={`custom-cart-item-${custom.id}`}
                        className="space-y-2 rounded-xl border border-amber-300/70 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-fg">
                                {custom.quantity} × {custom.customText}
                              </span>
                              <Badge variant="warning">Price to be confirmed by shop</Badge>
                            </div>
                            <div className="text-xs text-fg-muted">
                              {custom.varietyOptions && custom.varietyOptions.length > 0
                                ? 'Multiple matching varieties found at this shop — pick one below or keep your original request.'
                                : "Not listed in this shop's catalog yet. The shopkeeper will confirm price and availability before preparing."}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCustomCartItem(custom.id)}
                            aria-label={`Remove ${custom.customText}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>

                        {custom.varietyOptions && custom.varietyOptions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {custom.varietyOptions.map((opt) => (
                              <button
                                key={`${custom.id}-${opt.id}`}
                                type="button"
                                onClick={() => resolveCustomCartItemToProduct(custom.id, opt)}
                                className="rounded-lg border border-border-strong bg-surface px-2.5 py-1 text-xs font-semibold text-fg transition hover:border-blue-600 hover:text-blue-700 dark:hover:text-blue-300"
                              >
                                {opt.name} · {formatPriceMinor(opt.priceMinor, opt.currency)} /{' '}
                                {opt.unitLabel}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Section 2: Simple Pickup Date & Time */}
                  <div className="space-y-3.5 rounded-2xl border-2 border-slate-200 bg-surface p-4 shadow-sm dark:border-slate-700">
                    <div className="flex items-center gap-2 text-sm font-extrabold tracking-tight text-fg">
                      <CalendarIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span>Choose Pickup Date &amp; Time</span>
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="cart-custom-date"
                          className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
                        >
                          Pickup Date
                        </label>
                        <div className="relative flex items-center">
                          <CalendarIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-blue-600 dark:text-blue-400" />
                          <input
                            id="cart-custom-date"
                            data-testid="cart-custom-date-input"
                            type="date"
                            value={customDateStr}
                            min={toKolkataDateStr(new Date())}
                            onChange={(e) => handleDateInputChange(e.target.value)}
                            className="h-11 w-full rounded-xl border-2 border-border-strong bg-elevated pl-10 pr-3 text-sm font-bold text-fg outline-none focus:border-blue-600 dark:focus:border-blue-400"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="cart-custom-clock"
                          className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
                        >
                          Pickup Time (HH:MM)
                        </label>
                        <div className="relative flex items-center gap-2">
                          <input
                            id="cart-custom-clock"
                            data-testid="cart-custom-clock-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={5}
                            placeholder="17:30"
                            value={customClockText}
                            onChange={(e) => handleClockInputChange(e.target.value)}
                            onBlur={handleClockInputBlur}
                            className="h-11 w-full rounded-xl border-2 border-border-strong bg-elevated px-3.5 font-mono text-base font-extrabold text-fg outline-none focus:border-blue-600 dark:focus:border-blue-400"
                          />
                          <button
                            type="button"
                            data-testid="cart-custom-clock-picker-btn"
                            aria-label="Open time picker"
                            title="Choose time"
                            onClick={() => {
                              const input = nativeTimeRef.current as
                                | (HTMLInputElement & { showPicker?: () => void })
                                | null;
                              if (!input) return;
                              if (typeof input.showPicker === 'function') {
                                input.showPicker();
                              } else {
                                input.focus();
                                input.click();
                              }
                            }}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-border-strong bg-elevated text-blue-600 transition hover:border-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:border-blue-400 dark:hover:bg-blue-950/30"
                          >
                            <ClockIcon className="h-5 w-5" />
                          </button>
                          <input
                            ref={nativeTimeRef}
                            aria-label="Select pickup time"
                            data-testid="cart-custom-native-time-input"
                            type="time"
                            tabIndex={-1}
                            value={
                              /^([01]?\d|2[0-3]):([0-5]\d)$/.test(customClockText.trim())
                                ? customClockText.trim().padStart(5, '0')
                                : '17:30'
                            }
                            onChange={(e) => handleNativeClockPickerChange(e.target.value)}
                            className="sr-only"
                          />
                        </div>
                      </div>
                    </div>

                    {customTimeError && (
                      <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
                        {customTimeError}
                      </div>
                    )}
                  </div>

                  {/* Two Payment Methods: Cash at Shop vs Clearly Labelled Demo UPI */}
                  <div className="space-y-3 rounded-2xl border-2 border-slate-200 bg-surface p-4 shadow-sm dark:border-slate-700">
                    <div className="text-sm font-extrabold tracking-tight text-fg">
                      Payment Method
                    </div>
                    <div className="grid gap-2.5">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentMethod === PaymentMethod.CASH_AT_SHOP}
                        data-testid="payment-method-cash"
                        onClick={() => setPaymentMethod(PaymentMethod.CASH_AT_SHOP)}
                        className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3.5 text-left transition ${
                          paymentMethod === PaymentMethod.CASH_AT_SHOP
                            ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20 dark:border-blue-400 dark:bg-blue-950/40 dark:ring-blue-400/25'
                            : 'border-border-strong bg-elevated hover:border-slate-400 dark:hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              paymentMethod === PaymentMethod.CASH_AT_SHOP
                                ? 'border-blue-600 bg-blue-600 dark:border-blue-400 dark:bg-blue-500'
                                : 'border-slate-400 bg-transparent dark:border-slate-500'
                            }`}
                          >
                            {paymentMethod === PaymentMethod.CASH_AT_SHOP && (
                              <span className="h-2 w-2 rounded-full bg-white" />
                            )}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-fg">
                              Cash at Shop / Pay at Pickup
                            </div>
                            <div className="text-xs font-medium text-fg-secondary">
                              Pay directly at the shop counter on pickup
                            </div>
                          </div>
                        </div>
                        <Badge variant={paymentMethod === PaymentMethod.CASH_AT_SHOP ? 'brand' : 'neutral'}>
                          {paymentMethod === PaymentMethod.CASH_AT_SHOP ? 'Selected' : 'Cash'}
                        </Badge>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentMethod === PaymentMethod.UPI_DEMO}
                        data-testid="payment-method-upi-demo"
                        onClick={() => setPaymentMethod(PaymentMethod.UPI_DEMO)}
                        className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3.5 text-left transition ${
                          paymentMethod === PaymentMethod.UPI_DEMO
                            ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20 dark:border-blue-400 dark:bg-blue-950/40 dark:ring-blue-400/25'
                            : 'border-border-strong bg-elevated hover:border-slate-400 dark:hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              paymentMethod === PaymentMethod.UPI_DEMO
                                ? 'border-blue-600 bg-blue-600 dark:border-blue-400 dark:bg-blue-500'
                                : 'border-slate-400 bg-transparent dark:border-slate-500'
                            }`}
                          >
                            {paymentMethod === PaymentMethod.UPI_DEMO && (
                              <span className="h-2 w-2 rounded-full bg-white" />
                            )}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-fg">
                              UPI Demo Payment
                            </div>
                            <div className="text-xs font-medium text-fg-secondary">
                              Simulated portfolio UPI flow (no real money or PINs)
                            </div>
                          </div>
                        </div>
                        <Badge variant="warning">DEMO / SIMULATED</Badge>
                      </button>
                    </div>
                  </div>

                  <Textarea
                    id="pickup-notes"
                    label="Pickup Instructions for Merchant (Optional)"
                    rows={2}
                    value={pickupNotes}
                    onChange={(e) => setPickupNotes(e.target.value)}
                    placeholder="e.g. Pack hot snacks separately, arriving on two-wheeler..."
                  />
                </>
              )}
            </div>

            {hasItems && (
              <div className="border-t border-border bg-surface px-6 py-4">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold text-fg-secondary">
                    {cartItems.length > 0 && customCartItems.length > 0
                      ? 'Catalog Subtotal (+ shop confirmation items)'
                      : 'Order Total'}
                  </span>
                  <span className="text-lg font-extrabold text-fg">
                    {cartItems.length === 0 && customCartItems.length > 0
                      ? 'To be confirmed by shop'
                      : formatPriceMinor(cartSubtotalMinor)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-fg-muted">
                  Zero delivery fees · Collect at {activeShopNeighborhood}
                </p>

                {!authUser && (
                  <div
                    data-testid="guest-checkout-signin-notice"
                    className="mt-3 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                  >
                    Please sign in to place your order. Your selected items and schedule will stay saved.
                  </div>
                )}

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
                    ? 'Submitting order...'
                    : authUser
                      ? 'Confirm Order'
                      : 'Sign In to Place Order'}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
