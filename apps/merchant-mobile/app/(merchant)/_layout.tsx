import { UserRole } from '@quickpick/shared-types';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MerchantLoadingState } from '../../src/components/MerchantUI';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

function TabGlyph({ label, focused, color }: { label: string; focused: boolean; color: string }) {
  return (
    <View style={[styles.glyphBox, focused && { borderColor: color }]}>
      <Text style={[styles.glyphText, { color }]}>{label}</Text>
    </View>
  );
}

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
          tabBarIcon: ({ color, focused }) => <TabGlyph label="Ops" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: pendingCount > 0 ? `Orders (${pendingCount})` : 'Orders',
          tabBarButtonTestID: 'merchant-tab-orders',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="Ord" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="verify"
        options={{
          title: 'Verify',
          tabBarButtonTestID: 'merchant-tab-verify',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="6#" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: 'Products',
          tabBarButtonTestID: 'merchant-tab-products',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="Menu" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'Shop',
          tabBarButtonTestID: 'merchant-tab-shop',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="Store" focused={focused} color={color} />,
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
  glyphBox: {
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 7,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  glyphText: {
    fontSize: 11,
    fontWeight: '800',
  },
});
