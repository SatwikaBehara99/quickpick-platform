import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileApp } from '../context/MobileAppProvider';
import { useMobileTheme } from '../theme/ThemeProvider';

/** Consistent top brand bar with city badge, Light/Dark theme toggle, and cart badge. */
export function AppHeader({
  title,
  showBack = false,
}: {
  title?: string;
  showBack?: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, mode, toggleTheme } = useMobileTheme();
  const { selectedCity, cartCount } = useMobileApp();

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: Math.max(insets.top, 10),
          paddingLeft: Math.max(insets.left, 16),
          paddingRight: Math.max(insets.right, 16),
          backgroundColor: colors.headerBg,
          borderBottomColor: colors.headerBorder,
        },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.left}>
          {showBack ? (
            <Pressable
              testID="mobile-back-btn"
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace('/(customer)');
                }
              }}
              style={[
                styles.backBtn,
                { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.22)' },
              ]}
            >
              <Text style={[styles.backText, { color: '#FFFFFF' }]}>←</Text>
            </Pressable>
          ) : (
            <View style={[styles.logoBox, { backgroundColor: colors.brand }]}>
              <Text style={styles.logoText}>QP</Text>
            </View>
          )}
          <View style={{ flexShrink: 1 }}>
            <Text numberOfLines={1} style={[styles.brandTitle, { color: '#FFFFFF' }]}>
              {title ?? 'Quick Pick'}
            </Text>
            {selectedCity && !title && (
              <Text numberOfLines={1} style={[styles.citySub, { color: '#94A3B8' }]}>
                {selectedCity.name} Pickup
              </Text>
            )}
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            testID="mobile-theme-toggle"
            accessibilityRole="button"
            accessibilityLabel={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onPress={toggleTheme}
            style={[
              styles.pillBtn,
              { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.22)' },
            ]}
          >
            <Text style={[styles.pillText, { color: '#FFFFFF' }]}>
              {mode === 'dark' ? 'Light' : 'Dark'}
            </Text>
          </Pressable>

          <Pressable
            testID="mobile-header-cart"
            accessibilityRole="button"
            accessibilityLabel={`Open cart with ${cartCount} items`}
            onPress={() => router.push('/(customer)/cart')}
            style={[
              styles.cartBtn,
              { backgroundColor: colors.brand },
            ]}
          >
            <Text style={[styles.cartText, { color: '#FFFFFF' }]}>
              Cart{cartCount > 0 ? ` (${cartCount})` : ''}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    fontSize: 16,
    fontWeight: '700',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  citySub: {
    fontSize: 11,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillBtn: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cartBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
