import { Ionicons } from '@expo/vector-icons';
import { UserRole } from '@quickpick/shared-types';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MerchantLoadingState } from '../../src/components/MerchantUI';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

export default function MerchantTabsLayout() {
  const { colors } = useMerchantTheme();
  const { authUser, authLoading, summary } = useMerchantApp();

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

  const pendingCount = summary?.pendingOrders ?? 0;

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.fgMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.border,
          height: 64,
          paddingBottom: 8,
          paddingTop: 4,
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
  guardCenter: {
    flex: 1,
    justifyContent: 'center',
  },
});
