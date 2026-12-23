import { CitySummary, ShopSummary } from '@quickpick/shared-types';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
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
  CreateMerchantShopPayload,
  UpdateMerchantShopProfilePayload,
} from '../lib/api';
import { useMerchantTheme } from '../theme/ThemeProvider';
import { MerchantButton, MerchantErrorBanner } from './MerchantUI';

const SHOP_CATEGORIES = [
  'Bakery',
  'Coffee',
  'Produce',
  'Grocery',
  'Pharmacy',
  'Specialty',
];

export type ShopFormMode = 'create' | 'edit';

export function ShopFormModal({
  visible,
  mode,
  shop,
  cities,
  onClose,
  onCreateShop,
  onUpdateShop,
}: {
  visible: boolean;
  mode: ShopFormMode;
  shop: ShopSummary | null;
  cities: CitySummary[];
  onClose: () => void;
  onCreateShop: (payload: CreateMerchantShopPayload) => Promise<void>;
  onUpdateShop: (
    shopId: string,
    payload: UpdateMerchantShopProfilePayload,
  ) => Promise<void>;
}) {
  const { colors } = useMerchantTheme();
  const insets = useSafeAreaInsets();

  const [cityId, setCityId] = useState('bengaluru');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Bakery');
  const [neighborhood, setNeighborhood] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [openHours, setOpenHours] = useState('8:00 AM – 9:00 PM');
  const [pickupInstructions, setPickupInstructions] = useState(
    'Show your 6-digit pickup code at the Quick Pick express counter.',
  );
  const [prepMinutesMin, setPrepMinutesMin] = useState('10');
  const [prepMinutesMax, setPrepMinutesMax] = useState('20');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = mode === 'edit' && shop !== null;

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (isEdit && shop) {
      setCityId(shop.cityId);
      setName(shop.name);
      setCategory(shop.category || 'Bakery');
      setNeighborhood(shop.neighborhood);
      setTagline(shop.tagline ?? '');
      setDescription(shop.description ?? '');
      setAddress(shop.address);
      setOpenHours(shop.openHours);
      setPickupInstructions(shop.pickupInstructions);
      setPrepMinutesMin(String(shop.prepMinutesMin));
      setPrepMinutesMax(String(shop.prepMinutesMax));
    } else {
      const defaultCity = cities[0];
      setCityId(defaultCity?.id ?? 'bengaluru');
      setName('');
      setCategory('Bakery');
      setNeighborhood(defaultCity?.neighborhoods[0] ?? 'Central');
      setTagline('');
      setDescription('');
      setAddress('');
      setOpenHours('8:00 AM – 9:00 PM');
      setPickupInstructions(
        'Show your 6-digit pickup code at the Quick Pick express counter.',
      );
      setPrepMinutesMin('10');
      setPrepMinutesMax('20');
    }
  }, [cities, isEdit, shop, visible]);

  const handleSave = async () => {
    const trimmedName = name.trim();
    const trimmedAddress = address.trim();
    const trimmedTagline = tagline.trim();
    const trimmedOpenHours = openHours.trim();
    const trimmedInstructions = pickupInstructions.trim();
    const trimmedNeighborhood = neighborhood.trim();
    const parsedMin = Number(prepMinutesMin);
    const parsedMax = Number(prepMinutesMax);

    if (trimmedName.length < 2) {
      setError('Shop name must be at least 2 characters.');
      return;
    }
    if (!isEdit && trimmedNeighborhood.length < 2) {
      setError('Neighborhood or locality is required.');
      return;
    }
    if (trimmedAddress.length < 5) {
      setError('Full pickup address must be at least 5 characters.');
      return;
    }
    if (trimmedOpenHours.length < 3) {
      setError('Opening hours are required.');
      return;
    }
    if (trimmedInstructions.length < 5) {
      setError('Pickup instructions must be at least 5 characters.');
      return;
    }
    if (
      !Number.isInteger(parsedMin) ||
      !Number.isInteger(parsedMax) ||
      parsedMin < 1 ||
      parsedMax > 240 ||
      parsedMin > parsedMax
    ) {
      setError('Prep time min must be >= 1 and <= prep time max (max 240 mins).');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      if (isEdit && shop) {
        await onUpdateShop(shop.id, {
          name: trimmedName,
          address: trimmedAddress,
          tagline: trimmedTagline || undefined,
          description: description.trim() || undefined,
          openHours: trimmedOpenHours,
          pickupInstructions: trimmedInstructions,
          prepMinutesMin: parsedMin,
          prepMinutesMax: parsedMax,
        });
      } else {
        const chosenCity = cities.find((c) => c.id === cityId) ?? cities[0];
        await onCreateShop({
          cityId: chosenCity?.id ?? cityId,
          name: trimmedName,
          category,
          neighborhood: trimmedNeighborhood,
          tagline: trimmedTagline || undefined,
          description: description.trim() || undefined,
          address: trimmedAddress,
          latitude: chosenCity?.latitude ?? 12.9716,
          longitude: chosenCity?.longitude ?? 77.5946,
          openHours: trimmedOpenHours,
          pickupInstructions: trimmedInstructions,
          prepMinutesMin: parsedMin,
          prepMinutesMax: parsedMax,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save shop profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View
          testID="merchant-shop-modal"
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.fg }]}>
              {isEdit ? 'Edit Shop Profile' : 'Create Your Shop'}
            </Text>
            <Pressable
              testID="merchant-shop-modal-close"
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Text style={[styles.closeText, { color: colors.fg }]}>✕</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.formBody} keyboardShouldPersistTaps="handled">
            {error && <MerchantErrorBanner message={error} />}

            {!isEdit && (
              <>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.fgSecondary }]}>City *</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.pillRow}
                  >
                    {cities.map((c) => {
                      const active = c.id === cityId;
                      return (
                        <Pressable
                          key={c.id}
                          onPress={() => {
                            setCityId(c.id);
                            if (c.neighborhoods[0]) {
                              setNeighborhood(c.neighborhoods[0]);
                            }
                          }}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: active ? colors.brand : colors.surfaceMuted,
                              borderColor: active ? colors.brand : colors.border,
                            },
                          ]}
                        >
                          <Text style={[styles.pillText, { color: active ? '#fff' : colors.fg }]}>
                            {c.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.fgSecondary }]}>Category *</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.pillRow}
                  >
                    {SHOP_CATEGORIES.map((cat) => {
                      const active = cat === category;
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setCategory(cat)}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: active ? colors.fg : colors.surfaceMuted,
                              borderColor: active ? colors.fg : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              { color: active ? colors.canvas : colors.fgSecondary },
                            ]}
                          >
                            {cat}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              </>
            )}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Shop Name *</Text>
              <TextInput
                testID="merchant-shop-name-input"
                value={name}
                onChangeText={setName}
                placeholder="e.g. Fresh Harvest Pantry"
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.input,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>

            {!isEdit && (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>
                  Neighborhood / Area *
                </Text>
                <TextInput
                  testID="merchant-shop-neighborhood-input"
                  value={neighborhood}
                  onChangeText={setNeighborhood}
                  placeholder="e.g. Indiranagar"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
            )}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Tagline</Text>
              <TextInput
                testID="merchant-shop-tagline-input"
                value={tagline}
                onChangeText={setTagline}
                placeholder="Short one-line store summary"
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.input,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Address *</Text>
              <TextInput
                testID="merchant-shop-address-input"
                value={address}
                onChangeText={setAddress}
                placeholder="Full street address for pickup"
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.input,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Opening Hours *</Text>
              <TextInput
                testID="merchant-shop-hours-input"
                value={openHours}
                onChangeText={setOpenHours}
                placeholder="8:00 AM – 9:00 PM"
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.input,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>

            <View style={styles.rowTwo}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Min Prep (mins) *</Text>
                <TextInput
                  testID="merchant-shop-prepmin-input"
                  value={prepMinutesMin}
                  onChangeText={setPrepMinutesMin}
                  keyboardType="number-pad"
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Max Prep (mins) *</Text>
                <TextInput
                  testID="merchant-shop-prepmax-input"
                  value={prepMinutesMax}
                  onChangeText={setPrepMinutesMax}
                  keyboardType="number-pad"
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>
                Pickup Instructions *
              </Text>
              <TextInput
                testID="merchant-shop-instructions-input"
                value={pickupInstructions}
                onChangeText={setPickupInstructions}
                multiline
                style={[
                  styles.input,
                  styles.textArea,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>
                Store Description (optional)
              </Text>
              <TextInput
                testID="merchant-shop-description-input"
                value={description}
                onChangeText={setDescription}
                multiline
                style={[
                  styles.input,
                  styles.textArea,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>
          </ScrollView>

          <View
            style={[
              styles.footer,
              {
                borderTopColor: colors.border,
                paddingBottom: Math.max(16, insets.bottom + 12),
              },
            ]}
          >
            <MerchantButton
              label="Cancel"
              variant="outline"
              onPress={onClose}
              disabled={saving}
              style={{ flex: 1 }}
            />
            <MerchantButton
              testID="merchant-shop-save-btn"
              label={saving ? 'Saving...' : isEdit ? 'Save Profile' : 'Create Shop'}
              loading={saving}
              onPress={() => void handleSave()}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 14,
    fontWeight: '800',
  },
  formBody: {
    padding: 18,
    gap: 12,
  },
  field: {
    gap: 5,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  pillRow: {
    gap: 8,
    paddingVertical: 2,
  },
  pill: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '500',
  },
  textArea: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
  },
});
