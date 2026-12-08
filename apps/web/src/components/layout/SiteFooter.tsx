import Link from 'next/link';
import React from 'react';

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-semibold text-fg">Quick Pick</span> — Local-shop discovery,
          pre-order, and express pickup platform.
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/customer" className="transition hover:text-fg">
            Explore Shops
          </Link>
          <Link href="/merchant" className="transition hover:text-fg">
            Merchant Portal
          </Link>
          <Link href="/admin" className="transition hover:text-fg">
            Admin Console
          </Link>
        </div>
      </div>
    </footer>
  );
}
