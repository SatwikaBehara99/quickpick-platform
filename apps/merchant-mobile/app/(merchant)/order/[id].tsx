import { OrderStatus, OrderSummary } from '@quickpick/shared-types';
import { canTransitionOrderStatus } from '@quickpick/validation';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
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
  const { colors } = useMerchantTheme();
  const { authToken, orders, changeOrderStatus } = useMerchantApp();

  const [order, setOrder] = useState<OrderSummary | null>(
    () => orders.find((o) => o.id === id) ?? null,
  );
  const [loading, setLoading] = useState(!order);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleTransition = async (next: OrderStatus) => {
    if (!order) return;
    setError(null);
    setUpdating(true);
    try {
      const updated = await changeOrderStatus(order.id, next);
      setOrder(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order update failed.');
    } finally {
      setUpdating(false);
    }
  };

  const statusMeta = order ? ORDER_STATUS_META[order.status] : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <MerchantHeader
        title="Order Details"
        showBack
        onRefresh={() => void loadOrder()}
        refreshing={loading}
      />

      <ScrollView contentContainerStyle={styles.content}>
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

              <View
                style={[
                  styles.box,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.boxLabel, { color: colors.fgMuted }]}>Pickup Window</Text>
                <Text style={[styles.boxVal, { color: colors.fg }]}>
                  {order.pickupWindowLabel}
                </Text>
                <Text style={[styles.boxSub, { color: colors.fgMuted }]}>
                  Placed {formatShortDateTime(order.createdAt)}
                </Text>
              </View>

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
            </MerchantCard>

            <MerchantCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Items Ordered</Text>
              {order.items.map((item) => (
                <View key={item.id} style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: colors.fg }]}>
                      {item.quantity}x {item.productNameSnapshot}
                    </Text>
                    <Text style={[styles.itemUnit, { color: colors.fgMuted }]}>
                      {formatPriceMinor(item.unitPriceMinor)} each
                    </Text>
                  </View>
                  <Text style={[styles.itemTotal, { color: colors.fg }]}>
                    {formatPriceMinor(item.unitPriceMinor * item.quantity)}
                  </Text>
                </View>
              ))}
              <View style={[styles.totalDivider, { borderTopColor: colors.border }]}>
                <Text style={[styles.totalLabel, { color: colors.fgSecondary }]}>
                  Pay at Pickup Total
                </Text>
                <Text style={[styles.totalAmount, { color: colors.fg }]}>
                  {formatPriceMinor(order.totalMinor)}
                </Text>
              </View>
            </MerchantCard>

            {/* Permitted Transitions */}
            <MerchantCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>Order Actions</Text>
              {canTransitionOrderStatus(order.status, OrderStatus.CONFIRMED) && (
                <MerchantButton
                  label="Accept Pre-Order"
                  loading={updating}
                  onPress={() => void handleTransition(OrderStatus.CONFIRMED)}
                />
              )}
              {canTransitionOrderStatus(order.status, OrderStatus.REJECTED) && (
                <MerchantButton
                  label="Reject Order"
                  variant="danger"
                  loading={updating}
                  onPress={() => void handleTransition(OrderStatus.REJECTED)}
                />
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
                  label="Go to 6-Digit Pickup Verification →"
                  variant="secondary"
                  onPress={() => router.push('/(merchant)/verify')}
                />
              )}
              {order.status === OrderStatus.PICKED_UP && (
                <Text style={[styles.completedText, { color: colors.successFg }]}>
                  Completed & verified via customer pickup code.
                </Text>
              )}
              {(order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED) && (
                <Text style={[styles.completedText, { color: colors.dangerFg }]}>
                  This order is closed ({order.status}).
                </Text>
              )}
            </MerchantCard>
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
  customerTitle: { fontSize: 19, fontWeight: '900' },
  subText: { fontSize: 13 },
  box: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 2 },
  boxLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  boxVal: { fontSize: 14, fontWeight: '700' },
  boxSub: { fontSize: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  itemName: { fontSize: 14, fontWeight: '700' },
  itemUnit: { fontSize: 12 },
  itemTotal: { fontSize: 14, fontWeight: '800' },
  totalDivider: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: { fontSize: 14, fontWeight: '700' },
  totalAmount: { fontSize: 18, fontWeight: '900' },
  completedText: { fontSize: 13, fontWeight: '700' },
});
