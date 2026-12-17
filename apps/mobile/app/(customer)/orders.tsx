import { OrderStatus, UserRole } from '@quickpick/shared-types';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileEmptyState,
  MobileErrorBanner,
  MobileLoadingState,
} from '../../src/components/MobileUI';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { formatPriceMinor, ORDER_STATUS_META } from '../../src/lib/format';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

export default function MobileOrdersScreen() {
  const router = useRouter();
  const { colors } = useMobileTheme();
  const { authUser, orders, ordersLoading, ordersError, refreshOrders } = useMobileApp();

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="My Pickup Orders" />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={ordersLoading}
            onRefresh={() => void refreshOrders()}
            tintColor={colors.brand}
          />
        }
      >
        {!authUser ? (
          <MobileEmptyState
            testID="mobile-orders-signin-prompt"
            title="Sign in to track your orders"
            description="View active pickup codes, order readiness updates, and past pre-orders."
            actionLabel="Sign In / Register"
            onAction={() =>
              router.push({
                pathname: '/(customer)/auth',
                params: { redirectTo: '/(customer)/orders' },
              })
            }
          />
        ) : authUser.role !== UserRole.CUSTOMER ? (
          <MobileErrorBanner
            message={`Currently signed in as ${authUser.role}. Sign in as a Customer account to view personal pickup orders.`}
          />
        ) : ordersLoading && orders.length === 0 ? (
          <MobileLoadingState label="Loading your order history..." />
        ) : ordersError ? (
          <MobileErrorBanner message={ordersError} onRetry={() => void refreshOrders()} />
        ) : orders.length === 0 ? (
          <MobileEmptyState
            testID="mobile-orders-empty"
            title="No pickup orders yet"
            description="Pre-order from a nearby shop and your 6-digit pickup pass will appear here."
            actionLabel="Browse Nearby Shops"
            onAction={() => router.push('/(customer)')}
          />
        ) : (
          <View style={{ gap: 12 }}>
            <View style={styles.headerRow}>
              <Text style={[styles.heading, { color: colors.fg }]}>
                Order History ({orders.length})
              </Text>
              <MobileButton
                testID="mobile-orders-refresh"
                label="Refresh"
                variant="outline"
                onPress={() => void refreshOrders()}
              />
            </View>

            {orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              return (
                <Pressable
                  key={order.id}
                  testID={`mobile-order-card-${order.orderNumber}`}
                  onPress={() => router.push(`/(customer)/order/${order.id}`)}
                >
                  <MobileCard style={{ gap: 8 }}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.orderNum, { color: colors.fg }]}>
                        {order.orderNumber}
                      </Text>
                      <MobileBadge label={meta.label} tone={meta.tone} />
                    </View>

                    <Text style={[styles.shopName, { color: colors.fgSecondary }]}>
                      {order.shopName ?? order.shopId}
                    </Text>

                    <View style={styles.rowBetween}>
                      <Text style={[styles.metaText, { color: colors.fgMuted }]}>
                        {order.items.reduce((sum, item) => sum + item.quantity, 0)} items · Pay at
                        pickup
                      </Text>
                      <Text style={[styles.totalText, { color: colors.fg }]}>
                        {formatPriceMinor(order.totalMinor)}
                      </Text>
                    </View>

                    {order.status === OrderStatus.PENDING ? (
                      <View
                        style={[
                          styles.codeBar,
                          { backgroundColor: colors.warningBg, borderColor: `${colors.warningFg}40` },
                        ]}
                      >
                        <Text style={[styles.codeLabel, { color: colors.warningFg }]}>
                          Waiting for shop
                        </Text>
                        <Text style={[styles.metaText, { color: colors.fgSecondary }]}>
                          OTP appears after acceptance
                        </Text>
                      </View>
                    ) : order.status === OrderStatus.CANCELLED ||
                    order.status === OrderStatus.REJECTED ? (
                      <View
                        style={[
                          styles.codeBar,
                          { backgroundColor: colors.dangerBg, borderColor: `${colors.dangerFg}40` },
                        ]}
                      >
                        <Text style={[styles.codeLabel, { color: colors.dangerFg }]}>
                          {meta.label}
                        </Text>
                        <Text style={[styles.metaText, { color: colors.fgSecondary, flexShrink: 1 }]}>
                          {order.rejectionReason ?? 'No active pickup OTP'}
                        </Text>
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.codeBar,
                          { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}45` },
                        ]}
                      >
                        <Text style={[styles.codeLabel, { color: colors.brandSoftFg }]}>
                          Pickup OTP
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.codeValue, { color: colors.fg, flexShrink: 0 }]}
                        >
                          {order.pickupCode}
                        </Text>
                      </View>
                    )}
                  </MobileCard>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 17, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  orderNum: { fontSize: 15, fontWeight: '800' },
  shopName: { fontSize: 14, fontWeight: '600' },
  metaText: { fontSize: 12 },
  totalText: { fontSize: 15, fontWeight: '800' },
  codeBar: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  codeLabel: { fontSize: 12, fontWeight: '700' },
  codeValue: { fontSize: 18, fontWeight: '900', letterSpacing: 4, fontVariant: ['tabular-nums'] },
});
