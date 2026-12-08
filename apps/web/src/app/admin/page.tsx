import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function AdminAreaPage() {
  return (
    <Card className="mx-auto max-w-2xl space-y-4 p-8">
      <Badge variant="neutral">Platform Governance</Badge>
      <h1 className="text-2xl font-extrabold tracking-tight text-fg">Admin Console</h1>
      <p className="text-sm leading-relaxed text-fg-secondary">
        Route group styled with the Quick Pick Design System for upcoming shop approval workflows
        and operational oversight.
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
