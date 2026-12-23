import { Ionicons } from '@expo/vector-icons';
import { ProductSummary, ShopSummary } from '@quickpick/shared-types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '../../../src/components/AppHeader';
import {
  MobileBadge,
  MobileButton,
  MobileCard,
  MobileEmptyState,
  MobileErrorBanner,
  MobileLoadingState,
} from '../../../src/components/MobileUI';
import { useMobileApp } from '../../../src/context/MobileAppProvider';
import { fetchShopById } from '../../../src/lib/api';
import { formatPriceMinor } from '../../../src/lib/format';
import { useMobileTheme } from '../../../src/theme/ThemeProvider';

export default function MobileShopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useMobileTheme();
  const {
    activeCoordinates,
    cartItems,
    cartCount,
    cartSubtotalMinor,
    cartFeedback,
    clearCartFeedback,
    shopConflict,
    confirmSwitchShop,
    dismissShopConflict,
    addToCart,
    addCustomItemToCart,
    updateItemQuantity,
  } = useMobileApp();

  const [shop, setShop] = useState<ShopSummary | null>(null);
  const [customReqText, setCustomReqText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [productQuery, setProductQuery] = useState('');
  const [productCategory, setProductCategory] = useState('All');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const loadShop = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchShopById(id, {
        lat: activeCoordinates?.latitude,
        lng: activeCoordinates?.longitude,
      });
      setShop(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shop details.');
    } finally {
      setLoading(false);
    }
  }, [activeCoordinates?.latitude, activeCoordinates?.longitude, id]);

  useEffect(() => {
    clearCartFeedback();
    void loadShop();
  }, [clearCartFeedback, loadShop]);

  const categories = useMemo(() => {
    const cats = new Set<string>();
    for (const p of shop?.products ?? []) cats.add(p.category);
    return ['All', ...Array.from(cats)];
  }, [shop?.products]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return (shop?.products ?? []).filter((p) => {
      if (productCategory !== 'All' && p.category !== productCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [productCategory, productQuery, shop?.products]);

  const quantityInCart = (productId: string) =>
    cartItems.find((item) => item.product.id === productId)?.quantity ?? 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title={shop?.name ?? 'Shop Details'} showBack />

      {loading ? (
        <MobileLoadingState label="Loading storefront catalog..." />
      ) : error || !shop ? (
        <View style={{ padding: 16 }}>
          <MobileErrorBanner
            message={error ?? 'Shop not found.'}
            onRetry={() => void loadShop()}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: (cartCount > 0 ? 110 : 32) + insets.bottom },
          ]}
        >
          {/* Shop Overview */}
          <MobileCard style={styles.heroCard}>
            <View style={styles.badgeRow}>
              <MobileBadge label={shop.category} tone="neutral" />
              <MobileBadge
                label={shop.isOpen ? 'Open for Pickup' : 'Currently Closed'}
                tone={shop.isOpen ? 'success' : 'danger'}
              />
              <MobileBadge
                label={`★ ${shop.rating.toFixed(1)} (${shop.reviewCount})`}
                tone="brand"
              />
            </View>
            <Text style={[styles.shopTitle, { color: colors.fg }]}>{shop.name}</Text>
            <Text style={[styles.shopTagline, { color: colors.fgSecondary }]}>{shop.tagline}</Text>
            {shop.description ? (
              <Text style={[styles.shopDesc, { color: colors.fgMuted }]}>{shop.description}</Text>
            ) : null}

            <View style={[styles.infoBox, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
              <Text style={[styles.infoLabel, { color: colors.fgMuted }]}>Address & Hours</Text>
              <Text style={[styles.infoValue, { color: colors.fg }]}>{shop.address}</Text>
              <Text style={[styles.infoSub, { color: colors.fgSecondary }]}>
                {shop.openHours} · Prep {shop.prepMinutesMin}–{shop.prepMinutesMax} mins
                {shop.distanceKm !== undefined ? ` · ${shop.distanceKm.toFixed(1)} km away` : ''}
              </Text>
            </View>

            <View style={[styles.infoBox, { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}35` }]}>
              <Text style={[styles.infoLabel, { color: colors.brandSoftFg }]}>Pickup Window Instructions</Text>
              <Text style={[styles.infoSub, { color: colors.fg }]}>{shop.pickupInstructions}</Text>
            </View>
          </MobileCard>

          {cartFeedback && (
            <View
              testID="mobile-cart-feedback"
              style={[styles.feedbackBar, { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}40` }]}
            >
              <Text style={[styles.feedbackText, { color: colors.brandSoftFg }]}>{cartFeedback}</Text>
            </View>
          )}

          {/* Shop Conflict Inline Prompt */}
          {shopConflict && (
            <MobileCard
              testID="mobile-shop-conflict"
              style={{ borderColor: colors.warningFg, backgroundColor: colors.warningBg, gap: 10 }}
            >
              <Text style={[styles.conflictTitle, { color: colors.warningFg }]}>
                Replace existing cart?
              </Text>
              <Text style={[styles.conflictBody, { color: colors.fg }]}>
                Your cart already contains items from {shopConflict.existingShopName}. Switch to{' '}
                {shopConflict.incomingShop.name} instead?
              </Text>
              <View style={styles.conflictBtns}>
                <MobileButton
                  label="Keep Existing"
                  variant="outline"
                  onPress={dismissShopConflict}
                  style={{ flex: 1 }}
                />
                <MobileButton
                  label="Switch Shop"
                  onPress={confirmSwitchShop}
                  style={{ flex: 1 }}
                />
              </View>
            </MobileCard>
          )}

          {/* Catalog Filter */}
          <MobileCard style={styles.filterCard}>
            <TextInput
              testID="mobile-catalog-search"
              value={productQuery}
              onChangeText={setProductQuery}
              placeholder="Search items in this shop..."
              placeholderTextColor={colors.fgMuted}
              style={[
                styles.filterInput,
                {
                  color: colors.fg,
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.borderStrong,
                },
              ]}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {categories.map((cat) => {
                const active = productCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setProductCategory(cat)}
                    style={[
                      styles.catPill,
                      {
                        backgroundColor: active ? colors.fg : colors.surfaceMuted,
                        borderColor: active ? colors.fg : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.catText, { color: active ? colors.canvas : colors.fgSecondary }]}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </MobileCard>

          {/* Product Catalog */}
          <View style={{ gap: 12 }}>
            <Text style={[styles.catalogHeading, { color: colors.fg }]}>
              Available Products ({filteredProducts.length})
            </Text>

            {filteredProducts.length === 0 ? (
              <MobileEmptyState
                title="No matching catalog items"
                description="Try clearing the item search filter or choosing All categories."
                actionLabel="Reset Filter"
                onAction={() => {
                  setProductQuery('');
                  setProductCategory('All');
                }}
              />
            ) : (
              filteredProducts.map((product: ProductSummary) => {
                const inStock = product.isAvailable && product.stockCount > 0;
                const qty = quantityInCart(product.id);
                const showProductImage = Boolean(product.imageUrl) && !failedImages[product.id];
                return (
                  <MobileCard key={product.id} testID={`mobile-product-${product.id}`} style={styles.productCard}>
                    <View style={styles.productTopRow}>
                      {showProductImage ? (
                        <Image
                          testID={`mobile-product-image-${product.id}`}
                          source={{ uri: product.imageUrl! }}
                          accessibilityLabel={product.name}
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          style={[
                            styles.productThumb,
                            { borderColor: colors.border, backgroundColor: colors.surfaceMuted },
                          ]}
                        />
                      ) : (
                        <View
                          testID={`mobile-product-fallback-${product.id}`}
                          style={[
                            styles.productThumbFallback,
                            { borderColor: colors.border, backgroundColor: colors.surfaceMuted },
                          ]}
                        >
                          <Ionicons name="basket-outline" size={24} color={colors.fgMuted} />
                        </View>
                      )}

                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={styles.badgeRow}>
                          <MobileBadge label={product.category} tone="neutral" />
                          <MobileBadge
                            label={
                              !product.isAvailable
                                ? 'Unavailable'
                                : product.stockCount <= 0
                                  ? 'Out of Stock'
                                  : `${product.stockCount} in stock`
                            }
                            tone={inStock ? 'success' : 'danger'}
                          />
                          {product.badge ? <MobileBadge label={product.badge} tone="brand" /> : null}
                        </View>

                        <Text style={[styles.productName, { color: colors.fg }]}>{product.name}</Text>
                        {product.description ? (
                          <Text style={[styles.productDesc, { color: colors.fgSecondary }]}>
                            {product.description}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={[styles.productFooter, { borderTopColor: colors.border }]}>
                      <View>
                        <Text style={[styles.priceText, { color: colors.fg }]}>
                          {formatPriceMinor(product.priceMinor, product.currency)}
                        </Text>
                        <Text style={[styles.unitText, { color: colors.fgMuted }]}>
                          {product.unitLabel}
                        </Text>
                      </View>

                      {qty > 0 ? (
                        <View style={styles.stepper}>
                          <Pressable
                            testID={`mobile-dec-${product.id}`}
                            onPress={() => updateItemQuantity(product.id, -1)}
                            style={[styles.stepBtn, { borderColor: colors.borderStrong, backgroundColor: colors.surfaceMuted }]}
                          >
                            <Text style={[styles.stepLabel, { color: colors.fg }]}>−</Text>
                          </Pressable>
                          <Text testID={`mobile-qty-${product.id}`} style={[styles.qtyNum, { color: colors.fg }]}>
                            {qty}
                          </Text>
                          <Pressable
                            testID={`mobile-inc-${product.id}`}
                            disabled={qty >= product.stockCount}
                            onPress={() => updateItemQuantity(product.id, 1)}
                            style={[
                              styles.stepBtn,
                              {
                                borderColor: colors.borderStrong,
                                backgroundColor: colors.surfaceMuted,
                                opacity: qty >= product.stockCount ? 0.45 : 1,
                              },
                            ]}
                          >
                            <Text style={[styles.stepLabel, { color: colors.fg }]}>+</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <MobileButton
                          testID={`mobile-add-product-${product.id}`}
                          label={!shop.isOpen ? 'Closed' : inStock ? '+ Add' : 'Unavailable'}
                          disabled={!shop.isOpen || !inStock}
                          onPress={() => addToCart(product, shop)}
                        />
                      )}
                    </View>
                  </MobileCard>
                );
              })
            )}
          </View>

          {/* Unmatched Free-Text Custom Request */}
          <MobileCard style={{ gap: 8 }}>
            <Text style={[styles.catalogHeading, { color: colors.fg }]}>
              Need something not in the catalog?
            </Text>
            <Text style={{ color: colors.fgMuted, fontSize: 12 }}>
              Add a free-text item request. The merchant will confirm availability & price quote.
            </Text>
            <TextInput
              testID="mobile-shop-custom-input"
              value={customReqText}
              onChangeText={setCustomReqText}
              placeholder="e.g. 1 Open Notebook Packet"
              placeholderTextColor={colors.fgMuted}
              style={[
                styles.filterInput,
                {
                  color: colors.fg,
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.borderStrong,
                },
              ]}
            />
            <MobileButton
              testID="mobile-shop-custom-btn"
              label="+ Add Custom Request to Cart"
              disabled={!customReqText.trim() || !shop.isOpen}
              onPress={() => {
                addCustomItemToCart(shop, customReqText.trim(), 1);
                setCustomReqText('');
              }}
            />
          </MobileCard>
        </ScrollView>
      )}

      {cartCount > 0 && (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: Math.max(12, insets.bottom + 8),
            },
          ]}
        >
          <View>
            <Text style={[styles.barTitle, { color: colors.fg }]}>
              {cartCount} item{cartCount === 1 ? '' : 's'} · {formatPriceMinor(cartSubtotalMinor)}
            </Text>
            <Text style={[styles.barSub, { color: colors.fgMuted }]}>Pay at pickup · Zero fees</Text>
          </View>
          <MobileButton
            testID="mobile-view-cart-btn"
            label="View Cart →"
            onPress={() => router.push('/(customer)/cart')}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 100, gap: 14 },
  heroCard: { gap: 8 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  shopTitle: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  shopTagline: { fontSize: 14, fontWeight: '600' },
  shopDesc: { fontSize: 13, lineHeight: 19 },
  infoBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 3, marginTop: 4 },
  infoLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  infoValue: { fontSize: 13, fontWeight: '700' },
  infoSub: { fontSize: 12, lineHeight: 17 },
  feedbackBar: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  feedbackText: { fontSize: 13, fontWeight: '700' },
  conflictTitle: { fontSize: 15, fontWeight: '800' },
  conflictBody: { fontSize: 13, lineHeight: 18 },
  conflictBtns: { flexDirection: 'row', gap: 10 },
  filterCard: { padding: 12, gap: 10 },
  filterInput: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chips: { gap: 8 },
  catPill: {
    minHeight: 32,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  catText: { fontSize: 12, fontWeight: '700' },
  catalogHeading: { fontSize: 17, fontWeight: '800' },
  productCard: { gap: 8 },
  productTopRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  productThumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
    borderWidth: 1,
    resizeMode: 'cover',
  },
  productThumbFallback: {
    width: 68,
    height: 68,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productName: { fontSize: 16, fontWeight: '800' },
  productDesc: { fontSize: 13, lineHeight: 18 },
  productFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 4,
  },
  priceText: { fontSize: 16, fontWeight: '800' },
  unitText: { fontSize: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontSize: 18, fontWeight: '700' },
  qtyNum: { fontSize: 15, fontWeight: '800', minWidth: 20, textAlign: 'center' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  barTitle: { fontSize: 14, fontWeight: '800' },
  barSub: { fontSize: 11 },
});
