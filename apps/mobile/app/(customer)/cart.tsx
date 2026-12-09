import { UserRole } from '@quickpick/shared-types';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileEmptyState,
  MobileErrorBanner,
} from '../../src/components/MobileUI';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { formatPriceMinor, MOBILE_PICKUP_SLOTS } from '../../src/lib/format';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

export default function MobileCartScreen() {
  const router = useRouter();
  const { colors } = useMobileTheme();
  const {
    authUser,
    cartItems,
    cartSubtotalMinor,
    updateItemQuantity,
    clearCart,
    selectedPickupSlot,
    selectPickupSlotById,
    pickupNotes,
    setPickupNotes,
    submitPreOrder,
  } = useMobileApp();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeShop = cartItems[0]?.shop ?? null;

  const handleCheckout = async () => {
    setError(null);
    if (!authUser) {
      router.push({
        pathname: '/(customer)/auth',
        params: { redirectTo: '/(customer)/cart' },
      });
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

      <ScrollView contentContainerStyle={styles.content}>
        {cartItems.length === 0 ? (
          <MobileEmptyState
            testID="mobile-cart-empty"
            title="Your pickup cart is empty"
            description="Browse nearby shops and add fresh items to reserve for express pickup."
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
              {cartItems.map(({ product, quantity }) => (
                <View
                  key={product.id}
                  testID={`mobile-cart-item-${product.id}`}
                  style={[styles.itemRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.itemName, { color: colors.fg }]}>{product.name}</Text>
                    <Text style={[styles.itemPrice, { color: colors.fgMuted }]}>
                      {formatPriceMinor(product.priceMinor, product.currency)} · Max{' '}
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
            </MobileCard>

            {/* Pickup Time Slot */}
            <MobileCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Pickup Window</Text>
              <View style={{ gap: 8 }}>
                {MOBILE_PICKUP_SLOTS.map((slot) => {
                  const active = selectedPickupSlot.id === slot.id;
                  return (
                    <Pressable
                      key={slot.id}
                      testID={`mobile-slot-${slot.id}`}
                      onPress={() => selectPickupSlotById(slot.id)}
                      style={[
                        styles.slotCard,
                        {
                          backgroundColor: active ? colors.brandSoft : colors.surfaceMuted,
                          borderColor: active ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.slotTitle,
                          { color: active ? colors.brandSoftFg : colors.fg },
                        ]}
                      >
                        {slot.label}
                      </Text>
                      <Text style={[styles.slotSub, { color: colors.fgMuted }]}>
                        {slot.etaText}
                      </Text>
                    </Pressable>
                  );
                })}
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

            {/* Summary & Pay-at-Pickup Notice */}
            <MobileCard style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.summaryLabel, { color: colors.fgSecondary }]}>
                  Pickup Reservation Total
                </Text>
                <Text testID="mobile-cart-total" style={[styles.summaryTotal, { color: colors.fg }]}>
                  {formatPriceMinor(cartSubtotalMinor)}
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
                      ? 'Sign In to Place Pre-Order'
                      : submitting
                        ? 'Confirming Reservation...'
                        : `Confirm Pickup Order (${formatPriceMinor(cartSubtotalMinor)})`
                  }
                  loading={submitting}
                  onPress={() => void handleCheckout()}
                />
              )}
            </MobileCard>
          </>
        )}
      </ScrollView>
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
});
