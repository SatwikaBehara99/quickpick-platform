import React from 'react';
import { MerchantAuthGate } from '@/components/merchant/MerchantAuthGate';
import { AccountProfileView } from '@/components/profile/AccountProfileView';

export default function MerchantProfilePage() {
  return (
    <MerchantAuthGate>
      <AccountProfileView portal="merchant" />
    </MerchantAuthGate>
  );
}
