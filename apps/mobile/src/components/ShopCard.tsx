import { ShopSummary } from '@quickpick/shared-types';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPriceMinor } from '../lib/format';
import { useMobileTheme } from '../theme/ThemeProvider';
import { MobileBadge, MobileCard } from './MobileUI';

/** Mobile storefront discovery card showing real DB status, prep ETA, distance, and highlights. */
export function ShopCard({
  shop,
  highlightedProductNames = [],
  bundleMatchLabel,
  onPress,
}: {
  shop: ShopSummary;
  highlightedProductNames?: string[];
  bundleMatchLabel?: string;
  onPress: () => void;
}) {
  const { colors } = useMobileTheme();

  return (
    <Pressable
      testID={`mobile-shop-card-${shop.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Open ${shop.name}`}
      onPress={onPress}
      style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
    >
      <MobileCard style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.badgeRow}>
            <MobileBadge label={shop.category} tone="neutral" />
            <MobileBadge
              label={shop.isOpen ? 'Open for Pickup' : 'Closed'}
              tone={shop.isOpen ? 'success' : 'danger'}
            />
          </View>
          <Text style={[styles.rating, { color: colors.fg }]}>
            ★ {shop.rating.toFixed(1)} ({shop.reviewCount})
          </Text>
        </View>

        <Text style={[styles.name, { color: colors.fg }]}>{shop.name}</Text>
        <Text numberOfLines={2} style={[styles.tagline, { color: colors.fgSecondary }]}>
          {shop.tagline}
        </Text>

        <View style={styles.metaRow}>
          <Text style={[styles.metaText, { color: colors.fgMuted }]}>
            {shop.neighborhood}
            {shop.distanceKm !== undefined ? ` · ${shop.distanceKm.toFixed(1)} km` : ''}
          </Text>
          <Text style={[styles.metaText, { color: colors.fgMuted }]}>
            Prep {shop.prepMinutesMin}–{shop.prepMinutesMax} mins
          </Text>
        </View>

        {(bundleMatchLabel || highlightedProductNames.length > 0) && (
          <View
            style={[
              styles.matchPill,
              { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}35` },
            ]}
          >
            <Text numberOfLines={1} style={[styles.matchText, { color: colors.brandSoftFg }]}>
              {bundleMatchLabel
                ? `${bundleMatchLabel}${highlightedProductNames.length > 0 ? ` · ${highlightedProductNames.slice(0, 3).join(', ')}` : ''}`
                : `Matches: ${highlightedProductNames.slice(0, 2).join(', ')}`}
            </Text>
          </View>
        )}

        <View style={[styles.footerRow, { borderTopColor: colors.border }]}>
          <Text style={[styles.priceText, { color: colors.fg }]}>
            {shop.availableProductCount ?? 0} ready · from{' '}
            {formatPriceMinor(shop.startingPriceMinor ?? 0)}
          </Text>
          <Text style={[styles.ctaText, { color: colors.brand }]}>Pre-order →</Text>
        </View>
      </MobileCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  rating: {
    fontSize: 12,
    fontWeight: '700',
  },
  name: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },
  tagline: {
    fontSize: 13,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '500',
  },
  matchPill: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 2,
  },
  matchText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 4,
  },
  priceText: {
    fontSize: 13,
    fontWeight: '700',
  },
  ctaText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
