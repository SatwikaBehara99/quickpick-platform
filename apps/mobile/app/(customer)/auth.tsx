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
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileErrorBanner,
} from '../../src/components/MobileUI';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

export default function MobileAuthScreen() {
  const router = useRouter();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const { colors } = useMobileTheme();
  const { signIn, registerAccount } = useMobileApp();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'register' && fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        await registerAccount(fullName, email, password);
      }
      if (redirectTo) {
        router.replace(redirectTo as Href);
      } else if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(customer)');
      }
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MobileCard style={styles.card}>
          <MobileBadge label="Secure JWT Session" tone="brand" />
          <Text style={[styles.title, { color: colors.fg }]}>
            {mode === 'login' ? 'Sign in to Quick Pick' : 'Create Customer Account'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.fgSecondary }]}>
            Reserve items at nearby stores and collect your 6-digit counter pass.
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
            <Text style={[styles.label, { color: colors.fgSecondary }]}>Email Address</Text>
            <TextInput
              testID="mobile-auth-email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="customer@quickpick.local"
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

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.fgSecondary }]}>Password</Text>
            <TextInput
              testID="mobile-auth-password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Minimum 6 characters"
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

          {error && <MobileErrorBanner message={error} />}

          <MobileButton
            testID="mobile-auth-submit"
            label={
              submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Customer Account'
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
