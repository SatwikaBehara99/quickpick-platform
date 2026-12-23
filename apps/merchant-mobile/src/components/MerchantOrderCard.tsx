import {
  OrderItemKind,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ScheduleMode,
} from '@quickpick/shared-types';
import { canTransitionOrderStatus } from '@quickpick/validation';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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
  onTransition: (orderId: string, nextStatus: OrderStatus, rejectionReason?: string) => void;
  onGoToVerify?: () => void;
}) {
  const { colors } = useMerchantTheme();
  const meta = ORDER_STATUS_META[order.status];
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const canConfirm = canTransitionOrderStatus(order.status, OrderStatus.CONFIRMED);
  const canReject = canTransitionOrderStatus(order.status, OrderStatus.REJECTED);
  const canPrepare = canTransitionOrderStatus(order.status, OrderStatus.PREPARING);
  const canReady = canTransitionOrderStatus(order.status, OrderStatus.READY_FOR_PICKUP);
  const showOtpBox =
    order.status === OrderStatus.CONFIRMED ||
    order.status === OrderStatus.PREPARING ||
    order.status === OrderStatus.READY_FOR_PICKUP ||
    order.status === OrderStatus.PICKED_UP;
  const otpVerified = order.status === OrderStatus.PICKED_UP;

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

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <MerchantBadge
            label={order.scheduleMode === ScheduleMode.PICKUP_AT ? 'Pickup At' : 'Ready By'}
            tone="neutral"
          />
          <MerchantBadge
            label={
              order.paymentMethod === PaymentMethod.UPI_DEMO
                ? `UPI Demo (${order.paymentStatus ?? PaymentStatus.DEMO_PENDING})`
                : 'Cash at Shop'
            }
            tone={order.paymentMethod === PaymentMethod.UPI_DEMO ? 'warning' : 'neutral'}
          />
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
          {order.customerPhone ? (
            <Text style={[styles.customerSub, { color: colors.fgSecondary }]}>
              Mobile: {order.customerPhone}
            </Text>
          ) : null}
          <Text style={[styles.pickupWin, { color: colors.brandSoftFg }]}>
            {order.pickupWindowLabel}
          </Text>
        </View>

        <View style={styles.itemsList}>
          {order.items.map((item) => {
            const label = item.customText?.trim() || item.productNameSnapshot;
            return (
              <View key={item.id} style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemName, { color: colors.fgSecondary }]}>
                    {item.quantity}x {label}
                    {item.itemKind === OrderItemKind.CUSTOM_TEXT
                      ? ' (Price to be confirmed by shop)'
                      : ''}
                  </Text>
                  {item.itemKind !== OrderItemKind.CUSTOM_TEXT &&
                  item.customText?.trim() &&
                  item.customText.trim().toLowerCase() !==
                    item.productNameSnapshot.toLowerCase() ? (
                    <Text style={{ fontSize: 11, color: colors.fgMuted }}>
                      Matched catalog: {item.productNameSnapshot} (
                      {formatPriceMinor(item.unitPriceMinor)}/unit)
                    </Text>
                  ) : null}
                </View>
                <Text style={[styles.itemPrice, { color: colors.fg }]}>
                  {item.unitPriceMinor === 0 && item.itemKind === OrderItemKind.CUSTOM_TEXT
                    ? 'To confirm'
                    : formatPriceMinor(item.unitPriceMinor * item.quantity)}
                </Text>
              </View>
            );
          })}
        </View>

        {order.notes ? (
          <View style={[styles.noteBox, { borderColor: colors.border }]}>
            <Text style={[styles.noteText, { color: colors.fgSecondary }]}>
              Note: {order.notes}
            </Text>
          </View>
        ) : null}

        {order.status === OrderStatus.REJECTED && order.rejectionReason ? (
          <View style={[styles.noteBox, { borderColor: colors.dangerFg }]}>
            <Text style={[styles.noteText, { color: colors.dangerFg }]}>
              Rejection Reason: {order.rejectionReason}
            </Text>
          </View>
        ) : null}

        {showOtpBox && (
          <View
            style={[
              styles.metaBox,
              {
                backgroundColor: colors.brandSoft,
                borderColor: `${colors.brand}45`,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.brandSoftFg }}>
              {otpVerified ? 'VERIFIED PICKUP OTP' : 'CUSTOMER HOLDS OTP'}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontSize: 17,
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

        <View style={[styles.totalRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.totalLabel, { color: colors.fgMuted }]}>
            {order.paymentMethod === PaymentMethod.UPI_DEMO
              ? `UPI Demo (${order.paymentStatus ?? PaymentStatus.DEMO_PENDING})`
              : 'Cash at Shop'}
          </Text>
          <Text style={[styles.totalValue, { color: colors.fg }]}>
            {formatPriceMinor(order.totalMinor)}
          </Text>
        </View>
      </Pressable>

      {rejecting && canReject && (
        <View
          style={[
            styles.noteBox,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong, gap: 8 },
          ]}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.fg }}>
            Reason for rejection (required)
          </Text>
          <TextInput
            testID={`merchant-reject-reason-${order.orderNumber}`}
            value={rejectionReason}
            onChangeText={(text) => {
              setRejectionReason(text);
              if (text.trim()) setRejectError(null);
            }}
            placeholder="e.g. Item out of stock or cannot prepare on time"
            placeholderTextColor={colors.fgMuted}
            style={{
              borderWidth: 1,
              borderColor: colors.borderStrong,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 8,
              fontSize: 13,
              color: colors.fg,
              backgroundColor: colors.surface,
            }}
          />
          {rejectError ? (
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.dangerFg }}>
              {rejectError}
            </Text>
          ) : null}
          <View style={styles.actionsRow}>
            <MerchantButton
              label="Cancel"
              variant="outline"
              size="sm"
              onPress={() => {
                setRejecting(false);
                setRejectError(null);
              }}
              style={{ flex: 1 }}
            />
            <MerchantButton
              testID={`merchant-confirm-reject-${order.orderNumber}`}
              label="Confirm Reject"
              variant="danger"
              size="sm"
              loading={busy}
              onPress={() => {
                const clean = rejectionReason.trim();
                if (!clean) {
                  setRejectError('Please enter a rejection reason.');
                  return;
                }
                setRejecting(false);
                onTransition(order.id, OrderStatus.REJECTED, clean);
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      )}

      {/* Permitted Status Transition Actions */}
      {!rejecting &&
        (canConfirm ||
          canReject ||
          canPrepare ||
          canReady ||
          order.status === OrderStatus.READY_FOR_PICKUP) && (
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
                label="Reject Order"
                variant="danger"
                size="sm"
                loading={busy}
                onPress={() => {
                  setRejectionReason('');
                  setRejectError(null);
                  setRejecting(true);
                }}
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
