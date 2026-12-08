import { MerchantAuthGate } from '@/components/merchant/MerchantAuthGate';
import { MerchantDashboard } from '@/components/merchant/MerchantDashboard';

export default function MerchantAreaPage() {
  return (
    <MerchantAuthGate>
      <MerchantDashboard />
    </MerchantAuthGate>
  );
}
