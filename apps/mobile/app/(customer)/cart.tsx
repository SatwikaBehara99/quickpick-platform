import { PaymentMethod, UserRole } from '@quickpick/shared-types';
import { buildKolkataDateTimeIso } from '@quickpick/validation';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileEmptyState,
  MobileErrorBanner,
} from '../../src/components/MobileUI';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { formatPriceMinor } from '../../src/lib/format';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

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

function getDefaultKolkataPickup(): { dateStr: string; clockStr: string } {
  const target = new Date(Date.now() + 45 * 60 * 1000);
  const dateStr = toKolkataDateStr(target);
  const clockStr = toKolkataClockStr(target);
  const [hStr, mStr] = clockStr.split(':');
  const minsOfDay = Number(hStr) * 60 + Number(mStr);
  if (minsOfDay >= 20 * 60 + 30 || minsOfDay < 8 * 60) {
    const tomorrow = new Date(Date.now() + (minsOfDay >= 20 * 60 + 30 ? 24 * 60 * 60 * 1000 : 0));
    return { dateStr: toKolkataDateStr(tomorrow), clockStr: '10:00' };
  }
  return { dateStr, clockStr };
}

export default function MobileCartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useMobileTheme();
  const {
    authUser,
    cartItems,
    customCartItems,
    removeCustomCartItem,
    cartSubtotalMinor,
    updateItemQuantity,
    clearCart,
    requestedTimeIso,
    setRequestedTimeIso,
    paymentMethod,
    setPaymentMethod,
    pickupNotes,
    setPickupNotes,
    submitPreOrder,
  } = useMobileApp();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const didInitScheduleRef = React.useRef(false);
  const [customDateStr, setCustomDateStr] = useState(() => getDefaultKolkataPickup().dateStr);
  const [customClockText, setCustomClockText] = useState(() => getDefaultKolkataPickup().clockStr);

  const activeShop = cartItems[0]?.shop ?? customCartItems[0]?.shop ?? null;
  const hasAnyItems = cartItems.length > 0 || customCartItems.length > 0;

  useEffect(() => {
    if (!hasAnyItems) {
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
          return;
        }
      }
      const defaults = getDefaultKolkataPickup();
      setCustomDateStr(defaults.dateStr);
      setCustomClockText(defaults.clockStr);
      const iso = buildKolkataDateTimeIso(defaults.dateStr, defaults.clockStr);
      if (iso) setRequestedTimeIso(iso);
    }
  }, [hasAnyItems, requestedTimeIso, setRequestedTimeIso]);

  const applyPickupDateTime = (nextDate: string, nextClock: string): string | null => {
    setCustomDateStr(nextDate);
    setCustomClockText(nextClock);
    const trimmed = nextClock.trim();
    if (!trimmed || !/^([01]?\d|2[0-3]):([0-5]\d)$/.test(trimmed)) {
      setRequestedTimeIso(null);
      return null;
    }
    const iso = buildKolkataDateTimeIso(nextDate, nextClock);
    if (!iso) {
      setRequestedTimeIso(null);
      return null;
    }
    const ms = Date.parse(iso);
    if (ms < Date.now() + 5 * 60 * 1000) {
      setRequestedTimeIso(null);
      return null;
    }
    setRequestedTimeIso(iso);
    return iso;
  };

  const handleCheckout = async () => {
    setError(null);
    if (!authUser) {
      router.push({
        pathname: '/(customer)/auth',
        params: { redirectTo: '/(customer)/cart' },
      });
      return;
    }
    const verifiedIso = applyPickupDateTime(customDateStr, customClockText);
    if (!verifiedIso) {
      setError('Please enter a valid future pickup date (YYYY-MM-DD) and time (e.g. 17:30).');
      return;
    }
    setSubmitting(true);
    try {
      const created = await submitPreOrder();
      router.replace(`/(customer)/order/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place pre-order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="Your Pickup Cart" />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(40, insets.bottom + 24) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {!hasAnyItems ? (
          <MobileEmptyState
            testID="mobile-cart-empty"
            title="Your pickup cart is empty"
            description="Browse nearby shops or use your + Shopping List to reserve items for pickup."
            actionLabel="Discover Shops"
            onAction={() => router.push('/(customer)')}
          />
        ) : (
          <>
            {activeShop && (
              <MobileCard style={styles.shopBanner}>
                <View style={styles.rowBetween}>
                  <MobileBadge label="Pay at Pickup Only" tone="brand" />
                  <Pressable onPress={clearCart}>
                    <Text style={[styles.clearText, { color: colors.dangerFg }]}>Clear Cart</Text>
                  </Pressable>
                </View>
                <Text style={[styles.shopName, { color: colors.fg }]}>{activeShop.name}</Text>
                <Text style={[styles.shopMeta, { color: colors.fgMuted }]}>
                  {activeShop.address}
                </Text>
              </MobileCard>
            )}

            {/* Cart Items */}
            <MobileCard style={{ gap: 12 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Order Items</Text>
              {cartItems.map(({ product, quantity, requestedLabel }) => (
                <View
                  key={product.id}
                  testID={`mobile-cart-item-${product.id}`}
                  style={[styles.itemRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.itemName, { color: colors.fg }]}>
                      {requestedLabel ?? product.name}
                    </Text>
                    {requestedLabel &&
                      requestedLabel.toLowerCase() !== product.name.toLowerCase() && (
                        <Text style={[styles.itemPrice, { color: colors.brandSoftFg }]}>
                          Catalog unit price: {product.name}
                        </Text>
                      )}
                    <Text style={[styles.itemPrice, { color: colors.fgMuted }]}>
                      {formatPriceMinor(product.priceMinor, product.currency)} each · Line total{' '}
                      {formatPriceMinor(product.priceMinor * quantity, product.currency)} · Max{' '}
                      {product.stockCount} available
                    </Text>
                  </View>

                  <View style={styles.stepper}>
                    <Pressable
                      testID={`mobile-cart-dec-${product.id}`}
                      onPress={() => updateItemQuantity(product.id, -1)}
                      style={[
                        styles.stepBtn,
                        { backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                      ]}
                    >
                      <Text style={[styles.stepLabel, { color: colors.fg }]}>−</Text>
                    </Pressable>
                    <Text style={[styles.qtyText, { color: colors.fg }]}>{quantity}</Text>
                    <Pressable
                      testID={`mobile-cart-inc-${product.id}`}
                      disabled={quantity >= product.stockCount}
                      onPress={() => updateItemQuantity(product.id, 1)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: colors.surfaceMuted,
                          borderColor: colors.borderStrong,
                          opacity: quantity >= product.stockCount ? 0.45 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.stepLabel, { color: colors.fg }]}>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))}

              {customCartItems.map((custom) => (
                <View
                  key={custom.id}
                  testID={`mobile-custom-cart-${custom.id}`}
                  style={[styles.itemRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.itemName, { color: colors.fg }]}>
                      {custom.quantity} × {custom.customText}
                    </Text>
                    <MobileBadge label="Price to be confirmed by shop" tone="warning" />
                  </View>
                  <Pressable onPress={() => removeCustomCartItem(custom.id)}>
                    <Text style={{ color: colors.dangerFg, fontWeight: '700', fontSize: 12 }}>
                      Remove
                    </Text>
                  </Pressable>
                </View>
              ))}
            </MobileCard>

            {/* Simple Pickup Date & Time */}
            <MobileCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>
                Choose Pickup Date &amp; Time
              </Text>
              <View style={styles.modeRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.noteLabel, { color: colors.fgSecondary }]}>
                    Pickup Date (YYYY-MM-DD)
                  </Text>
                  <TextInput
                    testID="mobile-custom-date-input"
                    value={customDateStr}
                    onChangeText={(text) => applyPickupDateTime(text, customClockText)}
                    placeholder="2026-12-18"
                    placeholderTextColor={colors.fgMuted}
                    style={[
                      styles.noteInput,
                      {
                        color: colors.fg,
                        backgroundColor: colors.surfaceMuted,
                        borderColor: requestedTimeIso ? colors.brand : colors.borderStrong,
                      },
                    ]}
                  />
                </View>
                <View style={{ width: 120, gap: 4 }}>
                  <Text style={[styles.noteLabel, { color: colors.fgSecondary }]}>
                    Time (HH:MM)
                  </Text>
                  <TextInput
                    testID="mobile-custom-clock-input"
                    value={customClockText}
                    onChangeText={(text) => applyPickupDateTime(customDateStr, text)}
                    placeholder="17:30"
                    placeholderTextColor={colors.fgMuted}
                    style={[
                      styles.noteInput,
                      {
                        color: colors.fg,
                        backgroundColor: colors.surfaceMuted,
                        borderColor: requestedTimeIso ? colors.brand : colors.borderStrong,
                      },
                    ]}
                  />
                </View>
              </View>

              <Text style={[styles.noteLabel, { color: colors.fgSecondary }]}>
                Notes for shopkeeper (optional)
              </Text>
              <TextInput
                value={pickupNotes}
                onChangeText={setPickupNotes}
                placeholder="e.g. Please slice loaf or pack separately"
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.noteInput,
                  {
                    color: colors.fg,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.borderStrong,
                  },
                ]}
              />
            </MobileCard>

            {/* Payment Method: Cash at Shop vs Simulated UPI */}
            <MobileCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Payment Method</Text>
              <Pressable
                testID="mobile-pay-cash"
                onPress={() => setPaymentMethod(PaymentMethod.CASH_AT_SHOP)}
                style={[
                  styles.slotCard,
                  {
                    backgroundColor:
                      paymentMethod === PaymentMethod.CASH_AT_SHOP
                        ? colors.brandSoft
                        : colors.surfaceMuted,
                    borderColor:
                      paymentMethod === PaymentMethod.CASH_AT_SHOP ? colors.brand : colors.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.slotTitle, { color: colors.fg }]}>
                    Cash at Shop / Pay at Pickup
                  </Text>
                  <Text style={[styles.slotSub, { color: colors.fgMuted }]}>
                    Pay directly at shop counter
                  </Text>
                </View>
              </Pressable>

              <Pressable
                testID="mobile-pay-upi-demo"
                onPress={() => setPaymentMethod(PaymentMethod.UPI_DEMO)}
                style={[
                  styles.slotCard,
                  {
                    backgroundColor:
                      paymentMethod === PaymentMethod.UPI_DEMO
                        ? colors.brandSoft
                        : colors.surfaceMuted,
                    borderColor:
                      paymentMethod === PaymentMethod.UPI_DEMO ? colors.brand : colors.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.slotTitle, { color: colors.fg }]}>
                    UPI Demo Payment (DEMO / SIMULATED)
                  </Text>
                  <Text style={[styles.slotSub, { color: colors.fgMuted }]}>
                    Portfolio simulation only — zero real money or UPI PINs
                  </Text>
                </View>
              </Pressable>
            </MobileCard>

            {/* Summary & Pay-at-Pickup Notice */}
            <MobileCard style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.summaryLabel, { color: colors.fgSecondary }]}>
                  {cartItems.length > 0 && customCartItems.length > 0
                    ? 'Catalog Subtotal (+ shop confirmation)'
                    : 'Order Total'}
                </Text>
                <Text testID="mobile-cart-total" style={[styles.summaryTotal, { color: colors.fg }]}>
                  {cartItems.length === 0 && customCartItems.length > 0
                    ? 'To be confirmed by shop'
                    : formatPriceMinor(cartSubtotalMinor)}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.summaryLabel, { color: colors.fgSecondary }]}>
                  Platform / Delivery Fees
                </Text>
                <Text style={[styles.summaryFree, { color: colors.brand }]}>₹0 (Store Pickup)</Text>
              </View>
              <View
                style={[
                  styles.payNotice,
                  { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}40` },
                ]}
              >
                <Text style={[styles.payNoticeText, { color: colors.brandSoftFg }]}>
                  Pay in store at pickup counter. Show your 6-digit pickup code on arrival.
                </Text>
              </View>

              {error && <MobileErrorBanner message={error} />}

              {authUser && authUser.role !== UserRole.CUSTOMER ? (
                <MobileErrorBanner
                  message={`Signed in as ${authUser.role}. Switch to a Customer account in Profile to order.`}
                />
              ) : (
                <MobileButton
                  testID="mobile-checkout-submit"
                  label={
                    !authUser
                      ? 'Sign In to Place Order'
                      : submitting
                        ? 'Sending Order...'
                        : cartItems.length === 0 && customCartItems.length > 0
                          ? 'Confirm Order (Price Confirmed by Shop)'
                          : `Confirm Order (${formatPriceMinor(cartSubtotalMinor)})`
                  }
                  loading={submitting}
                  onPress={() => void handleCheckout()}
                />
              )}
            </MobileCard>
          </>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  shopBanner: { gap: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  clearText: { fontSize: 12, fontWeight: '700' },
  shopName: { fontSize: 17, fontWeight: '800', marginTop: 2 },
  shopMeta: { fontSize: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  itemName: { fontSize: 14, fontWeight: '700' },
  itemPrice: { fontSize: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontSize: 16, fontWeight: '700' },
  qtyText: { fontSize: 14, fontWeight: '800', minWidth: 18, textAlign: 'center' },
  slotCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  slotTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
  slotSub: { fontSize: 11, fontWeight: '600' },
  noteLabel: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  noteInput: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  summaryLabel: { fontSize: 13, fontWeight: '600' },
  summaryTotal: { fontSize: 18, fontWeight: '800' },
  summaryFree: { fontSize: 13, fontWeight: '700' },
  payNotice: { borderWidth: 1, borderRadius: 10, padding: 10 },
  payNoticeText: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  modeRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  modeCard: { flex: 1, borderWidth: 1, borderRadius: 12, padding: 10, gap: 2 },
});
