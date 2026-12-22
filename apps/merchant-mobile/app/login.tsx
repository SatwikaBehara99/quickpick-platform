import { UserRole } from '@quickpick/shared-types';
import { Redirect, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  MerchantBadge,
  MerchantButton,
  MerchantCard,
  MerchantErrorBanner,
  MerchantLoadingState,
} from '../src/components/MerchantUI';
import { useMerchantApp } from '../src/context/MerchantAppProvider';
import { useMerchantTheme } from '../src/theme/ThemeProvider';

export default function MerchantLoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode, colors, toggleTheme } = useMerchantTheme();
  const { authUser, authLoading, sessionRestoreError, retryRestoreSession, signIn, signOut } =
    useMerchantApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.canvas, justifyContent: 'center' }]}>
        <MerchantLoadingState label="Restoring merchant session..." />
      </View>
    );
  }

  if (authUser && authUser.role === UserRole.MERCHANT) {
    return <Redirect href="/(merchant)" />;
  }

  const handleLogin = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your registered merchant email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
      router.replace('/(merchant)');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to authenticate merchant account.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12),
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <View style={[styles.logoBox, { backgroundColor: colors.brand }]}>
            <Text style={styles.logoText}>QP</Text>
          </View>
          <View>
            <Text style={[styles.brandName, { color: colors.fg }]}>Quick Pick Merchant</Text>
            <Text style={[styles.brandSub, { color: colors.fgMuted }]}>
              Partner Operations Portal
            </Text>
          </View>
        </View>

        <Pressable
          testID="merchant-theme-toggle"
          accessibilityRole="button"
          onPress={toggleTheme}
          style={[
            styles.themeBtn,
            { borderColor: colors.borderStrong, backgroundColor: colors.surfaceMuted },
          ]}
        >
          <Text style={[styles.themeBtnText, { color: colors.fg }]}>
            {mode === 'dark' ? 'Light' : 'Dark'}
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <MerchantCard style={styles.card}>
          <MerchantBadge label="Merchant Role Required" tone="brand" />
          <Text testID="merchant-login-title" style={[styles.title, { color: colors.fg }]}>
            Sign in to manage your store
          </Text>
          <Text style={[styles.subtitle, { color: colors.fgSecondary }]}>
            Accept pre-orders, verify customer pickup codes, and manage inventory in real time.
          </Text>

          {sessionRestoreError && (
            <MerchantCard
              style={{
                backgroundColor: colors.warningBg,
                borderColor: `${colors.warningFg}45`,
                gap: 8,
              }}
            >
              <Text style={{ color: colors.warningFg, fontWeight: '700', fontSize: 13 }}>
                Saved session offline — could not verify credentials yet
              </Text>
              <Text style={{ color: colors.fgSecondary, fontSize: 12 }}>
                {sessionRestoreError}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <MerchantButton
                  label="Retry Session"
                  onPress={() => void retryRestoreSession()}
                  style={{ flex: 1 }}
                />
                <MerchantButton
                  label="Sign Out"
                  variant="outline"
                  onPress={() => void signOut()}
                  style={{ flex: 1 }}
                />
              </View>
            </MerchantCard>
          )}

          {error && <MerchantErrorBanner testID="merchant-login-error" message={error} />}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.fgSecondary }]}>Merchant Email</Text>
            <TextInput
              testID="merchant-login-email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="baker@quickpick.local"
              placeholderTextColor={colors.fgMuted}
              style={[
                styles.input,
                {
                  color: colors.fg,
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.borderStrong,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.fgSecondary }]}>Password</Text>
            <View style={{ position: 'relative', justifyContent: 'center' }}>
              <TextInput
                testID="merchant-login-password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.fgMuted}
                onSubmitEditing={() => void handleLogin()}
                style={[
                  styles.input,
                  {
                    color: colors.fg,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.borderStrong,
                    paddingRight: 64,
                  },
                ]}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                style={{ position: 'absolute', right: 12, paddingVertical: 6, paddingHorizontal: 4 }}
              >
                <Text style={{ color: colors.brand, fontSize: 12, fontWeight: '700' }}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>
          </View>

          <MerchantButton
            testID="merchant-login-submit"
            label={submitting ? 'Verifying Credentials...' : 'Sign In as Merchant'}
            loading={submitting}
            onPress={() => void handleLogin()}
          />

          <View
            style={[
              styles.noticeBox,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.noticeText, { color: colors.fgMuted }]}>
              Customer and Admin accounts are blocked from this partner app for role security.
            </Text>
          </View>
        </MerchantCard>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  brandName: {
    fontSize: 15,
    fontWeight: '800',
  },
  brandSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  themeBtn: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 34,
    justifyContent: 'center',
  },
  themeBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 18,
    paddingTop: 28,
  },
  card: {
    gap: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  noticeBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
