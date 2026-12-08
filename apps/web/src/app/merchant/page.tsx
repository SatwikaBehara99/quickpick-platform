import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function MerchantAreaPage() {
  return (
    <Card className="mx-auto max-w-2xl space-y-4 p-8">
      <Badge variant="brand">Upcoming Sprint · QP-05</Badge>
      <h1 className="text-2xl font-extrabold tracking-tight text-fg">Merchant Portal</h1>
      <p className="text-sm leading-relaxed text-fg-secondary">
        Dedicated workspace for shop inventory management, live incoming pre-order fulfillment,
        and 6-digit pickup code verification. Backend order and catalog APIs are live and ready
        for dashboard integration.
      </p>
      <div className="pt-2">
        <Link href="/customer">
          <Button variant="outline" size="sm">
            ← Return to Customer Discovery
          </Button>
        </Link>
      </div>
    </Card>
  );
}
