import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useMobileTheme } from '../theme/ThemeProvider';

export type MobileBadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

export function MobileCard({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  const { colors } = useMobileTheme();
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

export function MobileBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: MobileBadgeTone;
}) {
  const { colors } = useMobileTheme();

  const palette = {
    neutral: { bg: colors.surfaceMuted, fg: colors.fgSecondary, border: colors.border },
    brand: { bg: colors.brandSoft, fg: colors.brandSoftFg, border: colors.brand },
    success: { bg: colors.successBg, fg: colors.successFg, border: colors.successFg },
    warning: { bg: colors.warningBg, fg: colors.warningFg, border: colors.warningFg },
    danger: { bg: colors.dangerBg, fg: colors.dangerFg, border: colors.dangerFg },
  }[tone];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: palette.bg,
          borderColor: tone === 'neutral' ? palette.border : `${palette.border}40`,
        },
      ]}
    >
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function MobileButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  testID,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
  style?: ViewStyle;
}) {
  const { colors } = useMobileTheme();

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
        {
          backgroundColor: variantStyle.bg,
          borderColor: variantStyle.border,
          opacity: disabled || loading ? 0.55 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading && <ActivityIndicator size="small" color={variantStyle.fg} />}
      <Text style={[styles.buttonText, { color: variantStyle.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function MobileEmptyState({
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
  const { colors } = useMobileTheme();
  return (
    <MobileCard testID={testID} style={styles.emptyCard}>
      <Text style={[styles.emptyTitle, { color: colors.fg }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: colors.fgMuted }]}>{description}</Text>
      {actionLabel && onAction && (
        <View style={{ marginTop: 8 }}>
          <MobileButton label={actionLabel} onPress={onAction} variant="secondary" />
        </View>
      )}
    </MobileCard>
  );
}

export function MobileErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { colors } = useMobileTheme();
  return (
    <View
      style={[
        styles.errorBox,
        {
          backgroundColor: colors.dangerBg,
          borderColor: `${colors.dangerFg}40`,
        },
      ]}
    >
      <Text style={[styles.errorText, { color: colors.dangerFg }]}>{message}</Text>
      {onRetry && (
        <Pressable onPress={onRetry} style={styles.retryBtn}>
          <Text style={[styles.retryText, { color: colors.dangerFg }]}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
}

export function MobileLoadingState({ label = 'Loading...' }: { label?: string }) {
  const { colors } = useMobileTheme();
  return (
    <View style={styles.loadingWrap}>
      <ActivityIndicator size="large" color={colors.brand} />
      <Text style={[styles.loadingText, { color: colors.fgMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
  },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  button: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  retryBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  retryText: {
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  loadingWrap: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
