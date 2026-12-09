import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileLoadingState,
} from '../../src/components/MobileUI';
import { mobileEnv } from '../../src/config/env';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

export default function MobileProfileScreen() {
  const router = useRouter();
  const { colors, mode, toggleTheme } = useMobileTheme();
  const { authUser, authLoading, selectedCity, orders, signOut } = useMobileApp();

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="Customer Profile" />

      <ScrollView contentContainerStyle={styles.content}>
        {authLoading ? (
          <MobileLoadingState label="Checking secure session..." />
        ) : authUser ? (
          <MobileCard testID="mobile-profile-card" style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <MobileBadge label={authUser.role} tone="brand" />
              <MobileBadge label="Active Session" tone="success" />
            </View>
            <Text testID="mobile-profile-name" style={[styles.name, { color: colors.fg }]}>
              {authUser.fullName}
            </Text>
            <Text testID="mobile-profile-email" style={[styles.email, { color: colors.fgSecondary }]}>
              {authUser.email}
            </Text>

            <View
              style={[
                styles.metaBox,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.metaLabel, { color: colors.fgMuted }]}>Pickup Orders</Text>
              <Text style={[styles.metaVal, { color: colors.fg }]}>{orders.length} recorded</Text>
            </View>

            <MobileButton
              testID="mobile-profile-orders-btn"
              label="View Order History"
              variant="outline"
              onPress={() => router.push('/(customer)/orders')}
            />
            <MobileButton
              testID="mobile-logout-btn"
              label="Sign Out"
              variant="danger"
              onPress={() => void signOut()}
            />
          </MobileCard>
        ) : (
          <MobileCard testID="mobile-profile-guest" style={{ gap: 10 }}>
            <MobileBadge label="Guest Mode" tone="neutral" />
            <Text style={[styles.name, { color: colors.fg }]}>Not signed in</Text>
            <Text style={[styles.email, { color: colors.fgSecondary }]}>
              Sign in or register as a Customer to place pickup orders and track your 6-digit codes.
            </Text>
            <MobileButton
              testID="mobile-signin-nav-btn"
              label="Sign In or Create Account"
              onPress={() =>
                router.push({
                  pathname: '/(customer)/auth',
                  params: { redirectTo: '/(customer)/profile' },
                })
              }
            />
          </MobileCard>
        )}

        <MobileCard style={{ gap: 10 }}>
          <Text style={[styles.sectionTitle, { color: colors.fg }]}>App Preferences</Text>
          <View style={styles.rowBetween}>
            <View>
              <Text style={[styles.prefLabel, { color: colors.fg }]}>Appearance Theme</Text>
              <Text style={[styles.prefSub, { color: colors.fgMuted }]}>
                Currently using {mode === 'dark' ? 'Dark' : 'Light'} theme
              </Text>
            </View>
            <MobileButton
              testID="mobile-profile-theme-btn"
              label={mode === 'dark' ? 'Switch Light' : 'Switch Dark'}
              variant="outline"
              onPress={toggleTheme}
            />
          </View>

          <View
            style={[
              styles.metaBox,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.metaLabel, { color: colors.fgMuted }]}>Default City & API</Text>
            <Text style={[styles.prefSub, { color: colors.fg }]}>
              City: {selectedCity?.name ?? 'Bengaluru'}
            </Text>
            <Text style={[styles.prefSub, { color: colors.fgMuted }]}>
              Endpoint: {mobileEnv.apiUrl}
            </Text>
          </View>
        </MobileCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  name: { fontSize: 20, fontWeight: '800' },
  email: { fontSize: 13 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  prefLabel: { fontSize: 14, fontWeight: '700' },
  prefSub: { fontSize: 12 },
  metaBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 3 },
  metaLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  metaVal: { fontSize: 14, fontWeight: '800' },
});
