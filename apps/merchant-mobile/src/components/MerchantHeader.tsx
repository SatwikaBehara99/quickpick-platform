import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMerchantApp } from '../context/MerchantAppProvider';
import { useMerchantTheme } from '../theme/ThemeProvider';

export function MerchantHeader({
  title = 'Quick Pick Merchant',
  showBack = false,
  onRefresh,
  refreshing = false,
}: {
  title?: string;
  showBack?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode, colors, toggleTheme } = useMerchantTheme();
  const { activeShop } = useMerchantApp();

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: Math.max(insets.top, 10),
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.left}>
          {showBack ? (
            <Pressable
              testID="merchant-header-back"
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace('/(merchant)');
                }
              }}
              style={[
                styles.iconBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text style={[styles.backText, { color: colors.fg }]}>←</Text>
            </Pressable>
          ) : (
            <View style={[styles.logoBox, { backgroundColor: colors.brand }]}>
              <Text style={styles.logoText}>QP</Text>
            </View>
          )}
          <View style={styles.titleWrap}>
            <Text style={[styles.title, { color: colors.fg }]} numberOfLines={1}>
              {title}
            </Text>
            {activeShop ? (
              <Text style={[styles.subtitle, { color: colors.fgMuted }]} numberOfLines={1}>
                {activeShop.name} · {activeShop.isOpen ? 'Open' : 'Closed'}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.actions}>
          {onRefresh && (
            <Pressable
              testID="merchant-header-refresh"
              accessibilityRole="button"
              accessibilityLabel="Refresh merchant data"
              onPress={onRefresh}
              disabled={refreshing}
              style={[
                styles.pillBtn,
                { borderColor: colors.borderStrong, backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text style={[styles.pillText, { color: colors.fg }]}>
                {refreshing ? '...' : 'Sync'}
              </Text>
            </Pressable>
          )}

          <Pressable
            testID="merchant-theme-toggle"
            accessibilityRole="button"
            accessibilityLabel={
              mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
            }
            onPress={toggleTheme}
            style={[
              styles.pillBtn,
              { borderColor: colors.borderStrong, backgroundColor: colors.surfaceMuted },
            ]}
          >
            <Text style={[styles.pillText, { color: colors.fg }]}>
              {mode === 'dark' ? 'Light' : 'Dark'}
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
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  logoBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    fontSize: 17,
    fontWeight: '800',
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillBtn: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
