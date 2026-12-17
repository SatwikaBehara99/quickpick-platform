import { ShopSummary, SmartSearchResponse } from '@quickpick/shared-types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
  MobileEmptyState,
  MobileErrorBanner,
  MobileLoadingState,
} from '../../src/components/MobileUI';
import { ShopCard } from '../../src/components/ShopCard';
import { useMobileApp } from '../../src/context/MobileAppProvider';
import { fetchShops, smartSearchCatalog } from '../../src/lib/api';
import { formatPriceMinor, MOBILE_CATEGORIES } from '../../src/lib/format';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

type SortOption = 'distance' | 'prep' | 'rating';

export default function CustomerExploreScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const { colors } = useMobileTheme();
  const {
    selectedCity,
    activeCoordinates,
    activeSearchQuery,
    setActiveSearchQuery,
    recentSearches,
    addRecentSearch,
    selectPickupSlotById,
  } = useMobileApp();

  const [inputQuery, setInputQuery] = useState(params.q ?? activeSearchQuery ?? '');
  const [submittedQuery, setSubmittedQuery] = useState((params.q ?? activeSearchQuery ?? '').trim());
  const [selectedCategory, setSelectedCategory] = useState<string>(
    params.category && MOBILE_CATEGORIES.includes(params.category as (typeof MOBILE_CATEGORIES)[number])
      ? params.category
      : 'All',
  );
  const [openOnly, setOpenOnly] = useState(false);
  const [allCities, setAllCities] = useState(false);
  const [selectedRadiusKm, setSelectedRadiusKm] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('distance');

  const [smartResult, setSmartResult] = useState<SmartSearchResponse | null>(null);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.q !== undefined) {
      setInputQuery(params.q);
      setSubmittedQuery(params.q.trim());
    }
    if (
      params.category &&
      MOBILE_CATEGORIES.includes(params.category as (typeof MOBILE_CATEGORIES)[number])
    ) {
      setSelectedCategory(params.category);
    }
  }, [params.category, params.q]);

  const executeDiscovery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (submittedQuery) {
        const res = await smartSearchCatalog({
          query: submittedQuery,
          cityId: allCities ? undefined : selectedCity?.id,
          category: selectedCategory !== 'All' ? selectedCategory : undefined,
          openOnly: openOnly ? true : undefined,
          lat: activeCoordinates?.latitude,
          lng: activeCoordinates?.longitude,
          radiusKm: allCities ? undefined : (selectedRadiusKm ?? undefined),
          allCities: allCities ? true : undefined,
        });
        setSmartResult(res);
        setShops(res.shops.map((m) => m.shop));
        if (res.intent.pickupSlotId) {
          selectPickupSlotById(res.intent.pickupSlotId);
        }
        return;
      }

      setSmartResult(null);
      const list = await fetchShops({
        cityId: allCities ? undefined : selectedCity?.id,
        category: selectedCategory,
        isOpen: openOnly ? true : undefined,
        lat: activeCoordinates?.latitude,
        lng: activeCoordinates?.longitude,
        sort: sortBy,
      });
      const radiusFiltered =
        !allCities && selectedRadiusKm !== null
          ? list.filter(
              (shop) => shop.distanceKm === undefined || shop.distanceKm <= selectedRadiusKm,
            )
          : list;
      setShops(radiusFiltered);
    } catch (err) {
      // Resilient fallback if AI search request itself fails over network
      if (submittedQuery) {
        try {
          const fallbackList = await fetchShops({
            cityId: allCities ? undefined : selectedCity?.id,
            category: selectedCategory,
            search: submittedQuery,
            isOpen: openOnly ? true : undefined,
            lat: activeCoordinates?.latitude,
            lng: activeCoordinates?.longitude,
            sort: sortBy,
          });
          setSmartResult({
            query: submittedQuery,
            source: 'fallback',
            aiAvailable: false,
            notice: 'Smart AI endpoint unavailable — showing deterministic keyword results.',
            model: null,
            intent: {
              rawQuery: submittedQuery,
              productQuery: submittedQuery,
              keywords: submittedQuery.toLowerCase().split(/\s+/).filter(Boolean),
              quantity: null,
              unit: null,
              category: selectedCategory !== 'All' ? selectedCategory : null,
              cityId: selectedCity?.id ?? null,
              cityName: selectedCity?.name ?? null,
              locationPreference: null,
              pickupPreference: null,
              pickupSlotId: null,
              openOnly,
              confidence: 0.6,
              needsClarification: false,
              clarificationPrompt: null,
            },
            shops: fallbackList.map((shop) => ({
              shop,
              relevanceScore: 50,
              matchedProducts: [],
              matchReasons: ['Keyword fallback'],
            })),
            products: [],
            totalMatchedShops: fallbackList.length,
            totalMatchedProducts: 0,
          });
          setShops(fallbackList);
          return;
        } catch {
          // continue to error state
        }
      }
      setError(err instanceof Error ? err.message : 'Unable to search nearby shops.');
    } finally {
      setLoading(false);
    }
  }, [
    activeCoordinates?.latitude,
    activeCoordinates?.longitude,
    allCities,
    openOnly,
    selectedRadiusKm,
    selectPickupSlotById,
    selectedCategory,
    selectedCity?.id,
    selectedCity?.name,
    sortBy,
    submittedQuery,
  ]);

  useEffect(() => {
    void executeDiscovery();
  }, [executeDiscovery]);

  const handleSubmit = (text = inputQuery) => {
    const trimmed = text.trim();
    if (!trimmed) {
      resetFilters();
      return;
    }
    addRecentSearch(trimmed);
    setActiveSearchQuery(trimmed);
    setSubmittedQuery(trimmed);
  };

  const resetFilters = () => {
    setInputQuery('');
    setSubmittedQuery('');
    setActiveSearchQuery('');
    setSelectedCategory('All');
    setOpenOnly(false);
    setAllCities(false);
    setSelectedRadiusKm(null);
    setSmartResult(null);
  };

  const displayedShops = useMemo(() => {
    if (!smartResult) {
      return shops.map((shop) => ({
        shop,
        matchedNames: [] as string[],
        bundleMatchLabel: undefined as string | undefined,
      }));
    }
    const items = [...smartResult.shops];
    if (sortBy === 'rating') items.sort((a, b) => b.shop.rating - a.shop.rating);
    if (sortBy === 'prep') items.sort((a, b) => a.shop.prepMinutesMin - b.shop.prepMinutesMin);
    return items.map((m) => {
      const requestedCount = smartResult.intent.requestedItems?.length ?? 0;
      const bundleMatchLabel =
        requestedCount >= 2 && (m.matchedItemTerms?.length ?? 0) >= 2
          ? `All ${m.matchedItemTerms!.length}/${requestedCount} requested items matched`
          : undefined;
      return {
        shop: m.shop,
        matchedNames: m.matchedProducts.map((p) => p.name),
        bundleMatchLabel,
      };
    });
  }, [shops, smartResult, sortBy]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader title="Smart Search & Shops" />

      <ScrollView contentContainerStyle={styles.content}>
        <MobileCard style={styles.searchCard}>
          <TextInput
            testID="mobile-explore-search-input"
            value={inputQuery}
            onChangeText={(val) => {
              setInputQuery(val);
              if (!val.trim()) {
                setSubmittedQuery('');
                setSmartResult(null);
              }
            }}
            onSubmitEditing={() => handleSubmit(inputQuery)}
            placeholder="Search items, quantities, or shops..."
            placeholderTextColor={colors.fgMuted}
            returnKeyType="search"
            style={[
              styles.input,
              {
                color: colors.fg,
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.borderStrong,
              },
            ]}
          />
          <View style={styles.searchActionRow}>
            <MobileButton
              testID="mobile-explore-search-submit"
              label={loading && submittedQuery ? 'Searching...' : 'Search'}
              loading={loading && Boolean(submittedQuery)}
              onPress={() => handleSubmit(inputQuery)}
              style={{ flex: 1 }}
            />
            {(submittedQuery || selectedCategory !== 'All' || openOnly || allCities || selectedRadiusKm !== null) && (
              <MobileButton
                testID="mobile-explore-clear"
                label="Clear"
                variant="outline"
                onPress={resetFilters}
              />
            )}
          </View>

          {recentSearches.length > 0 && !submittedQuery && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {recentSearches.map((recent) => (
                <Pressable
                  key={recent}
                  onPress={() => {
                    setInputQuery(recent);
                    handleSubmit(recent);
                  }}
                  style={[styles.filterPill, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
                >
                  <Text style={[styles.filterText, { color: colors.fgSecondary }]}>{recent}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </MobileCard>

        {/* Extracted Gemini AI or Deterministic Fallback Intent */}
        {smartResult && (
          <MobileCard
            testID="mobile-ai-intent-card"
            style={{
              backgroundColor: colors.brandSoft,
              borderColor: `${colors.brand}45`,
              gap: 8,
            }}
          >
            <View style={styles.intentBadges}>
              <MobileBadge
                label={
                  smartResult.source === 'gemini'
                    ? `Gemini${smartResult.model ? ` · ${smartResult.model}` : ''}`
                    : 'Deterministic Fallback'
                }
                tone={smartResult.source === 'gemini' ? 'success' : 'neutral'}
              />
              {smartResult.intent.productQuery ? (
                <MobileBadge label={`Item: ${smartResult.intent.productQuery}`} tone="brand" />
              ) : null}
              {smartResult.intent.quantity !== null ? (
                <MobileBadge
                  label={`Qty: ${smartResult.intent.quantity}${smartResult.intent.unit ? ` ${smartResult.intent.unit}` : ''}`}
                  tone="brand"
                />
              ) : null}
              {smartResult.intent.category ? (
                <MobileBadge label={`Category: ${smartResult.intent.category}`} tone="brand" />
              ) : null}
              {smartResult.intent.requestedItems && smartResult.intent.requestedItems.length > 1 ? (
                <MobileBadge
                  label={`Same-shop bundle: ${smartResult.intent.requestedItems.join(' + ')}`}
                  tone="brand"
                />
              ) : null}
              {smartResult.intent.radiusKm !== undefined && smartResult.intent.radiusKm !== null ? (
                <MobileBadge
                  label={`Radius: Within ${smartResult.intent.radiusKm} km`}
                  tone="neutral"
                />
              ) : null}
              {smartResult.intent.locationPreference ? (
                <MobileBadge label={`Location: ${smartResult.intent.locationPreference}`} tone="neutral" />
              ) : null}
              {smartResult.intent.pickupPreference ? (
                <MobileBadge label={`Pickup: ${smartResult.intent.pickupPreference}`} tone="success" />
              ) : null}
              <MobileBadge
                label={`Confidence: ${Math.round(smartResult.intent.confidence * 100)}%`}
                tone="neutral"
              />
            </View>

            {!smartResult.aiAvailable && smartResult.notice && (
              <View
                testID="mobile-ai-fallback-notice"
                style={[styles.noticeBox, { backgroundColor: colors.warningBg, borderColor: `${colors.warningFg}45` }]}
              >
                <Text style={[styles.noticeText, { color: colors.warningFg }]}>
                  {smartResult.notice}
                </Text>
              </View>
            )}

            {smartResult.intent.needsClarification && smartResult.intent.clarificationPrompt && (
              <View
                testID="mobile-ai-clarification"
                style={[styles.noticeBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.noticeText, { color: colors.fgSecondary }]}>
                  {smartResult.intent.clarificationPrompt}
                </Text>
              </View>
            )}
          </MobileCard>
        )}

        {/* Categories & Toggles */}
        <View style={{ gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {MOBILE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? colors.fg : colors.surface,
                      borderColor: active ? colors.fg : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.filterText, { color: active ? colors.canvas : colors.fgSecondary }]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Pressable
              onPress={() => setOpenOnly((v) => !v)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: openOnly ? colors.brandSoft : colors.surface,
                  borderColor: openOnly ? colors.brand : colors.border,
                },
              ]}
            >
              <Text style={[styles.filterText, { color: openOnly ? colors.brandSoftFg : colors.fgSecondary }]}>
                {openOnly ? '✓ Open Now' : 'Open Now'}
              </Text>
            </Pressable>

            <Pressable
              testID="mobile-toggle-all-cities"
              onPress={() => {
                setAllCities((v) => {
                  const next = !v;
                  if (next) setSelectedRadiusKm(null);
                  return next;
                });
              }}
              style={[
                styles.filterPill,
                {
                  backgroundColor: allCities ? colors.brandSoft : colors.surface,
                  borderColor: allCities ? colors.brand : colors.border,
                },
              ]}
            >
              <Text style={[styles.filterText, { color: allCities ? colors.brandSoftFg : colors.fgSecondary }]}>
                {allCities ? '✓ All Cities' : 'All Cities'}
              </Text>
            </Pressable>

            {[1, 3, 5, 10].map((km) => {
              const active = !allCities && selectedRadiusKm === km;
              return (
                <Pressable
                  key={`radius-${km}`}
                  testID={`mobile-radius-${km}`}
                  onPress={() => {
                    setAllCities(false);
                    setSelectedRadiusKm((prev) => (prev === km ? null : km));
                  }}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? colors.brandSoft : colors.surface,
                      borderColor: active ? colors.brand : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      { color: active ? colors.brandSoftFg : colors.fgSecondary },
                    ]}
                  >
                    {active ? `✓ ${km} km` : `Within ${km} km`}
                  </Text>
                </Pressable>
              );
            })}

            {(['distance', 'prep', 'rating'] as SortOption[]).map((opt) => (
              <Pressable
                key={opt}
                onPress={() => setSortBy(opt)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: sortBy === opt ? colors.brandSoft : colors.surface,
                    borderColor: sortBy === opt ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text style={[styles.filterText, { color: sortBy === opt ? colors.brandSoftFg : colors.fgSecondary }]}>
                  Sort: {opt === 'distance' ? 'Nearest' : opt === 'prep' ? 'Fastest' : 'Rating'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Matched Products */}
        {!loading && !error && smartResult && smartResult.products.length > 0 && (
          <View testID="mobile-matched-products" style={{ gap: 8 }}>
            <Text style={[styles.sectionTitle, { color: colors.fg }]}>
              Matched Products ({smartResult.products.length})
            </Text>
            {smartResult.products.slice(0, 6).map((item) => (
              <MobileCard key={item.product.id} style={styles.productMatchCard}>
                <View style={styles.productTop}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.productName, { color: colors.fg }]}>
                      {item.product.name}
                    </Text>
                    <Text style={[styles.productShop, { color: colors.fgMuted }]}>
                      {item.shopName} · {item.product.unitLabel}
                    </Text>
                    <Text style={[styles.productReason, { color: colors.brandSoftFg }]}>
                      {item.matchReason}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={[styles.productPrice, { color: colors.fg }]}>
                      {formatPriceMinor(item.product.priceMinor, item.product.currency)}
                    </Text>
                    <MobileBadge
                      label={item.product.stockCount > 0 ? `${item.product.stockCount} left` : 'Out'}
                      tone={item.product.stockCount > 0 ? 'success' : 'danger'}
                    />
                  </View>
                </View>
                <MobileButton
                  label="Open Shop to Order →"
                  variant="outline"
                  onPress={() => router.push(`/(customer)/shop/${item.shopId}`)}
                />
              </MobileCard>
            ))}
          </View>
        )}

        {/* Shops Result List */}
        {loading ? (
          <MobileLoadingState label="Searching live shops..." />
        ) : error ? (
          <MobileErrorBanner message={error} onRetry={() => void executeDiscovery()} />
        ) : displayedShops.length === 0 ? (
          <MobileEmptyState
            testID="mobile-explore-empty"
            title="No matching nearby shops"
            description={
              smartResult?.intent.clarificationPrompt ??
              'Try clearing search filters or enabling All Cities.'
            }
            actionLabel="Browse all nearby shops"
            onAction={resetFilters}
          />
        ) : (
          <View style={{ gap: 12 }}>
            <Text style={[styles.sectionTitle, { color: colors.fg }]}>
              Shops ({displayedShops.length})
            </Text>
            {displayedShops.map(({ shop, matchedNames, bundleMatchLabel }) => (
              <ShopCard
                key={shop.id}
                shop={shop}
                highlightedProductNames={matchedNames}
                bundleMatchLabel={bundleMatchLabel}
                onPress={() => router.push(`/(customer)/shop/${shop.id}`)}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  searchCard: { padding: 12, gap: 10 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  searchActionRow: { flexDirection: 'row', gap: 8 },
  chips: { gap: 8, paddingVertical: 2 },
  filterPill: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  filterText: { fontSize: 12, fontWeight: '700' },
  intentBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  noticeBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  noticeText: { fontSize: 12, fontWeight: '600', lineHeight: 17 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  productMatchCard: { gap: 10 },
  productTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  productName: { fontSize: 15, fontWeight: '800' },
  productShop: { fontSize: 12 },
  productReason: { fontSize: 11, fontWeight: '600' },
  productPrice: { fontSize: 15, fontWeight: '800' },
});
