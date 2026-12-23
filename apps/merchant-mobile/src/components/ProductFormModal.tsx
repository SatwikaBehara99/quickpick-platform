import { ProductSummary } from '@quickpick/shared-types';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ValidatedProductPayload, validateProductEditorInput } from '../lib/format';
import { useMerchantTheme } from '../theme/ThemeProvider';
import { MerchantButton, MerchantErrorBanner } from './MerchantUI';

export function ProductFormModal({
  visible,
  product,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  product: ProductSummary | null;
  onClose: () => void;
  onSubmit: (payload: ValidatedProductPayload, editingProductId?: string) => Promise<void>;
}) {
  const { colors } = useMerchantTheme();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [priceRupees, setPriceRupees] = useState('');
  const [stockCount, setStockCount] = useState('10');
  const [unitLabel, setUnitLabel] = useState('1 unit');
  const [badge, setBadge] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (product) {
      setName(product.name);
      setCategory(product.category);
      setDescription(product.description ?? '');
      setPriceRupees(String(product.priceMinor / 100));
      setStockCount(String(product.stockCount));
      setUnitLabel(product.unitLabel);
      setBadge(product.badge ?? '');
      setImageUrl(product.imageUrl ?? '');
      setIsAvailable(product.isAvailable);
    } else {
      setName('');
      setCategory('Pastries');
      setDescription('');
      setPriceRupees('180');
      setStockCount('12');
      setUnitLabel('piece');
      setBadge('');
      setImageUrl('');
      setIsAvailable(true);
    }
  }, [product, visible]);

  const handleSave = async () => {
    const check = validateProductEditorInput({
      name,
      category,
      description,
      priceRupees,
      stockCount,
      unitLabel,
      badge,
      imageUrl,
      isAvailable,
    });

    if (!check.valid) {
      setError(check.error);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSubmit(check.payload, product?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <View
          testID="merchant-product-modal"
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.fg }]}>
              {product ? 'Edit Product' : 'Add New Product'}
            </Text>
            <Pressable
              testID="merchant-product-modal-close"
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Text style={[styles.closeText, { color: colors.fg }]}>✕</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.formBody} keyboardShouldPersistTaps="handled">
            {error && <MerchantErrorBanner message={error} />}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Product Name *</Text>
              <TextInput
                testID="merchant-product-name"
                value={name}
                onChangeText={setName}
                placeholder="e.g. Cardamom Brioche Bun"
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.input,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>

            <View style={styles.rowTwo}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Category *</Text>
                <TextInput
                  testID="merchant-product-category"
                  value={category}
                  onChangeText={setCategory}
                  placeholder="Pastries"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Unit of Measure</Text>
                <TextInput
                  testID="merchant-product-unit"
                  value={unitLabel}
                  onChangeText={setUnitLabel}
                  placeholder="piece"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
            </View>

            <View style={styles.rowTwo}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Unit Price (₹) *</Text>
                <TextInput
                  testID="merchant-product-price"
                  value={priceRupees}
                  onChangeText={setPriceRupees}
                  keyboardType="decimal-pad"
                  placeholder="20"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Stock Qty *</Text>
                <TextInput
                  testID="merchant-product-stock"
                  value={stockCount}
                  onChangeText={setStockCount}
                  keyboardType="number-pad"
                  placeholder="12"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.fgSecondary }]}>Description</Text>
              <TextInput
                testID="merchant-product-description"
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Freshly baked every morning..."
                placeholderTextColor={colors.fgMuted}
                style={[
                  styles.input,
                  styles.textArea,
                  { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                ]}
              />
            </View>

            <View style={styles.rowTwo}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Badge (optional)</Text>
                <TextInput
                  testID="merchant-product-badge"
                  value={badge}
                  onChangeText={setBadge}
                  placeholder="Fresh batch"
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.fgSecondary }]}>Image URL</Text>
                <TextInput
                  testID="merchant-product-image"
                  value={imageUrl}
                  onChangeText={setImageUrl}
                  autoCapitalize="none"
                  placeholder="https://..."
                  placeholderTextColor={colors.fgMuted}
                  style={[
                    styles.input,
                    { color: colors.fg, backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
                  ]}
                />
              </View>
            </View>

            <View
              style={[
                styles.switchRow,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchLabel, { color: colors.fg }]}>
                  Available for Pre-Order
                </Text>
                <Text style={[styles.switchSub, { color: colors.fgMuted }]}>
                  Visible to customers when shop is open
                </Text>
              </View>
              <Switch
                testID="merchant-product-available-switch"
                value={isAvailable}
                onValueChange={setIsAvailable}
                trackColor={{ false: colors.borderStrong, true: colors.brand }}
                thumbColor="#FFFFFF"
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
              style={{ flex: 1 }}
            />
            <MerchantButton
              testID="merchant-product-save"
              label={saving ? 'Saving...' : product ? 'Save Changes' : 'Add Product'}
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
    maxHeight: '90%',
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
    minHeight: 72,
    textAlignVertical: 'top',
  },
  switchRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 11,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
  },
});
