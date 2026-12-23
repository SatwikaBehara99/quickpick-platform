import { Href, useLocalSearchParams, useRouter } from 'expo-router';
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
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileErrorBanner,
} from '../../src/components/MobileUI';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { sanitizeCustomerRedirect } from '../../src/lib/format';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

const isDemoOtpUiEnabled =
  typeof __DEV__ === 'boolean'
    ? __DEV__
    : process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

export default function MobileAuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const { colors } = useMobileTheme();
  const { signIn, registerAccount, requestOtpCode, verifyOtpSignIn } = useMobileApp();

  const [mode, setMode] = useState<'login' | 'otp' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [demoOtpValue, setDemoOtpValue] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigateBack = () => {
    const safeRedirect = sanitizeCustomerRedirect(redirectTo);
    if (safeRedirect) {
      router.replace(safeRedirect as Href);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(customer)');
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (mode === 'otp' && isDemoOtpUiEnabled) {
      if (!otpIdentifier.trim()) {
        setError('Enter your phone number or email address.');
        return;
      }
      setSubmitting(true);
      try {
        if (!otpRequested) {
          const res = await requestOtpCode(otpIdentifier, fullName);
          setOtpRequested(true);
          if (res.demoOtp) {
            setDemoOtpValue(res.demoOtp);
            setOtpCode(res.demoOtp);
          }
        } else {
          await verifyOtpSignIn(otpIdentifier, otpCode, fullName);
          navigateBack();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'OTP authentication failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Please enter your credentials and password.');
      return;
    }
    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!phone.trim()) {
        setError('Please enter your mobile phone number.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        await registerAccount(fullName, email, password, phone);
      }
      navigateBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="Customer Sign In" showBack />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(40, insets.bottom + 24) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <MobileCard style={styles.card}>
          <MobileBadge
            label={mode === 'otp' ? 'DEMO OTP MODE (No SMS/Email)' : 'Secure JWT Session'}
            tone={mode === 'otp' ? 'warning' : 'brand'}
          />
          <Text style={[styles.title, { color: colors.fg }]}>
            {mode === 'login'
              ? 'Sign in to Quick Pick'
              : mode === 'otp'
                ? 'Demo OTP Sign In'
                : 'Create Customer Account'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.fgSecondary }]}>
            {mode === 'otp'
              ? 'Local development Demo OTP for phone or email login without paid SMS services.'
              : 'Reserve items at nearby stores and collect your 6-digit counter pass.'}
          </Text>

          <View
            style={[
              styles.tabRow,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <Pressable
              testID="mobile-auth-tab-login"
              onPress={() => {
                setMode('login');
                setError(null);
              }}
              style={[
                styles.tabBtn,
                mode === 'login' && { backgroundColor: colors.surface },
              ]}
            >
              <Text style={[styles.tabText, { color: colors.fg }]}>Sign In</Text>
            </Pressable>
            {isDemoOtpUiEnabled && (
              <Pressable
                testID="mobile-auth-tab-otp"
                onPress={() => {
                  setMode('otp');
                  setError(null);
                }}
                style={[
                  styles.tabBtn,
                  mode === 'otp' && { backgroundColor: colors.surface },
                ]}
              >
                <Text style={[styles.tabText, { color: colors.fg }]}>Demo OTP</Text>
              </Pressable>
            )}
            <Pressable
              testID="mobile-auth-tab-register"
              onPress={() => {
                setMode('register');
                setError(null);
              }}
              style={[
                styles.tabBtn,
                mode === 'register' && { backgroundColor: colors.surface },
              ]}
            >
              <Text style={[styles.tabText, { color: colors.fg }]}>Register</Text>
            </Pressable>
          </View>

          {mode === 'otp' ? (
            <>
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>
                  Phone Number or Email
                </Text>
                <TextInput
                  testID="mobile-otp-identifier"
                  value={otpIdentifier}
                  onChangeText={setOtpIdentifier}
                  autoCapitalize="none"
                  placeholder="+919876543210 or customer@quickpick.local"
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
              {isDemoOtpUiEnabled && demoOtpValue && (
                <Text
                  testID="mobile-demo-otp-code"
                  style={{ color: colors.successFg, fontWeight: '700', fontSize: 12 }}
                >
                  Dev Demo OTP: {demoOtpValue}
                </Text>
              )}
              {otpRequested && (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.fgSecondary }]}>
                    Enter 6-digit OTP
                  </Text>
                  <TextInput
                    testID="mobile-otp-code"
                    value={otpCode}
                    onChangeText={(t) => setOtpCode(t.replace(/[^\d]/g, ''))}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="123456"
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
              )}
            </>
          ) : (
            <>
              {mode === 'register' && (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.fgSecondary }]}>Full Name</Text>
                  <TextInput
                    testID="mobile-auth-fullname"
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Aarav Customer"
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
              )}

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>
                  {mode === 'login' ? 'Email or Phone' : 'Email Address'}
                </Text>
                <TextInput
                  testID="mobile-auth-email"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder={
                    mode === 'login'
                      ? 'customer@quickpick.local or +919876543210'
                      : 'customer@quickpick.local'
                  }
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

              {mode === 'register' && (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.fgSecondary }]}>
                    Mobile Phone Number
                  </Text>
                  <TextInput
                    testID="mobile-auth-phone"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    placeholder="+919876543210"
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
              )}

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Password</Text>
                <View style={{ position: 'relative', justifyContent: 'center' }}>
                  <TextInput
                    testID="mobile-auth-password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    placeholder="Minimum 6 characters"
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

              {mode === 'register' && (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.fgSecondary }]}>
                    Confirm Password
                  </Text>
                  <View style={{ position: 'relative', justifyContent: 'center' }}>
                    <TextInput
                      testID="mobile-auth-confirm-password"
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
              )}
            </>
          )}

          {error && <MobileErrorBanner message={error} />}

          <MobileButton
            testID="mobile-auth-submit"
            label={
              submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Customer Account'
                    : otpRequested
                      ? 'Verify Demo OTP'
                      : 'Generate Demo OTP'
            }
            loading={submitting}
            onPress={() => void handleSubmit()}
          />
        </MobileCard>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  card: { gap: 12 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 19 },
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
  tabText: { fontSize: 13, fontWeight: '700' },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
  },
});
