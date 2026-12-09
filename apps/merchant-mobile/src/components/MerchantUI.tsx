import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useMerchantTheme } from '../theme/ThemeProvider';

export function MerchantCard({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors } = useMerchantTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export type MerchantBadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

export function MerchantBadge({
  label,
  tone = 'neutral',
  testID,
}: {
  label: string;
  tone?: MerchantBadgeTone;
  testID?: string;
}) {
  const { colors } = useMerchantTheme();
  const palette = {
    brand: { bg: colors.brandSoft, fg: colors.brandSoftFg, border: `${colors.brand}35` },
    success: { bg: colors.successBg, fg: colors.successFg, border: `${colors.brand}40` },
    warning: { bg: colors.warningBg, fg: colors.warningFg, border: `${colors.warningFg}35` },
    danger: { bg: colors.dangerBg, fg: colors.dangerFg, border: `${colors.dangerFg}35` },
    neutral: { bg: colors.surfaceMuted, fg: colors.fgSecondary, border: colors.border },
  }[tone];

  return (
    <View
      testID={testID}
      style={[
        styles.badge,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
      ]}
    >
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function MerchantButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  testID,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'sm' | 'md';
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useMerchantTheme();

  const variantStyle = {
    primary: {
      bg: colors.brand,
      fg: '#FFFFFF',
      border: colors.brand,
    },
    secondary: {
      bg: colors.fg,
      fg: colors.canvas,
      border: colors.fg,
    },
    outline: {
      bg: colors.surface,
      fg: colors.fg,
      border: colors.borderStrong,
    },
    danger: {
      bg: '#E11D48',
      fg: '#FFFFFF',
      border: '#E11D48',
    },
  }[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' ? styles.buttonSm : styles.buttonMd,
        {
          backgroundColor: variantStyle.bg,
          borderColor: variantStyle.border,
          opacity: disabled || loading ? 0.55 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading && <ActivityIndicator size="small" color={variantStyle.fg} />}
      <Text
        style={[
          styles.buttonText,
          size === 'sm' ? styles.buttonTextSm : undefined,
          { color: variantStyle.fg },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function MerchantLoadingState({ label = 'Loading...' }: { label?: string }) {
  const { colors } = useMerchantTheme();
  return (
    <View style={styles.stateCenter}>
      <ActivityIndicator size="large" color={colors.brand} />
      <Text style={[styles.stateText, { color: colors.fgMuted }]}>{label}</Text>
    </View>
  );
}

export function MerchantErrorBanner({
  message,
  onRetry,
  testID,
}: {
  message: string;
  onRetry?: () => void;
  testID?: string;
}) {
  const { colors } = useMerchantTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.banner,
        {
          backgroundColor: colors.dangerBg,
          borderColor: `${colors.dangerFg}45`,
        },
      ]}
    >
      <Text style={[styles.bannerText, { color: colors.dangerFg }]}>{message}</Text>
      {onRetry && (
        <MerchantButton label="Retry" variant="outline" size="sm" onPress={onRetry} />
      )}
    </View>
  );
}

export function MerchantEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  testID,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}) {
  const { colors } = useMerchantTheme();
  return (
    <MerchantCard testID={testID} style={styles.emptyCard}>
      <Text style={[styles.emptyTitle, { color: colors.fg }]}>{title}</Text>
      <Text style={[styles.emptyDesc, { color: colors.fgSecondary }]}>{description}</Text>
      {actionLabel && onAction && (
        <MerchantButton label={actionLabel} onPress={onAction} style={{ marginTop: 6 }} />
      )}
    </MerchantCard>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  button: {
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonMd: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 44,
  },
  buttonSm: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  buttonTextSm: {
    fontSize: 13,
  },
  stateCenter: {
    paddingVertical: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    fontWeight: '500',
  },
  banner: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
