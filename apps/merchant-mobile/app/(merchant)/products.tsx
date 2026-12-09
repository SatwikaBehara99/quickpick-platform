import { ProductModerationStatus, ProductSummary } from '@quickpick/shared-types';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MerchantHeader } from '../../src/components/MerchantHeader';
import {
  MerchantBadge,
  MerchantButton,
  MerchantCard,
  MerchantEmptyState,
  MerchantErrorBanner,
  MerchantLoadingState,
} from '../../src/components/MerchantUI';
import { ProductFormModal } from '../../src/components/ProductFormModal';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import {
  formatPriceMinor,
  PRODUCT_MODERATION_META,
  ValidatedProductPayload,
} from '../../src/lib/format';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

export default function MerchantProductsScreen() {
  const { colors } = useMerchantTheme();
  const {
    activeShop,
    dataLoading,
    refreshing,
    dataError,
    refreshDashboard,
    saveProduct,
    toggleProductAvailability,
  } = useMerchantApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [editorVisible, setEditorVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductSummary | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const products = useMemo(() => activeShop?.products ?? [], [activeShop?.products]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['All', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, products, searchQuery]);

  const handleToggleAvailability = async (product: ProductSummary) => {
    setError(null);
    setFeedback(null);
    setBusyProductId(product.id);
    try {
      const updated = await toggleProductAvailability(product);
      setFeedback(
        `${updated.name} is now ${updated.isAvailable ? 'available' : 'hidden from catalog'}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleSaveModal = async (
    payload: ValidatedProductPayload,
    editingProductId?: string,
  ) => {
    setError(null);
    const saved = await saveProduct(payload, editingProductId);
    setFeedback(
      editingProductId
        ? `Updated ${saved.name} cleanly.`
        : `Added ${saved.name} to catalog.`,
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <MerchantHeader
        title="Products & Stock"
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
        <View style={styles.topRow}>
          <TextInput
            testID="merchant-products-search"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search products..."
            placeholderTextColor={colors.fgMuted}
            style={[
              styles.searchInput,
              {
                color: colors.fg,
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}
          />
          <MerchantButton
            testID="merchant-add-product-btn"
            label="+ Add Product"
            onPress={() => {
              setEditingProduct(null);
              setEditorVisible(true);
            }}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {categories.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategoryFilter(cat)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.fg : colors.surface,
                    borderColor: active ? colors.fg : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.canvas : colors.fgSecondary },
                  ]}
                >
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error && <MerchantErrorBanner message={error} />}
        {feedback && (
          <View
            testID="merchant-product-feedback"
            style={[
              styles.feedbackBar,
              { backgroundColor: colors.successBg, borderColor: `${colors.brand}45` },
            ]}
          >
            <Text style={[styles.feedbackText, { color: colors.successFg }]}>{feedback}</Text>
          </View>
        )}

        {dataLoading && !activeShop ? (
          <MerchantLoadingState label="Loading inventory..." />
        ) : dataError && !activeShop ? (
          <MerchantErrorBanner message={dataError} onRetry={() => void refreshDashboard(false)} />
        ) : filteredProducts.length === 0 ? (
          <MerchantEmptyState
            testID="merchant-products-empty"
            title="No products match"
            description="Add a new item or clear the current filter to manage your store inventory."
            actionLabel="Add Product"
            onAction={() => {
              setEditingProduct(null);
              setEditorVisible(true);
            }}
          />
        ) : (
          filteredProducts.map((product) => {
            const modMeta = product.moderationStatus
              ? PRODUCT_MODERATION_META[product.moderationStatus]
              : null;
            return (
              <MerchantCard
                key={product.id}
                testID={`merchant-product-card-${product.id}`}
                style={{ gap: 10 }}
              >
                <View style={styles.badgeRow}>
                  <MerchantBadge label={product.category} tone="neutral" />
                  <MerchantBadge
                    label={product.isAvailable ? 'Enabled' : 'Disabled'}
                    tone={product.isAvailable ? 'success' : 'danger'}
                  />
                  <MerchantBadge
                    label={`${product.stockCount} in stock`}
                    tone={product.stockCount > 0 ? 'brand' : 'warning'}
                  />
                  {modMeta && product.moderationStatus !== ProductModerationStatus.APPROVED && (
                    <MerchantBadge label={modMeta.label} tone={modMeta.tone} />
                  )}
                </View>

                <Text style={[styles.productName, { color: colors.fg }]}>{product.name}</Text>
                {product.description ? (
                  <Text style={[styles.productDesc, { color: colors.fgSecondary }]}>
                    {product.description}
                  </Text>
                ) : null}

                <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                  <View>
                    <Text style={[styles.priceText, { color: colors.fg }]}>
                      {formatPriceMinor(product.priceMinor, product.currency)}
                    </Text>
                    <Text style={[styles.unitText, { color: colors.fgMuted }]}>
                      {product.unitLabel}
                    </Text>
                  </View>

                  <View style={styles.cardActions}>
                    <MerchantButton
                      testID={`merchant-toggle-product-${product.id}`}
                      label={product.isAvailable ? 'Disable' : 'Enable'}
                      variant="outline"
                      size="sm"
                      loading={busyProductId === product.id}
                      onPress={() => void handleToggleAvailability(product)}
                    />
                    <MerchantButton
                      testID={`merchant-edit-product-${product.id}`}
                      label="Edit"
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        setEditingProduct(product);
                        setEditorVisible(true);
                      }}
                    />
                  </View>
                </View>
              </MerchantCard>
            );
          })
        )}
      </ScrollView>

      <ProductFormModal
        visible={editorVisible}
        product={editingProduct}
        onClose={() => setEditorVisible(false)}
        onSubmit={handleSaveModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  topRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  chipRow: { gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7 },
  chipText: { fontSize: 12, fontWeight: '700' },
  feedbackBar: { borderWidth: 1, borderRadius: 12, padding: 12 },
  feedbackText: { fontSize: 13, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  productName: { fontSize: 16, fontWeight: '800' },
  productDesc: { fontSize: 13, lineHeight: 18 },
  cardFooter: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceText: { fontSize: 17, fontWeight: '900' },
  unitText: { fontSize: 12 },
  cardActions: { flexDirection: 'row', gap: 8 },
});
