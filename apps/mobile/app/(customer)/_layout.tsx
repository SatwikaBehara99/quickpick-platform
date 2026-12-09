import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

function TabGlyph({ label, focused, color }: { label: string; focused: boolean; color: string }) {
  return (
    <View style={[styles.glyphBox, focused && { borderColor: color }]}>
      <Text style={[styles.glyphText, { color }]}>{label}</Text>
    </View>
  );
}

export default function CustomerTabsLayout() {
  const { colors } = useMobileTheme();
  const { cartCount } = useMobileApp();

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
          title: 'Home',
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="QP" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Search',
          tabBarButtonTestID: 'tab-search',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="AI" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: cartCount > 0 ? `Cart (${cartCount})` : 'Cart',
          tabBarButtonTestID: 'tab-cart',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="Bag" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarButtonTestID: 'tab-orders',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="Ord" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarButtonTestID: 'tab-profile',
          tabBarIcon: ({ color, focused }) => <TabGlyph label="Me" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen name="shop/[id]" options={{ href: null }} />
      <Tabs.Screen name="order/[id]" options={{ href: null }} />
      <Tabs.Screen name="auth" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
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
