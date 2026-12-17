import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MerchantHeader } from '../../src/components/MerchantHeader';
import {
  MerchantBadge,
  MerchantButton,
  MerchantCard,
  MerchantEmptyState,
  MerchantErrorBanner,
  MerchantLoadingState,
} from '../../src/components/MerchantUI';
import { ShopFormModal, ShopFormMode } from '../../src/components/ShopFormModal';
import { merchantEnv } from '../../src/config/env';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import { SHOP_STATUS_META } from '../../src/lib/format';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

export default function MerchantShopScreen() {
  const { mode, colors, toggleTheme } = useMerchantTheme();
  const {
    authUser,
    activeShop,
    cities,
    dataLoading,
    refreshing,
    dataError,
    refreshDashboard,
    toggleShopOpen,
    createShop,
    updateShopProfile,
    updateProfile,
    signOut,
  } = useMerchantApp();

  const [toggling, setToggling] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shopModalVisible, setShopModalVisible] = useState(false);
  const [shopModalMode, setShopModalMode] = useState<ShopFormMode>('edit');
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileAddress, setProfileAddress] = useState('');
  const [profileCity, setProfileCity] = useState('');
  const [profileState, setProfileState] = useState('');
  const [profilePincode, setProfilePincode] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState<string | null>(null);

  useEffect(() => {
    if (authUser) {
      setProfileName(authUser.fullName ?? '');
      setProfilePhone(authUser.phone ?? '');
      setProfileAddress(authUser.addressLine ?? '');
      setProfileCity(authUser.city ?? '');
      setProfileState(authUser.state ?? '');
      setProfilePincode(authUser.pincode ?? '');
    }
  }, [authUser]);

  const handleSaveAccountProfile = async () => {
    setProfileError(null);
    setProfileSaved(null);
    if (profileName.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }
    const cleanPin = profilePincode.trim();
    if (cleanPin && !/^\d{6}$/.test(cleanPin)) {
      setProfileError('Pincode must be a valid 6-digit number.');
      return;
    }
    setProfileSaving(true);
    try {
      await updateProfile({
        fullName: profileName.trim(),
        phone: profilePhone.trim(),
        addressLine: profileAddress.trim(),
        city: profileCity.trim(),
        state: profileState.trim(),
        pincode: cleanPin,
      });
      setProfileSaved('Merchant profile updated.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save merchant profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleToggleShop = async () => {
    setError(null);
    setFeedback(null);
    setToggling(true);
    try {
      const updated = await toggleShopOpen();
      if (updated) {
        setFeedback(
          `Store status updated to ${updated.isOpen ? 'Open for Pickup' : 'Closed'}.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update store status.');
    } finally {
      setToggling(false);
    }
  };

  const statusMeta = activeShop ? SHOP_STATUS_META[activeShop.status] : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <MerchantHeader
        title="Shop & Account"
        onRefresh={() => void refreshDashboard(true)}
        refreshing={refreshing}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refreshDashboard(true)}
            tintColor={colors.brand}
          />
        }
      >
        {dataLoading && !activeShop ? (
          <MerchantLoadingState label="Loading shop profile..." />
        ) : dataError && !activeShop ? (
          <MerchantErrorBanner message={dataError} onRetry={() => void refreshDashboard(false)} />
        ) : activeShop ? (
          <MerchantCard testID="merchant-shop-profile-card" style={{ gap: 12 }}>
            <View style={styles.badgeRow}>
              <MerchantBadge label={activeShop.category} tone="neutral" />
              <MerchantBadge
                testID="merchant-shop-approval-status"
                label={statusMeta?.label ?? activeShop.status}
                tone={statusMeta?.tone ?? 'neutral'}
              />
              <MerchantBadge
                label={activeShop.isOpen ? 'Open for Pickup' : 'Closed'}
                tone={activeShop.isOpen ? 'success' : 'danger'}
              />
            </View>

            <Text style={[styles.shopTitle, { color: colors.fg }]}>{activeShop.name}</Text>
            <Text style={[styles.tagline, { color: colors.fgSecondary }]}>{activeShop.tagline}</Text>
            {activeShop.description ? (
              <Text style={[styles.desc, { color: colors.fgMuted }]}>{activeShop.description}</Text>
            ) : null}

            <View
              style={[
                styles.infoBox,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.infoLabel, { color: colors.fgMuted }]}>Address & Locality</Text>
              <Text style={[styles.infoValue, { color: colors.fg }]}>{activeShop.address}</Text>
              <Text style={[styles.infoSub, { color: colors.fgSecondary }]}>
                {activeShop.neighborhood} · ★ {activeShop.rating.toFixed(1)} ({activeShop.reviewCount} reviews)
              </Text>
            </View>

            <View
              style={[
                styles.infoBox,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.infoLabel, { color: colors.fgMuted }]}>Hours & Prep Time</Text>
              <Text style={[styles.infoValue, { color: colors.fg }]}>{activeShop.openHours}</Text>
              <Text style={[styles.infoSub, { color: colors.fgSecondary }]}>
                Prep time: {activeShop.prepMinutesMin}–{activeShop.prepMinutesMax} mins
              </Text>
            </View>

            <View
              style={[
                styles.infoBox,
                { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}40` },
              ]}
            >
              <Text style={[styles.infoLabel, { color: colors.brandSoftFg }]}>
                Customer Pickup Instructions
              </Text>
              <Text style={[styles.infoValue, { color: colors.fg }]}>
                {activeShop.pickupInstructions}
              </Text>
            </View>

            {error && <MerchantErrorBanner message={error} />}
            {feedback && (
              <View
                style={[
                  styles.feedbackBar,
                  { backgroundColor: colors.successBg, borderColor: `${colors.brand}40` },
                ]}
              >
                <Text style={[styles.feedbackText, { color: colors.successFg }]}>{feedback}</Text>
              </View>
            )}

            <View style={{ gap: 10 }}>
              <MerchantButton
                testID="merchant-shop-settings-toggle"
                label={
                  toggling
                    ? 'Updating Store Status...'
                    : activeShop.isOpen
                      ? 'Set Shop Closed'
                      : 'Set Shop Open'
                }
                variant={activeShop.isOpen ? 'outline' : 'primary'}
                loading={toggling}
                onPress={() => void handleToggleShop()}
              />
              <MerchantButton
                testID="merchant-shop-edit-profile-btn"
                label="Edit Shop Profile"
                variant="outline"
                onPress={() => {
                  setError(null);
                  setFeedback(null);
                  setShopModalMode('edit');
                  setShopModalVisible(true);
                }}
              />
            </View>
          </MerchantCard>
        ) : (
          <MerchantEmptyState
            title="No shop created yet"
            description="Create your store profile so Quick Pick admins can review and activate your pickup storefront."
            actionLabel="Create Your Shop"
            onAction={() => {
              setShopModalMode('create');
              setShopModalVisible(true);
            }}
          />
        )}

        {/* Account, Profile & Theme Preferences */}
        <MerchantCard testID="merchant-account-card" style={{ gap: 12 }}>
          <View style={styles.rowBetween}>
            <MerchantBadge label={authUser?.role ?? 'MERCHANT'} tone="brand" />
            <MerchantBadge label="Verified Session" tone="success" />
          </View>
          <Text testID="merchant-account-name" style={[styles.accountName, { color: colors.fg }]}>
            {authUser?.fullName}
          </Text>
          <Text style={[styles.accountEmail, { color: colors.fgSecondary }]}>
            {authUser?.email} (Read-only)
          </Text>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.fgSecondary }]}>Full Name</Text>
            <TextInput
              value={profileName}
              onChangeText={setProfileName}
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
            <Text style={[styles.fieldLabel, { color: colors.fgSecondary }]}>Mobile Number</Text>
            <TextInput
              value={profilePhone}
              onChangeText={setProfilePhone}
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
            <Text style={[styles.fieldLabel, { color: colors.fgSecondary }]}>Business / Contact Address</Text>
            <TextInput
              value={profileAddress}
              onChangeText={setProfileAddress}
              placeholder="Shop street address"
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
              <Text style={[styles.fieldLabel, { color: colors.fgSecondary }]}>City</Text>
              <TextInput
                value={profileCity}
                onChangeText={setProfileCity}
                placeholder="City"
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
              <Text style={[styles.fieldLabel, { color: colors.fgSecondary }]}>Pincode</Text>
              <TextInput
                value={profilePincode}
                onChangeText={(t) => setProfilePincode(t.replace(/\D/g, '').slice(0, 6))}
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
            <Text style={[styles.fieldLabel, { color: colors.fgSecondary }]}>State</Text>
            <TextInput
              value={profileState}
              onChangeText={setProfileState}
              placeholder="State"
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

          {profileError && <MerchantErrorBanner message={profileError} />}
          {profileSaved && (
            <View
              style={[
                styles.feedbackBar,
                { backgroundColor: colors.successBg, borderColor: `${colors.brand}40` },
              ]}
            >
              <Text style={[styles.feedbackText, { color: colors.successFg }]}>{profileSaved}</Text>
            </View>
          )}

          <MerchantButton
            testID="merchant-profile-save-btn"
            label={profileSaving ? 'Saving Profile...' : 'Save Account Profile'}
            variant="outline"
            loading={profileSaving}
            onPress={() => void handleSaveAccountProfile()}
          />

          <View
            style={[
              styles.infoBox,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              },
            ]}
          >
            <View>
              <Text style={[styles.infoValue, { color: colors.fg }]}>Appearance Theme</Text>
              <Text style={[styles.infoSub, { color: colors.fgMuted }]}>
                Active: {mode === 'dark' ? 'Dark' : 'Light'}
              </Text>
            </View>
            <MerchantButton
              testID="merchant-shop-theme-btn"
              label={mode === 'dark' ? 'Switch Light' : 'Switch Dark'}
              variant="outline"
              size="sm"
              onPress={toggleTheme}
            />
          </View>

          <Text style={[styles.endpointText, { color: colors.fgMuted }]}>
            API: {merchantEnv.apiUrl}
          </Text>

          <MerchantButton
            testID="merchant-logout-btn"
            label="Sign Out"
            variant="danger"
            onPress={() => void signOut()}
          />
        </MerchantCard>
      </ScrollView>

      <ShopFormModal
        visible={shopModalVisible}
        mode={shopModalMode}
        shop={activeShop}
        cities={cities}
        onClose={() => setShopModalVisible(false)}
        onCreateShop={async (payload) => {
          const created = await createShop(payload);
          setFeedback(`Submitted ${created.name} for approval.`);
        }}
        onUpdateShop={async (shopId, payload) => {
          const updated = await updateShopProfile(shopId, payload);
          setFeedback(`Updated shop profile for ${updated.name}.`);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  shopTitle: { fontSize: 21, fontWeight: '900' },
  tagline: { fontSize: 14, fontWeight: '600' },
  desc: { fontSize: 13, lineHeight: 19 },
  infoBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 3 },
  infoLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  infoValue: { fontSize: 14, fontWeight: '700' },
  infoSub: { fontSize: 12 },
  feedbackBar: { borderWidth: 1, borderRadius: 12, padding: 12 },
  feedbackText: { fontSize: 13, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  accountName: { fontSize: 18, fontWeight: '900' },
  accountEmail: { fontSize: 13 },
  endpointText: { fontSize: 11 },
  fieldGroup: { gap: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '700' },
  input: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
});
