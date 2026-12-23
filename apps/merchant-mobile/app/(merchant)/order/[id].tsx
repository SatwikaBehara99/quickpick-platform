import {
  OrderItemKind,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ScheduleMode,
} from '@quickpick/shared-types';
import { canTransitionOrderStatus } from '@quickpick/validation';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MerchantHeader } from '../../../src/components/MerchantHeader';
import {
  MerchantBadge,
  MerchantButton,
  MerchantCard,
  MerchantErrorBanner,
  MerchantLoadingState,
} from '../../../src/components/MerchantUI';
import { useMerchantApp } from '../../../src/context/MerchantAppProvider';
import { fetchMerchantOrderById } from '../../../src/lib/api';
import { formatPriceMinor, formatShortDateTime, ORDER_STATUS_META } from '../../../src/lib/format';
import { useMerchantTheme } from '../../../src/theme/ThemeProvider';

export default function MerchantOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useMerchantTheme();
  const { authToken, orders, changeOrderStatus } = useMerchantApp();

  const [order, setOrder] = useState<OrderSummary | null>(
    () => orders.find((o) => o.id === id) ?? null,
  );
  const [loading, setLoading] = useState(!order);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const loadOrder = useCallback(async () => {
    if (!authToken || !id) return;
    setLoading(true);
    setError(null);
    try {
      const fresh = await fetchMerchantOrderById(authToken, id);
      setOrder(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch order details.');
    } finally {
      setLoading(false);
    }
  }, [authToken, id]);

  useEffect(() => {
    if (authToken && id) {
      void loadOrder();
    }
  }, [authToken, id, loadOrder]);

  const handleTransition = async (next: OrderStatus, reason?: string) => {
    if (!order) return;
    setError(null);
    setUpdating(true);
    try {
      const updated = await changeOrderStatus(order.id, next, reason);
      setOrder(updated);
      setRejecting(false);
      setRejectionReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order update failed.');
    } finally {
      setUpdating(false);
    }
  };

  const statusMeta = order ? ORDER_STATUS_META[order.status] : null;
  const showOtpBox =
    order &&
    (order.status === OrderStatus.CONFIRMED ||
      order.status === OrderStatus.PREPARING ||
      order.status === OrderStatus.READY_FOR_PICKUP ||
      order.status === OrderStatus.PICKED_UP);
  const otpVerified = order?.status === OrderStatus.PICKED_UP;

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <MerchantHeader
        title="Order Details"
        showBack
        onRefresh={() => void loadOrder()}
        refreshing={loading}
      />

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
        {loading && !order ? (
          <MerchantLoadingState label="Loading order details..." />
        ) : error && !order ? (
          <MerchantErrorBanner message={error} onRetry={() => void loadOrder()} />
        ) : !order ? (
          <MerchantErrorBanner message="Order not found." />
        ) : (
          <>
            {error && <MerchantErrorBanner message={error} />}

            <MerchantCard testID="merchant-order-detail-card" style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <MerchantBadge
                  label={statusMeta?.label ?? order.status}
                  tone={statusMeta?.tone ?? 'neutral'}
                />
                <Text style={[styles.orderNum, { color: colors.fgMuted }]}>
                  {order.orderNumber}
                </Text>
              </View>
              <Text style={[styles.customerTitle, { color: colors.fg }]}>
                {order.customerName ?? 'Quick Pick Customer'}
              </Text>
              {order.customerEmail ? (
                <Text style={[styles.subText, { color: colors.fgSecondary }]}>
                  {order.customerEmail}
                </Text>
              ) : null}
              {order.customerPhone ? (
                <Text style={[styles.subText, { color: colors.fgSecondary }]}>
                  Mobile: {order.customerPhone}
                </Text>
              ) : null}

              <View
                style={[
                  styles.box,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.boxLabel, { color: colors.fgMuted }]}>
                  {order.scheduleMode === ScheduleMode.PICKUP_AT
                    ? 'Pickup At Schedule'
                    : 'Ready By Deadline'}
                </Text>
                <Text style={[styles.boxVal, { color: colors.fg }]}>
                  {order.pickupWindowLabel}
                </Text>
                <Text style={[styles.boxSub, { color: colors.fgMuted }]}>
                  Payment:{' '}
                  {order.paymentMethod === PaymentMethod.UPI_DEMO
                    ? `UPI Demo (${order.paymentStatus ?? PaymentStatus.DEMO_PENDING})`
                    : 'Cash at Shop'}{' '}
                  · Placed {formatShortDateTime(order.createdAt)}
                </Text>
              </View>

              {showOtpBox && (
                <View
                  style={[
                    styles.box,
                    {
                      backgroundColor: colors.brandSoft,
                      borderColor: `${colors.brand}45`,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    },
                  ]}
                >
                  <Text style={[styles.boxLabel, { color: colors.brandSoftFg }]}>
                    {otpVerified ? 'Verified Pickup OTP' : 'Customer Holds OTP'}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 18,
                      fontWeight: '900',
                      letterSpacing: 3,
                      color: colors.fg,
                      flexShrink: 0,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {otpVerified ? order.pickupCode : '••••••'}
                  </Text>
                </View>
              )}

              {order.notes ? (
                <View
                  style={[
                    styles.box,
                    { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}40` },
                  ]}
                >
                  <Text style={[styles.boxLabel, { color: colors.brandSoftFg }]}>
                    Customer Notes
                  </Text>
                  <Text style={[styles.boxVal, { color: colors.fg }]}>{order.notes}</Text>
                </View>
              ) : null}

              {order.status === OrderStatus.REJECTED && order.rejectionReason ? (
                <View
                  style={[
                    styles.box,
                    { backgroundColor: colors.dangerBg, borderColor: `${colors.dangerFg}40` },
                  ]}
                >
                  <Text style={[styles.boxLabel, { color: colors.dangerFg }]}>
                    Rejection Reason
                  </Text>
                  <Text style={[styles.boxVal, { color: colors.fg }]}>
                    {order.rejectionReason}
                  </Text>
                </View>
              ) : null}
            </MerchantCard>

            <MerchantCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Items Ordered</Text>
              {order.items.map((item) => (
                <View key={item.id} style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: colors.fg }]}>
                      {item.quantity}x {item.productNameSnapshot}
                      {item.itemKind === OrderItemKind.CUSTOM_TEXT ? ' [Custom Request]' : ''}
                    </Text>
                    <Text style={[styles.itemUnit, { color: colors.fgMuted }]}>
                      {item.itemKind === OrderItemKind.CUSTOM_TEXT && item.unitPriceMinor === 0
                        ? 'No catalog price'
                        : `${formatPriceMinor(item.unitPriceMinor)} each`}
                    </Text>
                  </View>
                  <Text style={[styles.itemTotal, { color: colors.fg }]}>
                    {item.itemKind === OrderItemKind.CUSTOM_TEXT && item.unitPriceMinor === 0
                      ? 'Unpriced'
                      : formatPriceMinor(item.unitPriceMinor * item.quantity)}
                  </Text>
                </View>
              ))}
              <View style={[styles.totalDivider, { borderTopColor: colors.border }]}>
                <Text style={[styles.totalLabel, { color: colors.fgSecondary }]}>
                  Order Total
                </Text>
                <Text style={[styles.totalAmount, { color: colors.fg }]}>
                  {formatPriceMinor(order.totalMinor)}
                </Text>
              </View>
            </MerchantCard>

            {/* Permitted Transitions */}
            <MerchantCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Order Actions</Text>
              {canTransitionOrderStatus(order.status, OrderStatus.CONFIRMED) && !rejecting && (
                <MerchantButton
                  testID={`merchant-detail-accept-${order.orderNumber}`}
                  label="Accept Order"
                  loading={updating}
                  onPress={() => void handleTransition(OrderStatus.CONFIRMED)}
                />
              )}
              {canTransitionOrderStatus(order.status, OrderStatus.REJECTED) && (
                rejecting ? (
                  <View style={{ gap: 8 }}>
                    <TextInput
                      testID={`merchant-detail-reject-reason-${order.orderNumber}`}
                      value={rejectionReason}
                      onChangeText={setRejectionReason}
                      placeholder="Enter required reason for rejection..."
                      placeholderTextColor={colors.fgMuted}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        color: colors.fg,
                        backgroundColor: colors.surfaceMuted,
                      }}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <MerchantButton
                        label="Cancel"
                        variant="outline"
                        onPress={() => {
                          setRejecting(false);
                          setRejectionReason('');
                        }}
                        style={{ flex: 1 }}
                      />
                      <MerchantButton
                        testID={`merchant-detail-confirm-reject-${order.orderNumber}`}
                        label="Confirm Reject"
                        variant="danger"
                        loading={updating}
                        disabled={!rejectionReason.trim()}
                        onPress={() => void handleTransition(OrderStatus.REJECTED, rejectionReason.trim())}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </View>
                ) : (
                  <MerchantButton
                    testID={`merchant-detail-reject-${order.orderNumber}`}
                    label="Reject Order"
                    variant="danger"
                    loading={updating}
                    onPress={() => setRejecting(true)}
                  />
                )
              )}
              {canTransitionOrderStatus(order.status, OrderStatus.PREPARING) && (
                <MerchantButton
                  label="Mark as Preparing"
                  loading={updating}
                  onPress={() => void handleTransition(OrderStatus.PREPARING)}
                />
              )}
              {canTransitionOrderStatus(order.status, OrderStatus.READY_FOR_PICKUP) && (
                <MerchantButton
                  label="Mark Ready for Pickup"
                  loading={updating}
                  onPress={() => void handleTransition(OrderStatus.READY_FOR_PICKUP)}
                />
              )}
              {order.status === OrderStatus.READY_FOR_PICKUP && (
                <MerchantButton
                  label="Open Pickup Verification Screen →"
                  variant="secondary"
                  onPress={() => router.push('/(merchant)/verify')}
                />
              )}
            </MerchantCard>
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
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderNum: { fontSize: 13, fontWeight: '800' },
  customerTitle: { fontSize: 19, fontWeight: '900' },
  subText: { fontSize: 13 },
  box: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 3 },
  boxLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  boxVal: { fontSize: 14, fontWeight: '700' },
  boxSub: { fontSize: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  itemName: { fontSize: 14, fontWeight: '700' },
  itemUnit: { fontSize: 12 },
  itemTotal: { fontSize: 14, fontWeight: '800' },
  totalDivider: {
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 14, fontWeight: '700' },
  totalAmount: { fontSize: 18, fontWeight: '900' },
});
