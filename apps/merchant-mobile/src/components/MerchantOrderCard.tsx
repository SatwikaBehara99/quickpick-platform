import { OrderStatus, OrderSummary } from '@quickpick/shared-types';
import { canTransitionOrderStatus } from '@quickpick/validation';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPriceMinor, formatShortDateTime, ORDER_STATUS_META } from '../lib/format';
import { useMerchantTheme } from '../theme/ThemeProvider';
import { MerchantBadge, MerchantButton, MerchantCard } from './MerchantUI';

export function MerchantOrderCard({
  order,
  busy = false,
  onPressDetail,
  onTransition,
  onGoToVerify,
}: {
  order: OrderSummary;
  busy?: boolean;
  onPressDetail?: () => void;
  onTransition: (orderId: string, nextStatus: OrderStatus) => void;
  onGoToVerify?: () => void;
}) {
  const { colors } = useMerchantTheme();
  const meta = ORDER_STATUS_META[order.status];

  const canConfirm = canTransitionOrderStatus(order.status, OrderStatus.CONFIRMED);
  const canReject = canTransitionOrderStatus(order.status, OrderStatus.REJECTED);
  const canPrepare = canTransitionOrderStatus(order.status, OrderStatus.PREPARING);
  const canReady = canTransitionOrderStatus(order.status, OrderStatus.READY_FOR_PICKUP);

  return (
    <MerchantCard testID={`merchant-order-card-${order.orderNumber}`} style={styles.card}>
      <Pressable onPress={onPressDetail} style={{ gap: 8 }}>
        <View style={styles.rowBetween}>
          <View style={styles.orderIdCol}>
            <Text style={[styles.orderNum, { color: colors.fg }]}>{order.orderNumber}</Text>
            <Text style={[styles.timestamp, { color: colors.fgMuted }]}>
              {formatShortDateTime(order.createdAt)}
            </Text>
          </View>
          <MerchantBadge label={meta.label} tone={meta.tone} />
        </View>

        <View
          style={[
            styles.metaBox,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.customerName, { color: colors.fg }]}>
            {order.customerName ?? 'Quick Pick Customer'}
          </Text>
          {order.customerEmail ? (
            <Text style={[styles.customerSub, { color: colors.fgMuted }]}>
              {order.customerEmail}
            </Text>
          ) : null}
          <Text style={[styles.pickupWin, { color: colors.brandSoftFg }]}>
            Pickup: {order.pickupWindowLabel}
          </Text>
        </View>

        <View style={styles.itemsList}>
          {order.items.map((item) => (
            <View key={item.id} style={styles.rowBetween}>
              <Text style={[styles.itemName, { color: colors.fgSecondary }]}>
                {item.quantity}x {item.productNameSnapshot}
              </Text>
              <Text style={[styles.itemPrice, { color: colors.fg }]}>
                {formatPriceMinor(item.unitPriceMinor * item.quantity)}
              </Text>
            </View>
          ))}
        </View>

        {order.notes ? (
          <View style={[styles.noteBox, { borderColor: colors.border }]}>
            <Text style={[styles.noteText, { color: colors.fgSecondary }]}>
              Note: {order.notes}
            </Text>
          </View>
        ) : null}

        <View style={[styles.totalRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.totalLabel, { color: colors.fgMuted }]}>Pay at pickup</Text>
          <Text style={[styles.totalValue, { color: colors.fg }]}>
            {formatPriceMinor(order.totalMinor)}
          </Text>
        </View>
      </Pressable>

      {/* Permitted Status Transition Actions */}
      {(canConfirm || canReject || canPrepare || canReady || order.status === OrderStatus.READY_FOR_PICKUP) && (
        <View style={styles.actionsRow}>
          {canConfirm && (
            <MerchantButton
              testID={`merchant-accept-${order.orderNumber}`}
              label="Accept Order"
              size="sm"
              loading={busy}
              onPress={() => onTransition(order.id, OrderStatus.CONFIRMED)}
              style={{ flex: 1 }}
            />
          )}
          {canReject && (
            <MerchantButton
              testID={`merchant-reject-${order.orderNumber}`}
              label="Reject"
              variant="danger"
              size="sm"
              loading={busy}
              onPress={() => onTransition(order.id, OrderStatus.REJECTED)}
            />
          )}
          {canPrepare && (
            <MerchantButton
              testID={`merchant-prepare-${order.orderNumber}`}
              label="Start Preparing"
              size="sm"
              loading={busy}
              onPress={() => onTransition(order.id, OrderStatus.PREPARING)}
              style={{ flex: 1 }}
            />
          )}
          {canReady && (
            <MerchantButton
              testID={`merchant-ready-${order.orderNumber}`}
              label="Mark Ready for Pickup"
              size="sm"
              loading={busy}
              onPress={() => onTransition(order.id, OrderStatus.READY_FOR_PICKUP)}
              style={{ flex: 1 }}
            />
          )}
          {order.status === OrderStatus.READY_FOR_PICKUP && onGoToVerify && (
            <MerchantButton
              testID={`merchant-go-verify-${order.orderNumber}`}
              label="Verify Pickup Code →"
              variant="secondary"
              size="sm"
              onPress={onGoToVerify}
              style={{ flex: 1 }}
            />
          )}
        </View>
      )}
    </MerchantCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderIdCol: {
    gap: 2,
  },
  orderNum: {
    fontSize: 15,
    fontWeight: '800',
  },
  timestamp: {
    fontSize: 11,
    fontWeight: '500',
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  customerName: {
    fontSize: 13,
    fontWeight: '700',
  },
  customerSub: {
    fontSize: 12,
  },
  pickupWin: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  itemsList: {
    gap: 4,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '700',
  },
  noteBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
  },
  noteText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  totalRow: {
    borderTopWidth: 1,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '900',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
});
