import { UserRole } from '@quickpick/shared-types';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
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
import {
  MERCHANT_SIGNUP_CATEGORIES,
  validateMerchantSignupInput,
} from '../src/lib/format';
import { useMerchantTheme } from '../src/theme/ThemeProvider';

export default function MerchantLoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode, colors, toggleTheme } = useMerchantTheme();
  const {
    authUser,
    authLoading,
    cities,
    reloadCities,
    sessionRestoreError,
    retryRestoreSession,
    signIn,
    registerAccount,
    signOut,
  } = useMerchantApp();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [shopName, setShopName] = useState('');
  const [shopCategory, setShopCategory] = useState<string>(MERCHANT_SIGNUP_CATEGORIES[0]);
  const [cityId, setCityId] = useState('vizianagaram');
  const [neighborhood, setNeighborhood] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cities.length > 0 && !cities.some((c) => c.id === cityId)) {
      const preferred =
        cities.find((c) => c.id === 'vizianagaram') ?? cities[0];
      if (preferred) setCityId(preferred.id);
    }
  }, [cities, cityId]);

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
    setSuccessMessage(null);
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

  const handleRegister = async () => {
    setError(null);
    setSuccessMessage(null);
    const validated = validateMerchantSignupInput({
      fullName,
      phone,
      email,
      password,
      confirmPassword,
      shopName,
      shopCategory,
      cityId,
      shopAddress,
      neighborhood,
    });
    if (!validated.valid) {
      setError(validated.error);
      return;
    }

    setSubmitting(true);
    try {
      await registerAccount(validated.payload);
      setSuccessMessage('Application submitted! Your storefront is now pending Admin approval.');
      router.replace('/(merchant)');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to complete merchant registration.',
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
            paddingLeft: Math.max(insets.left, 16),
            paddingRight: Math.max(insets.right, 16),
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
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: Math.max(40, insets.bottom + 28),
            paddingLeft: Math.max(insets.left, 18),
            paddingRight: Math.max(insets.right, 18),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <MerchantCard style={styles.card}>
          <MerchantBadge label="Merchant Role Required" tone="brand" />
          <Text testID="merchant-login-title" style={[styles.title, { color: colors.fg }]}>
            {authMode === 'login' ? 'Sign in to manage your store' : 'Register your Quick Pick shop'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.fgSecondary }]}>
            {authMode === 'login'
              ? 'Accept pre-orders, verify customer pickup codes, and manage inventory in real time.'
              : 'Create your partner account and submit your store for platform Admin approval.'}
          </Text>

          <View
            style={[
              styles.tabRow,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Pressable
              testID="merchant-tab-login"
              accessibilityRole="button"
              onPress={() => {
                setAuthMode('login');
                setError(null);
                setSuccessMessage(null);
              }}
              style={[
                styles.tabBtn,
                authMode === 'login' && { backgroundColor: colors.surface },
              ]}
            >
              <Text style={[styles.tabText, { color: colors.fg }]}>Sign In</Text>
            </Pressable>
            <Pressable
              testID="merchant-tab-register"
              accessibilityRole="button"
              onPress={() => {
                setAuthMode('register');
                setError(null);
                setSuccessMessage(null);
                if (cities.length === 0) void reloadCities();
              }}
              style={[
                styles.tabBtn,
                authMode === 'register' && { backgroundColor: colors.surface },
              ]}
            >
              <Text style={[styles.tabText, { color: colors.fg }]}>Sign Up</Text>
            </Pressable>
          </View>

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

          {successMessage && (
            <View
              testID="merchant-signup-success"
              style={[
                styles.noticeBox,
                { backgroundColor: colors.successBg, borderColor: `${colors.brand}45` },
              ]}
            >
              <Text style={[styles.noticeText, { color: colors.successFg, fontWeight: '700' }]}>
                {successMessage}
              </Text>
            </View>
          )}

          {authMode === 'register' ? (
            <>
              <View
                style={[
                  styles.noticeBox,
                  { backgroundColor: colors.warningBg, borderColor: `${colors.warningFg}45` },
                ]}
              >
                <Text style={[styles.noticeText, { color: colors.warningFg }]}>
                  New stores enter Pending Admin Approval status and cannot accept orders until verified by an administrator.
                </Text>
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Owner Full Name *</Text>
                <TextInput
                  testID="merchant-register-fullname"
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Lakshmi Narayana"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Business Phone Number *</Text>
                <TextInput
                  testID="merchant-register-phone"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="+919440112201"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Business Email *</Text>
                <TextInput
                  testID="merchant-register-email"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="owner@shopname.in"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Password (min 6 chars) *</Text>
                <View style={{ position: 'relative', justifyContent: 'center' }}>
                  <TextInput
                    testID="merchant-register-password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    placeholder="••••••••"
                    placeholderTextColor={colors.fgMuted}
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

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Confirm Password *</Text>
                <View style={{ position: 'relative', justifyContent: 'center' }}>
                  <TextInput
                    testID="merchant-register-confirm-password"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showConfirmPassword}
                    placeholder="Re-enter password"
                    placeholderTextColor={colors.fgMuted}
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
                    onPress={() => setShowConfirmPassword((v) => !v)}
                    style={{ position: 'absolute', right: 12, paddingVertical: 6, paddingHorizontal: 4 }}
                  >
                    <Text style={{ color: colors.brand, fontSize: 12, fontWeight: '700' }}>
                      {showConfirmPassword ? 'Hide' : 'Show'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Shop Name *</Text>
                <TextInput
                  testID="merchant-register-shop-name"
                  value={shopName}
                  onChangeText={setShopName}
                  placeholder="Sri Kanaka Mahalakshmi Tiffins"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Shop Category *</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pillRow}
                >
                  {MERCHANT_SIGNUP_CATEGORIES.map((cat) => {
                    const selected = shopCategory === cat;
                    return (
                      <Pressable
                        key={cat}
                        onPress={() => setShopCategory(cat)}
                        style={[
                          styles.pill,
                          {
                            backgroundColor: selected ? colors.brand : colors.surfaceMuted,
                            borderColor: selected ? colors.brand : colors.borderStrong,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: selected ? '#FFFFFF' : colors.fgSecondary },
                          ]}
                        >
                          {cat}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={[styles.label, { color: colors.fgSecondary }]}>City *</Text>
                  {cities.length === 0 && (
                    <Pressable onPress={() => void reloadCities()}>
                      <Text style={{ color: colors.brand, fontSize: 12, fontWeight: '700' }}>
                        Retry cities
                      </Text>
                    </Pressable>
                  )}
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pillRow}
                >
                  {cities.map((c) => {
                    const selected = cityId === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        testID={`merchant-register-city-${c.id}`}
                        onPress={() => setCityId(c.id)}
                        style={[
                          styles.pill,
                          {
                            backgroundColor: selected ? colors.brand : colors.surfaceMuted,
                            borderColor: selected ? colors.brand : colors.borderStrong,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: selected ? '#FFFFFF' : colors.fgSecondary },
                          ]}
                        >
                          {c.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>
                  Neighborhood / Area (optional)
                </Text>
                <TextInput
                  testID="merchant-register-neighborhood"
                  value={neighborhood}
                  onChangeText={setNeighborhood}
                  placeholder="Clock Tower / Indiranagar"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Shop Address *</Text>
                <TextInput
                  testID="merchant-register-address"
                  value={shopAddress}
                  onChangeText={setShopAddress}
                  multiline
                  placeholder="12-4-18 MG Road, Near Clock Tower"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    styles.textArea,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>

              <MerchantButton
                testID="merchant-register-submit"
                label={submitting ? 'Submitting Application...' : 'Submit Merchant Application'}
                loading={submitting}
                onPress={() => void handleRegister()}
              />
            </>
          ) : (
            <>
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
            </>
          )}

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
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  tabRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pillRow: {
    gap: 8,
    paddingVertical: 2,
  },
  pill: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  pillText: {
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
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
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
