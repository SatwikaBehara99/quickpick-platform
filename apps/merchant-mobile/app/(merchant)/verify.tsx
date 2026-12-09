import { OrderStatus, OrderSummary } from '@quickpick/shared-types';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MerchantHeader } from '../../src/components/MerchantHeader';
import {
  MerchantBadge,
  MerchantButton,
  MerchantCard,
  MerchantErrorBanner,
} from '../../src/components/MerchantUI';
import { useMerchantApp } from '../../src/context/MerchantAppProvider';
import { formatPriceMinor } from '../../src/lib/format';
import { useMerchantTheme } from '../../src/theme/ThemeProvider';

export default function MerchantVerifyPickupScreen() {
  const { colors } = useMerchantTheme();
  const { orders, activeShop, verifyPickupCode, refreshDashboard, refreshing } = useMerchantApp();

  const [codeInput, setCodeInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifiedOrder, setVerifiedOrder] = useState<OrderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === OrderStatus.READY_FOR_PICKUP),
    [orders],
  );

  const handleVerify = async () => {
    setError(null);
    setVerifiedOrder(null);

    const cleaned = codeInput.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setError('Enter a valid 6-digit numeric pickup code from the customer.');
      return;
    }

    setVerifying(true);
    try {
      const completed = await verifyPickupCode(cleaned);
      setVerifiedOrder(completed);
      setCodeInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pickup code verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <MerchantHeader
        title="Verify Pickup"
        onRefresh={() => void refreshDashboard(true)}
        refreshing={refreshing}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MerchantCard style={styles.mainCard}>
          <MerchantBadge label="Counter Handover" tone="brand" />
          <Text style={[styles.title, { color: colors.fg }]}>
            Enter 6-digit pickup code
          </Text>
          <Text style={[styles.subtitle, { color: colors.fgSecondary }]}>
            Ask the customer for their Express Pickup Pass code. Orders must be in Ready for
            Pickup state and belong to {activeShop?.name ?? 'your store'}.
          </Text>

          <TextInput
            testID="merchant-verify-code-input"
            value={codeInput}
            onChangeText={(txt) => setCodeInput(txt.replace(/[^\d]/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="000000"
            placeholderTextColor={colors.fgMuted}
            onSubmitEditing={() => void handleVerify()}
            style={[
              styles.codeInput,
              {
                color: colors.fg,
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.borderStrong,
              },
            ]}
          />

          <MerchantButton
            testID="merchant-verify-submit"
            label={verifying ? 'Verifying with Server...' : 'Verify & Complete Handover'}
            loading={verifying}
            onPress={() => void handleVerify()}
          />

          {error && <MerchantErrorBanner testID="merchant-verify-error" message={error} />}

          {verifiedOrder && (
            <View
              testID="merchant-verify-success"
              style={[
                styles.successBox,
                { backgroundColor: colors.successBg, borderColor: `${colors.brand}45` },
              ]}
            >
              <MerchantBadge label="Verified & Picked Up" tone="success" />
              <Text style={[styles.successTitle, { color: colors.successFg }]}>
                Order {verifiedOrder.orderNumber} completed
              </Text>
              <Text style={[styles.successSub, { color: colors.fg }]}>
                Customer: {verifiedOrder.customerName ?? 'Quick Pick Customer'} · Collect{' '}
                {formatPriceMinor(verifiedOrder.totalMinor)} at counter.
              </Text>
            </View>
          )}
        </MerchantCard>

        <MerchantCard testID="merchant-ready-awaiting-card" style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.fg }]}>
              Awaiting Counter Pickup ({readyOrders.length})
            </Text>
            <MerchantBadge
              label={`${readyOrders.length} Ready`}
              tone={readyOrders.length > 0 ? 'success' : 'neutral'}
            />
          </View>
          {readyOrders.length === 0 ? (
            <Text style={[styles.hintText, { color: colors.fgMuted }]}>
              Mark preparing orders as Ready for Pickup in the Orders tab before verifying codes
              at the counter.
            </Text>
          ) : (
            readyOrders.map((o) => (
              <View
                key={o.id}
                style={[
                  styles.readyRow,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.readyOrderNum, { color: colors.fg }]}>
                    {o.orderNumber} · {o.customerName ?? 'Customer'}
                  </Text>
                  <Text style={[styles.readyWindow, { color: colors.fgMuted }]}>
                    {o.pickupWindowLabel}
                  </Text>
                </View>
                <Text style={[styles.readyAmount, { color: colors.brand }]}>
                  {formatPriceMinor(o.totalMinor)}
                </Text>
              </View>
            ))
          )}
        </MerchantCard>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  mainCard: { gap: 12 },
  title: { fontSize: 20, fontWeight: '900' },
  subtitle: { fontSize: 13, lineHeight: 19 },
  codeInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 10,
    textAlign: 'center',
  },
  successBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  successTitle: { fontSize: 16, fontWeight: '800' },
  successSub: { fontSize: 13, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  hintText: { fontSize: 13, lineHeight: 18 },
  readyRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  readyOrderNum: { fontSize: 13, fontWeight: '800' },
  readyWindow: { fontSize: 12 },
  readyAmount: { fontSize: 14, fontWeight: '800' },
});
