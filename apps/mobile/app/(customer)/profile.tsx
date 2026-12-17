import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppHeader } from '../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileErrorBanner,
  MobileLoadingState,
} from '../../src/components/MobileUI';
import { mobileEnv } from '../../src/config/env';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

export default function MobileProfileScreen() {
  const router = useRouter();
  const { colors, mode, toggleTheme } = useMobileTheme();
  const { authUser, authLoading, selectedCity, orders, updateProfile, signOut } = useMobileApp();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [profileNote, setProfileNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (authUser) {
      setFullName(authUser.fullName ?? '');
      setPhone(authUser.phone ?? '');
      setAddressLine(authUser.addressLine ?? '');
      setCity(authUser.city ?? '');
      setStateName(authUser.state ?? '');
      setPincode(authUser.pincode ?? '');
      setProfileNote(authUser.profileNote ?? '');
    }
  }, [authUser]);

  const handleSave = async () => {
    setSaveError(null);
    setSaveSuccess(null);
    if (fullName.trim().length < 2) {
      setSaveError('Full name must be at least 2 characters.');
      return;
    }
    const cleanPin = pincode.trim();
    if (cleanPin && !/^\d{6}$/.test(cleanPin)) {
      setSaveError('Pincode must be a valid 6-digit number.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        addressLine: addressLine.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: cleanPin,
        profileNote: profileNote.trim(),
      });
      setSaveSuccess('Profile updated successfully.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="My Profile" showBack />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {authLoading ? (
          <MobileLoadingState label="Checking secure session..." />
        ) : authUser ? (
          <MobileCard testID="mobile-profile-card" style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <MobileBadge label={authUser.role} tone="brand" />
              <MobileBadge label={`${orders.length} Orders`} tone="neutral" />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>
                Email Address (Read-only)
              </Text>
              <TextInput
                testID="mobile-profile-email"
                value={authUser.email}
                editable={false}
                style={[
                  styles.input,
                  {
                    color: colors.fgMuted,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Full Name</Text>
              <TextInput
                testID="mobile-profile-name-input"
                value={fullName}
                onChangeText={setFullName}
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
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Mobile Number</Text>
              <TextInput
                testID="mobile-profile-phone-input"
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

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Street Address</Text>
              <TextInput
                testID="mobile-profile-address-input"
                value={addressLine}
                onChangeText={setAddressLine}
                placeholder="House/Flat, Street, Landmark"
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

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>City</Text>
                <TextInput
                  testID="mobile-profile-city-input"
                  value={city}
                  onChangeText={setCity}
                  placeholder="Vizianagaram"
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
              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Pincode</Text>
                <TextInput
                  testID="mobile-profile-pincode-input"
                  value={pincode}
                  onChangeText={(t) => setPincode(t.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="535002"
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
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>State</Text>
              <TextInput
                testID="mobile-profile-state-input"
                value={stateName}
                onChangeText={setStateName}
                placeholder="Andhra Pradesh"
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
              <Text style={[styles.label, { color: colors.fgSecondary }]}>
                Default Pickup Note (Optional)
              </Text>
              <TextInput
                testID="mobile-profile-note-input"
                value={profileNote}
                onChangeText={setProfileNote}
                placeholder="e.g. Call on arrival"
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

            {saveError && <MobileErrorBanner message={saveError} />}
            {saveSuccess && (
              <View
                style={[
                  styles.metaBox,
                  { backgroundColor: colors.successBg, borderColor: `${colors.successFg}40` },
                ]}
              >
                <Text style={{ color: colors.successFg, fontSize: 12, fontWeight: '700' }}>
                  {saveSuccess}
                </Text>
              </View>
            )}

            <MobileButton
              testID="mobile-profile-save-btn"
              label={saving ? 'Saving Profile...' : 'Save Profile'}
              loading={saving}
              onPress={() => void handleSave()}
            />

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
              Sign in or register as a Customer to manage your profile, place pickup orders, and see your pickup OTPs.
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
              City: {selectedCity?.name ?? 'Vizianagaram'}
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
  fieldGroup: { gap: 5 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  metaBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 3 },
  metaLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
});
