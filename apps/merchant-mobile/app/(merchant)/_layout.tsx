import { Ionicons } from '@expo/vector-icons';
import { ShopStatus, UserRole } from '@quickpick/shared-types';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MerchantHeader } from '../../src/components/MerchantHeader';
import {
  MerchantBadge,
  MerchantButton,
  MerchantCard,
  MerchantErrorBanner,
  MerchantLoadingState,
} from '../../src/components/MerchantUI';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import { SHOP_STATUS_META } from '../../src/lib/format';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

export default function MerchantTabsLayout() {
  const insets = useSafeAreaInsets();
  const { colors } = useMerchantTheme();
  const {
    authUser,
    authLoading,
    shops,
    activeShop,
    hasApprovedShop,
    dataLoading,
    refreshing,
    dataError,
    refreshDashboard,
    signOut,
    summary,
  } = useMerchantApp();

  if (authLoading) {
    return (
      <View style={[styles.guardCenter, { backgroundColor: colors.canvas }]}>
        <MerchantLoadingState label="Verifying merchant credentials..." />
      </View>
    );
  }

  if (!authUser || authUser.role !== UserRole.MERCHANT) {
    return <Redirect href="/login" />;
  }

  if (dataLoading && shops.length === 0) {
    return (
      <View style={[styles.guardCenter, { backgroundColor: colors.canvas }]}>
        <MerchantLoadingState label="Checking store approval status..." />
      </View>
    );
  }

  if (!hasApprovedShop) {
    const primaryShop = activeShop ?? shops[0] ?? null;
    const statusMeta = primaryShop
      ? SHOP_STATUS_META[primaryShop.status]
      : { label: 'Pending Admin Approval', tone: 'warning' as const };
    const isPending = !primaryShop || primaryShop.status === ShopStatus.PENDING_APPROVAL;

    return (
      <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
        <MerchantHeader
          title="Application Status"
          onRefresh={() => void refreshDashboard(true)}
          refreshing={refreshing}
        />
        <ScrollView
          contentContainerStyle={[
            styles.pendingScroll,
            { paddingBottom: Math.max(32, insets.bottom + 24) },
          ]}
        >
          {dataError && (
            <MerchantErrorBanner
              message={dataError}
              onRetry={() => void refreshDashboard(false)}
            />
          )}

          <MerchantCard testID="merchant-pending-approval-card" style={styles.pendingCard}>
            <MerchantBadge label={statusMeta.label} tone={statusMeta.tone} />
            <Text style={[styles.pendingTitle, { color: colors.fg }]}>
              {isPending
                ? 'Your shop is awaiting Admin approval'
                : `Storefront access is ${primaryShop.status.toLowerCase()}`}
            </Text>
            <Text style={[styles.pendingSub, { color: colors.fgSecondary }]}>
              {isPending
                ? 'Thank you for registering with Quick Pick. Order fulfillment, pickup verification, and catalog management remain locked until an administrator reviews and approves your storefront.'
                : 'Your storefront is currently not approved for active operations. Contact a Quick Pick administrator before managing orders or products.'}
            </Text>

            {primaryShop && (
              <View
                style={[
                  styles.shopSummaryBox,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.shopNameText, { color: colors.fg }]}>
                  {primaryShop.name}
                </Text>
                <Text style={[styles.shopMetaText, { color: colors.fgSecondary }]}>
                  {primaryShop.category} · {primaryShop.neighborhood}
                </Text>
                <Text style={[styles.shopMetaText, { color: colors.fgMuted }]}>
                  {primaryShop.address}
                </Text>
              </View>
            )}

            <View style={{ gap: 10, marginTop: 4 }}>
              <MerchantButton
                testID="merchant-check-approval-btn"
                label={refreshing ? 'Checking Approval Status...' : 'Check Approval Status'}
                loading={refreshing}
                onPress={() => void refreshDashboard(true)}
              />
              <MerchantButton
                testID="merchant-pending-signout-btn"
                label="Sign Out"
                variant="outline"
                onPress={() => void signOut()}
              />
            </View>
          </MerchantCard>
        </ScrollView>
      </View>
    );
  }

  const pendingCount = summary?.pendingOrders ?? 0;
  const bottomInset = Math.max(insets.bottom, 8);

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.fgMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.border,
          height: 58 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6,
        },
        tabBarIconStyle: {
          height: 24,
          marginBottom: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          lineHeight: 14,
          marginBottom: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          tabBarButtonTestID: 'merchant-tab-overview',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'speedometer' : 'speedometer-outline'} size={20} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: pendingCount > 0 ? `Orders (${pendingCount})` : 'Orders',
          tabBarButtonTestID: 'merchant-tab-orders',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'receipt' : 'receipt-outline'} size={20} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="verify"
        options={{
          title: 'Verify',
          tabBarButtonTestID: 'merchant-tab-verify',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'qr-code' : 'qr-code-outline'} size={20} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: 'Products',
          tabBarButtonTestID: 'merchant-tab-products',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'cube' : 'cube-outline'} size={20} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'Shop',
          tabBarButtonTestID: 'merchant-tab-shop',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'storefront' : 'storefront-outline'} size={20} color={typeof color === 'string' ? color : undefined} />
          ),
        }}
      />
      <Tabs.Screen name="order/[id]" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  guardCenter: {
    flex: 1,
    justifyContent: 'center',
  },
  pendingScroll: {
    padding: 18,
    paddingTop: 24,
    gap: 14,
  },
  pendingCard: {
    gap: 12,
  },
  pendingTitle: {
    fontSize: 20,
    fontWeight: '900',
  },
  pendingSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  shopSummaryBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  shopNameText: {
    fontSize: 15,
    fontWeight: '800',
  },
  shopMetaText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
