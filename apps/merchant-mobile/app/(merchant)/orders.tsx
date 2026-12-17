import { OrderStatus } from '@quickpick/shared-types';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MerchantHeader } from '../../src/components/MerchantHeader';
import { MerchantOrderCard } from '../../src/components/MerchantOrderCard';
import {
  MerchantEmptyState,
  MerchantErrorBanner,
  MerchantLoadingState,
} from '../../src/components/MerchantUI';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import { MERCHANT_ORDER_FILTERS } from '../../src/lib/format';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

export default function MerchantOrdersScreen() {
  const router = useRouter();
  const { colors } = useMerchantTheme();
  const {
    orders,
    dataLoading,
    refreshing,
    dataError,
    refreshDashboard,
    changeOrderStatus,
  } = useMerchantApp();

  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'ALL' && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        (order.customerName ?? '').toLowerCase().includes(q) ||
        (order.customerEmail ?? '').toLowerCase().includes(q) ||
        order.items.some((item) => item.productNameSnapshot.toLowerCase().includes(q))
      );
    });
  }, [orders, searchQuery, statusFilter]);

  const handleTransition = async (
    orderId: string,
    nextStatus: OrderStatus,
    rejectionReason?: string,
  ) => {
    setActionError(null);
    setBusyOrderId(orderId);
    try {
      await changeOrderStatus(orderId, nextStatus, rejectionReason);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update order status.');
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <MerchantHeader
        title="Orders Queue"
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
        <TextInput
          testID="merchant-orders-search"
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search order #, customer, or item..."
          placeholderTextColor={colors.fgMuted}
          style={[
            styles.searchInput,
            {
              color: colors.fg,
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
            },
          ]}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {MERCHANT_ORDER_FILTERS.map((filter) => {
            const active = statusFilter === filter.value;
            return (
              <Pressable
                key={filter.value}
                testID={`merchant-order-filter-${filter.value}`}
                onPress={() => setStatusFilter(filter.value)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.fg : colors.surface,
                    borderColor: active ? colors.fg : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.canvas : colors.fgSecondary },
                  ]}
                >
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {actionError && <MerchantErrorBanner message={actionError} />}

        {dataLoading && orders.length === 0 ? (
          <MerchantLoadingState label="Loading shop orders..." />
        ) : dataError && orders.length === 0 ? (
          <MerchantErrorBanner message={dataError} onRetry={() => void refreshDashboard(false)} />
        ) : filteredOrders.length === 0 ? (
          <MerchantEmptyState
            testID="merchant-orders-empty"
            title="No matching orders"
            description={
              statusFilter === 'ALL'
                ? 'Customer pickup orders will appear here once placed.'
                : 'No orders match the selected status or search filter.'
            }
            actionLabel={statusFilter !== 'ALL' || searchQuery ? 'Reset Filters' : undefined}
            onAction={() => {
              setStatusFilter('ALL');
              setSearchQuery('');
            }}
          />
        ) : (
          filteredOrders.map((order) => (
            <MerchantOrderCard
              key={order.id}
              order={order}
              busy={busyOrderId === order.id}
              onPressDetail={() => router.push(`/(merchant)/order/${order.id}`)}
              onTransition={(id, next, reason) => void handleTransition(id, next, reason)}
              onGoToVerify={() => router.push('/(merchant)/verify')}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  filterRow: { gap: 8 },
  filterPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  filterText: { fontSize: 12, fontWeight: '700' },
});
