import { CatalogSuggestionItem, ShopSummary } from '@quickpick/shared-types';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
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
import { fetchProductSuggestions, fetchShops } from '../../src/lib/api';
import {
  formatPriceMinor,
  MOBILE_CATEGORIES,
  MOBILE_EXAMPLE_QUERIES,
} from '../../src/lib/format';
import { useMobileTheme } from '../../src/theme/ThemeProvider';

export default function CustomerHomeScreen() {
  const router = useRouter();
  const { colors } = useMobileTheme();
  const {
    cities,
    selectedCity,
    selectCityById,
    activeCoordinates,
    geoStatus,
    geoMessage,
    requestDeviceLocation,
    setActiveSearchQuery,
    addRecentSearch,
    shoppingList,
  } = useMobileApp();

  const [queryInput, setQueryInput] = useState('');
  const [liveSuggestions, setLiveSuggestions] = useState<CatalogSuggestionItem[]>([]);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = queryInput.trim();
    if (q.length < 2) {
      setLiveSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      fetchProductSuggestions({
        q,
        cityId: selectedCity?.id,
        lat: activeCoordinates?.latitude,
        lng: activeCoordinates?.longitude,
      })
        .then((res) => setLiveSuggestions(res))
        .catch(() => setLiveSuggestions([]));
    }, 220);
    return () => clearTimeout(timer);
  }, [activeCoordinates?.latitude, activeCoordinates?.longitude, queryInput, selectedCity?.id]);

  const loadNearby = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const list = await fetchShops({
          cityId: selectedCity?.id,
          lat: activeCoordinates?.latitude,
          lng: activeCoordinates?.longitude,
          sort: 'distance',
        });
        setShops(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not fetch nearby shops.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeCoordinates?.latitude, activeCoordinates?.longitude, selectedCity?.id],
  );

  useEffect(() => {
    void loadNearby(false);
  }, [loadNearby]);

  const submitSmartSearch = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    addRecentSearch(trimmed);
    setActiveSearchQuery(trimmed);
    router.push({
      pathname: '/(customer)/explore',
      params: { q: trimmed },
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <AppHeader />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadNearby(true)}
            tintColor={colors.brand}
          />
        }
      >
        {/* Search-First Hero */}
        <View style={styles.heroBlock}>
          <MobileBadge label="Gemini AI Discovery · Pay at Pickup" tone="brand" />
          <Text testID="mobile-home-headline" style={[styles.headline, { color: colors.fg }]}>
            What are you looking for today?
          </Text>
          <Text style={[styles.subheadline, { color: colors.fgSecondary }]}>
            Tell us what you need. Discover nearby shops and order for express pickup.
          </Text>

          <MobileCard style={styles.searchCard}>
            <TextInput
              testID="mobile-home-search-input"
              accessibilityLabel="What are you looking for today?"
              value={queryInput}
              onChangeText={setQueryInput}
              onSubmitEditing={() => submitSmartSearch(queryInput)}
              placeholder="e.g. I want 2 sourdough loaves..."
              placeholderTextColor={colors.fgMuted}
              returnKeyType="search"
              style={[
                styles.searchInput,
                {
                  color: colors.fg,
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.borderStrong,
                },
              ]}
            />
            <MobileButton
              testID="mobile-home-search-submit"
              label="Search Shops with AI"
              onPress={() => submitSmartSearch(queryInput)}
            />
            {liveSuggestions.length > 0 && (
              <View
                testID="mobile-home-suggestions"
                style={[styles.sugBox, { borderTopColor: colors.border }]}
              >
                <Text style={[styles.sugTitle, { color: colors.fgMuted }]}>
                  LIVE CATALOG MATCHES
                </Text>
                {liveSuggestions.slice(0, 4).map((sug) => (
                  <Pressable
                    key={sug.product.id}
                    onPress={() => {
                      setQueryInput(sug.product.name);
                      submitSmartSearch(sug.product.name);
                    }}
                    style={[styles.sugItem, { borderTopColor: colors.border }]}
                  >
                    <Text style={{ color: colors.fg, fontSize: 13, fontWeight: '700', flex: 1 }}>
                      {sug.product.name} · {sug.shopName}
                    </Text>
                    <Text style={{ color: colors.brand, fontSize: 12, fontWeight: '800' }}>
                      {formatPriceMinor(sug.product.priceMinor, sug.product.currency)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </MobileCard>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipScroll}
          >
            {MOBILE_EXAMPLE_QUERIES.map((sample) => (
              <Pressable
                key={sample}
                onPress={() => {
                  setQueryInput(sample);
                  submitSmartSearch(sample);
                }}
                style={[
                  styles.sampleChip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.sampleChipText, { color: colors.fgSecondary }]}>{sample}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* City Selection & Device Location */}
        <MobileCard style={styles.locationCard}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.fg }]}>Pickup City & GPS</Text>
            <Pressable
              testID="mobile-gps-btn"
              onPress={() => void requestDeviceLocation()}
              style={[
                styles.gpsBtn,
                { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}40` },
              ]}
            >
              <Text style={[styles.gpsText, { color: colors.brandSoftFg }]}>
                {geoStatus === 'locating' ? 'Locating...' : 'Use My Location'}
              </Text>
            </Pressable>
          </View>

          {geoMessage && (
            <Text style={[styles.geoNote, { color: colors.fgMuted }]}>{geoMessage}</Text>
          )}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipScroll}
          >
            {cities.map((city) => {
              const active = selectedCity?.id === city.id;
              return (
                <Pressable
                  key={city.id}
                  testID={`mobile-city-${city.id}`}
                  onPress={() => selectCityById(city.id)}
                  style={[
                    styles.pillChoice,
                    {
                      backgroundColor: active ? colors.brand : colors.surfaceMuted,
                      borderColor: active ? colors.brand : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillChoiceText,
                      { color: active ? '#FFFFFF' : colors.fgSecondary },
                    ]}
                  >
                    {city.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </MobileCard>

        {/* Popular Categories */}
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: colors.fg }]}>Popular Categories</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipScroll}
          >
            {MOBILE_CATEGORIES.map((cat) => (
              <Pressable
                key={cat}
                testID={`mobile-home-cat-${cat}`}
                onPress={() =>
                  router.push({
                    pathname: '/(customer)/explore',
                    params: { category: cat },
                  })
                }
                style={[
                  styles.categoryPill,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.categoryText, { color: colors.fg }]}>{cat}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Nearby Approved Shops */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.fg }]}>
              Nearby in {selectedCity?.name ?? 'Your Area'}
            </Text>
            <Pressable onPress={() => router.push('/(customer)/explore')}>
              <Text style={[styles.linkText, { color: colors.brand }]}>Explore all →</Text>
            </Pressable>
          </View>

          {loading ? (
            <MobileLoadingState label="Finding nearby shops..." />
          ) : error ? (
            <MobileErrorBanner message={error} onRetry={() => void loadNearby(false)} />
          ) : shops.length === 0 ? (
            <MobileEmptyState
              title="No approved shops in this city yet"
              description="Try choosing another city above or searching across all cities."
              actionLabel="Browse Explore"
              onAction={() => router.push('/(customer)/explore')}
            />
          ) : (
            <View style={styles.listGap}>
              {shops.map((shop) => (
                <ShopCard
                  key={shop.id}
                  shop={shop}
                  onPress={() => router.push(`/(customer)/shop/${shop.id}`)}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating Plus (+) Shopping List Button */}
      <Pressable
        testID="mobile-fab-shopping-list"
        accessibilityLabel="Open Shopping List"
        onPress={() => router.push('/(customer)/list')}
        style={[styles.fab, { backgroundColor: colors.brand }]}
      >
        <Text style={styles.fabPlus}>+</Text>
        <Text style={styles.fabLabel}>
          {shoppingList.length > 0 ? `List (${shoppingList.length})` : 'List'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 18,
  },
  heroBlock: {
    gap: 10,
  },
  headline: {
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 34,
  },
  subheadline: {
    fontSize: 14,
    lineHeight: 20,
  },
  searchCard: {
    gap: 10,
    padding: 12,
  },
  searchInput: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  chipScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  sampleChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  sampleChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  locationCard: {
    gap: 10,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  gpsBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  gpsText: {
    fontSize: 12,
    fontWeight: '700',
  },
  geoNote: {
    fontSize: 12,
  },
  pillChoice: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  pillChoiceText: {
    fontSize: 13,
    fontWeight: '700',
  },
  categoryPill: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  listGap: {
    gap: 12,
  },
  sugBox: { borderTopWidth: 1, paddingTop: 8, gap: 4 },
  sugTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sugItem: {
    borderTopWidth: 1,
    paddingTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 18,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  fabPlus: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', lineHeight: 22 },
  fabLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
