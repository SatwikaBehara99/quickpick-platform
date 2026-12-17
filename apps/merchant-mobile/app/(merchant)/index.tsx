import { OrderStatus } from '@quickpick/shared-types';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MerchantHeader } from '../../src/components/MerchantHeader';
import { MerchantOrderCard } from '../../src/components/MerchantOrderCard';
import { ShopFormModal } from '../../src/components/ShopFormModal';
import {
  MerchantBadge,
  MerchantButton,
  MerchantCard,
  MerchantEmptyState,
  MerchantErrorBanner,
  MerchantLoadingState,
} from '../../src/components/MerchantUI';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import { formatPriceMinor, SHOP_STATUS_META } from '../../src/lib/format';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

export default function MerchantOverviewScreen() {
  const router = useRouter();
  const { colors } = useMerchantTheme();
  const {
    authUser,
    shops,
    cities,
    activeShop,
    setSelectedShopId,
    summary,
    orders,
    dataLoading,
    refreshing,
    dataError,
    refreshDashboard,
    changeOrderStatus,
    toggleShopOpen,
    createShop,
    updateShopProfile,
  } = useMerchantApp();

  const [togglingOpen, setTogglingOpen] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [createShopVisible, setCreateShopVisible] = useState(false);

  const urgentOrders = useMemo(
    () =>
      orders
        .filter((o) =>
          [
            OrderStatus.PENDING,
            OrderStatus.CONFIRMED,
            OrderStatus.PREPARING,
            OrderStatus.READY_FOR_PICKUP,
          ].includes(o.status),
        )
        .slice(0, 4),
    [orders],
  );

  const handleToggleOpen = async () => {
    setActionError(null);
    setActionFeedback(null);
    setTogglingOpen(true);
    try {
      const updated = await toggleShopOpen();
      if (updated) {
        setActionFeedback(
          `${updated.name} is now ${updated.isOpen ? 'Open for Pickup' : 'Closed'}.`,
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update shop status.');
    } finally {
      setTogglingOpen(false);
    }
  };

  const handleOrderTransition = async (
    orderId: string,
    nextStatus: OrderStatus,
    rejectionReason?: string,
  ) => {
    setActionError(null);
    setActionFeedback(null);
    setBusyOrderId(orderId);
    try {
      const updated = await changeOrderStatus(orderId, nextStatus, rejectionReason);
      setActionFeedback(`Order ${updated.orderNumber} updated to ${updated.status}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Order transition failed.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const shopStatusMeta = activeShop ? SHOP_STATUS_META[activeShop.status] : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <MerchantHeader
        title="Operations"
        onRefresh={() => void refreshDashboard(true)}
        refreshing={refreshing}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refreshDashboard(true)}
            tintColor={colors.brand}
          />
        }
      >
        {dataLoading && !activeShop ? (
          <MerchantLoadingState label="Syncing shop metrics & orders..." />
        ) : dataError && !activeShop ? (
          <MerchantErrorBanner message={dataError} onRetry={() => void refreshDashboard(false)} />
        ) : !activeShop ? (
          <MerchantEmptyState
            title="No shop linked to your account"
            description="Create your store profile now to submit it for Quick Pick verification and manage products."
            actionLabel="Create Your Shop"
            onAction={() => setCreateShopVisible(true)}
          />
        ) : (
          <>
            {/* Welcome & Shop Switcher */}
            {shops.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {shops.map((shop) => {
                  const selected = shop.id === activeShop.id;
                  return (
                    <Pressable
                      key={shop.id}
                      testID={`merchant-shop-select-${shop.id}`}
                      onPress={() => setSelectedShopId(shop.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? colors.brand : colors.surface,
                          borderColor: selected ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: selected ? '#FFFFFF' : colors.fgSecondary, fontWeight: '700', fontSize: 12 }}>
                        {shop.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Storefront Status Banner */}
            <MerchantCard testID="merchant-overview-shop-card" style={{ gap: 10 }}>
              <View style={styles.rowBetween}>
                <MerchantBadge
                  label={shopStatusMeta?.label ?? activeShop.status}
                  tone={shopStatusMeta?.tone ?? 'neutral'}
                />
                <MerchantBadge
                  testID="merchant-shop-open-badge"
                  label={activeShop.isOpen ? 'Open for Pickup' : 'Closed'}
                  tone={activeShop.isOpen ? 'success' : 'danger'}
                />
              </View>
              <Text style={[styles.shopName, { color: colors.fg }]}>{activeShop.name}</Text>
              <Text style={[styles.welcomeText, { color: colors.fgMuted }]}>
                Signed in as {authUser?.fullName}
              </Text>

              <View style={styles.quickActionRow}>
                <MerchantButton
                  testID="merchant-overview-toggle-open"
                  label={
                    togglingOpen
                      ? 'Updating...'
                      : activeShop.isOpen
                        ? 'Pause New Pre-Orders'
                        : 'Open Store for Pickup'
                  }
                  variant={activeShop.isOpen ? 'outline' : 'primary'}
                  size="sm"
                  loading={togglingOpen}
                  onPress={() => void handleToggleOpen()}
                  style={{ flex: 1 }}
                />
                <MerchantButton
                  testID="merchant-overview-verify-btn"
                  label="Verify 6-Digit Code"
                  size="sm"
                  onPress={() => router.push('/(merchant)/verify')}
                />
              </View>
            </MerchantCard>

            {actionError && <MerchantErrorBanner message={actionError} />}
            {actionFeedback && (
              <View
                style={[
                  styles.feedbackBar,
                  { backgroundColor: colors.successBg, borderColor: `${colors.brand}40` },
                ]}
              >
                <Text style={[styles.feedbackText, { color: colors.successFg }]}>
                  {actionFeedback}
                </Text>
              </View>
            )}

            {/* Today's Highlight Card */}
            <MerchantCard testID="merchant-today-sales-card" style={{ gap: 6, backgroundColor: colors.brandSoft, borderColor: `${colors.brand}45` }}>
              <Text style={[styles.heroKicker, { color: colors.brandSoftFg }]}>
                TODAY&apos;S PAY-AT-PICKUP SUMMARY
              </Text>
              <View style={styles.rowBetween}>
                <View>
                  <Text testID="merchant-today-sales" style={[styles.heroAmount, { color: colors.fg }]}>
                    {formatPriceMinor(summary?.todaySalesMinor ?? 0)}
                  </Text>
                  <Text style={[styles.heroSub, { color: colors.fgSecondary }]}>
                    {summary?.todayOrdersCount ?? 0} active orders received today
                  </Text>
                </View>
                <View style={styles.totalCountPill}>
                  <Text style={[styles.totalCountNum, { color: colors.brand }]}>
                    {summary?.totalOrders ?? 0}
                  </Text>
                  <Text style={[styles.totalCountLbl, { color: colors.fgMuted }]}>All-time</Text>
                </View>
              </View>
            </MerchantCard>

            {/* Metric Grid */}
            <View style={styles.metricsGrid} testID="merchant-metrics-grid">
              {[
                { label: 'Pending', value: summary?.pendingOrders ?? 0, tone: colors.warningFg, key: 'pending' },
                { label: 'Confirmed', value: summary?.confirmedOrders ?? 0, tone: colors.brand, key: 'confirmed' },
                { label: 'Preparing', value: summary?.preparingOrders ?? 0, tone: colors.brand, key: 'preparing' },
                { label: 'Ready Pickup', value: summary?.readyForPickupOrders ?? 0, tone: colors.successFg, key: 'ready' },
                { label: 'Completed', value: summary?.completedOrders ?? 0, tone: colors.fg, key: 'completed' },
                { label: 'Cancelled/Rej', value: summary?.cancelledOrRejectedOrders ?? 0, tone: colors.dangerFg, key: 'cancelled' },
              ].map((stat) => (
                <MerchantCard key={stat.key} testID={`merchant-metric-${stat.key}`} style={styles.metricTile}>
                  <Text style={[styles.metricValue, { color: stat.tone }]}>{stat.value}</Text>
                  <Text style={[styles.metricLabel, { color: colors.fgMuted }]}>{stat.label}</Text>
                </MerchantCard>
              ))}
            </View>

            {/* Active / Incoming Orders Queue */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.fg }]}>
                Needs Attention ({urgentOrders.length})
              </Text>
              <Pressable onPress={() => router.push('/(merchant)/orders')}>
                <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 13 }}>
                  View all orders →
                </Text>
              </Pressable>
            </View>

            {urgentOrders.length === 0 ? (
              <MerchantEmptyState
                testID="merchant-no-urgent-orders"
                title="Queue is caught up"
                description="New incoming pickup pre-orders will appear here for acceptance and preparation."
                actionLabel="Open Full Orders List"
                onAction={() => router.push('/(merchant)/orders')}
              />
            ) : (
              urgentOrders.map((order) => (
                <MerchantOrderCard
                  key={order.id}
                  order={order}
                  busy={busyOrderId === order.id}
                  onPressDetail={() => router.push(`/(merchant)/order/${order.id}`)}
                  onTransition={(id, next, reason) => void handleOrderTransition(id, next, reason)}
                  onGoToVerify={() => router.push('/(merchant)/verify')}
                />
              ))
            )}
          </>
        )}
      </ScrollView>

      <ShopFormModal
        visible={createShopVisible}
        mode="create"
        shop={null}
        cities={cities}
        onClose={() => setCreateShopVisible(false)}
        onCreateShop={async (payload) => {
          const created = await createShop(payload);
          setActionFeedback(`Submitted ${created.name} for approval.`);
        }}
        onUpdateShop={async (shopId, payload) => {
          await updateShopProfile(shopId, payload);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  chipRow: { gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shopName: { fontSize: 19, fontWeight: '900' },
  welcomeText: { fontSize: 12, fontWeight: '600' },
  quickActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  feedbackBar: { borderWidth: 1, borderRadius: 12, padding: 12 },
  feedbackText: { fontSize: 13, fontWeight: '700' },
  heroKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  heroAmount: { fontSize: 28, fontWeight: '900' },
  heroSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  totalCountPill: { alignItems: 'flex-end' },
  totalCountNum: { fontSize: 22, fontWeight: '900' },
  totalCountLbl: { fontSize: 11, fontWeight: '600' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricTile: { width: '48%', padding: 14, gap: 4 },
  metricValue: { fontSize: 24, fontWeight: '900' },
  metricLabel: { fontSize: 12, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
});
