import {
  OrderItemKind,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ScheduleMode,
} from '@quickpick/shared-types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '../../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileErrorBanner,
  MobileLoadingState,
} from '../../../src/components/MobileUI';
import { useMobileApp } from '../../../src/context/MobileAppProvider';
import { fetchOrderById } from '../../../src/lib/api';
import { formatPriceMinor, ORDER_STATUS_META } from '../../../src/lib/format';
import { useMobileTheme } from '../../../src/theme/ThemeProvider';

const LIFECYCLE_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: OrderStatus.PENDING, label: 'Waiting for shop' },
  { status: OrderStatus.CONFIRMED, label: 'Accepted' },
  { status: OrderStatus.PREPARING, label: 'Preparing' },
  { status: OrderStatus.READY_FOR_PICKUP, label: 'Ready for Pickup' },
  { status: OrderStatus.PICKED_UP, label: 'Picked Up' },
];

export default function MobileOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useMobileTheme();
  const {
    authToken,
    lastCreatedOrder,
    orders,
    refreshOrders,
    cancelOrder,
    simulateUpiPayment,
  } = useMobileApp();

  const [order, setOrder] = useState<OrderSummary | null>(() => {
    if (lastCreatedOrder?.id === id) return lastCreatedOrder;
    return orders.find((o) => o.id === id) ?? null;
  });
  const [loading, setLoading] = useState(!order);
  const [error, setError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const handleUpiSim = async (outcome: 'APPROVE' | 'FAIL') => {
    if (!order) return;
    setBusyAction(true);
    setCancelError(null);
    try {
      const updated = await simulateUpiPayment(order.id, outcome);
      setOrder(updated);
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Unable to simulate UPI payment.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!order) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const updated = await cancelOrder(order.id);
      setOrder(updated);
      setConfirmingCancel(false);
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setCancelling(false);
    }
  };

  const loadOrder = useCallback(async () => {
    if (!id || !authToken) return;
    setLoading(true);
    setError(null);
    try {
      const fresh = await fetchOrderById(authToken, id);
      setOrder(fresh);
      await refreshOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch order status.');
    } finally {
      setLoading(false);
    }
  }, [authToken, id, refreshOrders]);

  useEffect(() => {
    if (authToken && id) {
      void loadOrder();
      const timer = setInterval(() => {
        fetchOrderById(authToken, id)
          .then((fresh) => setOrder(fresh))
          .catch(() => { });
      }, 15000);
      return () => clearInterval(timer);
    } else {
      setLoading(false);
    }
  }, [authToken, id, loadOrder]);

  const statusMeta = order ? ORDER_STATUS_META[order.status] : null;
  const currentStepIdx = order
    ? LIFECYCLE_STEPS.findIndex((step) => step.status === order.status)
    : -1;

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="Order & Pickup Pass" showBack />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(40, insets.bottom + 24) },
        ]}
      >
        {loading && !order ? (
          <MobileLoadingState label="Loading pickup pass..." />
        ) : error && !order ? (
          <MobileErrorBanner message={error} onRetry={() => void loadOrder()} />
        ) : !order ? (
          <MobileErrorBanner message="Sign in as Customer to view this order." />
        ) : (
          <>
            {/* Confirmation & Pickup Code Card */}
            <MobileCard
              testID="mobile-order-confirmation-card"
              style={{
                borderColor: `${colors.brand}50`,
                gap: 10,
              }}
            >
              <View style={styles.rowBetween}>
                <MobileBadge label={statusMeta?.label ?? order.status} tone={statusMeta?.tone ?? 'brand'} />
                <Text testID="mobile-order-number" style={[styles.orderNum, { color: colors.fgMuted }]}>
                  {order.orderNumber}
                </Text>
              </View>

              <Text style={[styles.confirmTitle, { color: colors.fg }]}>
                {order.status === OrderStatus.PICKED_UP
                  ? 'Order Picked Up'
                  : order.status === OrderStatus.CANCELLED
                    ? 'Order Cancelled'
                    : order.status === OrderStatus.REJECTED
                      ? 'Order Rejected by Shop'
                      : order.status === OrderStatus.PENDING
                        ? 'Order Sent — Waiting for Shop'
                        : 'Order Accepted'}
              </Text>
              <Text style={[styles.shopSubtitle, { color: colors.fgSecondary }]}>
                {order.shopName ?? order.shopId} ·{' '}
                {order.scheduleMode === ScheduleMode.PICKUP_AT ? 'Pickup At' : 'Ready By'} ·{' '}
                {order.pickupWindowLabel}
              </Text>

              {order.paymentMethod === PaymentMethod.UPI_DEMO &&
                order.status !== OrderStatus.CANCELLED &&
                order.status !== OrderStatus.REJECTED && (
                  <View
                    testID="mobile-upi-demo-box"
                    style={[
                      styles.pickupCodeBox,
                      { backgroundColor: colors.surfaceMuted, borderColor: colors.brand },
                    ]}
                  >
                    <MobileBadge
                      label={`DEMO / SIMULATED UPI · ${order.paymentStatus ?? PaymentStatus.DEMO_PENDING}`}
                      tone="warning"
                    />
                    <Text style={[styles.pickupHint, { color: colors.fgSecondary }]}>
                      {order.paymentSimulatedNotice || 'Portfolio simulation only — no real money transferred.'}
                    </Text>
                    {(order.paymentStatus === PaymentStatus.DEMO_PENDING ||
                      order.paymentStatus === PaymentStatus.DEMO_FAILED) && (
                        <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
                          <MobileButton
                            testID="mobile-upi-approve-btn"
                            label="Simulate Success"
                            loading={busyAction}
                            disabled={busyAction}
                            onPress={() => void handleUpiSim('APPROVE')}
                            style={{ flex: 1 }}
                          />
                          <MobileButton
                            label="Simulate Fail"
                            variant="outline"
                            disabled={busyAction}
                            onPress={() => void handleUpiSim('FAIL')}
                            style={{ flex: 1 }}
                          />
                        </View>
                      )}
                  </View>
                )}

              {order.status === OrderStatus.PENDING ? (
                <View
                  testID="mobile-order-waiting-notice"
                  style={[
                    styles.pickupCodeBox,
                    { backgroundColor: colors.warningBg, borderColor: `${colors.warningFg}45` },
                  ]}
                >
                  <Text style={[styles.pickupCodeCaption, { color: colors.warningFg }]}>
                    WAITING FOR SHOP
                  </Text>
                  <Text style={[styles.pickupHint, { color: colors.fgSecondary }]}>
                    Your order has been sent to the shop. Your 6-digit pickup OTP will appear here as soon as the shop accepts it.
                  </Text>
                </View>
              ) : order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED ? (
                <View
                  testID="mobile-order-inactive-notice"
                  style={[
                    styles.pickupCodeBox,
                    { backgroundColor: colors.dangerBg, borderColor: `${colors.dangerFg}40` },
                  ]}
                >
                  <Text style={[styles.pickupCodeCaption, { color: colors.dangerFg }]}>
                    {order.status === OrderStatus.CANCELLED ? 'ORDER CANCELLED' : 'ORDER REJECTED'}
                  </Text>
                  <Text style={[styles.pickupHint, { color: colors.fgSecondary }]}>
                    {order.status === OrderStatus.CANCELLED
                      ? 'This pre-order was cancelled and reserved store stock has been released.'
                      : order.rejectionReason
                        ? `Reason: ${order.rejectionReason}`
                        : 'This pre-order was declined by the shop.'}
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.pickupCodeBox,
                    { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}45` },
                  ]}
                >
                  <Text style={[styles.pickupCodeCaption, { color: colors.brandSoftFg }]}>
                    6-DIGIT PICKUP VERIFICATION OTP
                  </Text>
                  <Text
                    testID="mobile-pickup-code"
                    numberOfLines={1}
                    style={[
                      styles.pickupCodeValue,
                      { color: colors.brand, letterSpacing: 6, fontVariant: ['tabular-nums'] },
                    ]}
                  >
                    {order.pickupCode}
                  </Text>
                  <Text style={[styles.pickupHint, { color: colors.fgSecondary }]}>
                    Show this code at counter pickup and settle {formatPriceMinor(order.totalMinor)} in store.
                  </Text>
                </View>
              )}

              <MobileButton
                testID="mobile-refresh-order-btn"
                label={loading ? 'Refreshing Status...' : 'Refresh Live Status'}
                loading={loading}
                variant="outline"
                onPress={() => void loadOrder()}
              />

              {(order.status === OrderStatus.PENDING || order.status === OrderStatus.CONFIRMED) && (
                <View style={{ gap: 8 }}>
                  {cancelError ? <MobileErrorBanner message={cancelError} /> : null}
                  {confirmingCancel ? (
                    <View
                      testID="mobile-cancel-confirm-box"
                      style={[
                        styles.pickupCodeBox,
                        { backgroundColor: colors.dangerBg, borderColor: `${colors.dangerFg}40` },
                      ]}
                    >
                      <Text style={[styles.pickupHint, { color: colors.fg, fontWeight: '700' }]}>
                        Cancel this pre-order and release reserved store stock?
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
                        <MobileButton
                          testID="mobile-confirm-cancel-btn"
                          label={cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                          variant="danger"
                          loading={cancelling}
                          onPress={() => void handleConfirmCancel()}
                          style={{ flex: 1 }}
                        />
                        <MobileButton
                          testID="mobile-keep-order-btn"
                          label="Keep Order"
                          variant="outline"
                          disabled={cancelling}
                          onPress={() => {
                            setConfirmingCancel(false);
                            setCancelError(null);
                          }}
                          style={{ flex: 1 }}
                        />
                      </View>
                    </View>
                  ) : (
                    <MobileButton
                      testID="mobile-cancel-order-btn"
                      label="Cancel Pre-Order"
                      variant="danger"
                      onPress={() => setConfirmingCancel(true)}
                    />
                  )}
                </View>
              )}
            </MobileCard>

            {/* Lifecycle Status Tracker */}
            {currentStepIdx >= 0 && (
              <MobileCard style={{ gap: 10 }}>
                <Text style={[styles.sectionTitle, { color: colors.fg }]}>Pickup Status Tracking</Text>
                {LIFECYCLE_STEPS.map((step, idx) => {
                  const reached = idx <= currentStepIdx;
                  return (
                    <View key={step.status} style={styles.stepRow}>
                      <View
                        style={[
                          styles.stepDot,
                          {
                            backgroundColor: reached ? colors.brand : colors.surfaceMuted,
                            borderColor: reached ? colors.brand : colors.borderStrong,
                          },
                        ]}
                      />
                      <Text
                        style={[
                          styles.stepText,
                          {
                            color: reached ? colors.fg : colors.fgMuted,
                            fontWeight: reached ? '700' : '500',
                          },
                        ]}
                      >
                        {step.label}
                      </Text>
                    </View>
                  );
                })}
              </MobileCard>
            )}

            {/* Pickup Details & Receipt */}
            <MobileCard style={{ gap: 8 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Pickup Instructions</Text>
              <Text style={[styles.detailText, { color: colors.fgSecondary }]}>
                {order.shopAddress}
              </Text>
              <Text style={[styles.detailText, { color: colors.fg }]}>
                {order.pickupInstructions}
              </Text>
            </MobileCard>

            <MobileCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Items & Pay-at-Pickup Total</Text>
              {order.items.map((item) => (
                <View key={item.id} style={styles.rowBetween}>
                  <Text style={[styles.itemText, { color: colors.fgSecondary, flex: 1 }]}>
                    {item.quantity}x {item.customText?.trim() || item.productNameSnapshot}
                    {item.itemKind === OrderItemKind.CUSTOM_TEXT
                      ? ' (Price to be confirmed by shop)'
                      : ''}
                  </Text>
                  <Text style={[styles.itemText, { color: colors.fg, fontWeight: '700' }]}>
                    {item.unitPriceMinor === 0 && item.itemKind === OrderItemKind.CUSTOM_TEXT
                      ? 'Shop to confirm'
                      : formatPriceMinor(item.unitPriceMinor * item.quantity)}
                  </Text>
                </View>
              ))}
              <View style={[styles.totalDivider, { borderTopColor: colors.border }]}>
                <Text style={[styles.totalLabel, { color: colors.fg }]}>Order Total</Text>
                <Text style={[styles.totalAmount, { color: colors.brand }]}>
                  {order.totalMinor === 0 &&
                  order.items.some((i) => i.itemKind === OrderItemKind.CUSTOM_TEXT)
                    ? 'To be confirmed by shop'
                    : formatPriceMinor(order.totalMinor)}
                </Text>
              </View>
            </MobileCard>

            <MobileButton
              label="View All My Orders"
              variant="secondary"
              onPress={() => router.replace('/(customer)/orders')}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderNum: { fontSize: 12, fontWeight: '700' },
  confirmTitle: { fontSize: 21, fontWeight: '800' },
  shopSubtitle: { fontSize: 13, fontWeight: '600' },
  pickupCodeBox: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  pickupCodeCaption: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  pickupCodeValue: { fontSize: 34, fontWeight: '800', letterSpacing: 6 },
  pickupHint: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  stepText: { fontSize: 13 },
  detailText: { fontSize: 13, lineHeight: 18 },
  itemText: { fontSize: 13 },
  totalDivider: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 14, fontWeight: '800' },
  totalAmount: { fontSize: 18, fontWeight: '800' },
});
