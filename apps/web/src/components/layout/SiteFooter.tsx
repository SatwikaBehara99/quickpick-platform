'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { resolvePortalFromPortOrPath } from '@/lib/portal';

export function SiteFooter() {
  const pathname = usePathname();
  const [clientPort, setClientPort] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientPort(window.location.port || null);
    }
  }, []);

  const portal = resolvePortalFromPortOrPath(pathname, clientPort);

  return (
    <footer className="mt-16 border-t border-border bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <span className="font-semibold text-fg">Quick Pick</span> —{' '}
          {portal === 'merchant'
            ? 'Merchant Operations & Express Pickup Fulfillment.'
            : portal === 'admin'
              ? 'Platform Governance, Approvals & Operations Console.'
              : 'Local-shop discovery, pre-order, and express pickup platform.'}
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {portal === 'customer' ? (
            <>
              <Link href="/customer" className="transition hover:text-fg">
                Explore Shops
              </Link>
              <Link href="/customer/orders" className="transition hover:text-fg">
                My Orders
              </Link>
            </>
          ) : portal === 'merchant' ? (
            <span>Merchant Portal</span>
          ) : (
            <span>Admin Governance Console</span>
          )}
        </div>
      </div>
    </footer>
  );
}
