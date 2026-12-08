import Link from 'next/link';
import React from 'react';

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-semibold text-slate-900">Quick Pick</span> — Local-shop pre-order
          and pickup platform (Customer Website UI Preview).
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/customer" className="hover:text-slate-900">
            Explore Shops
          </Link>
          <Link href="/merchant" className="hover:text-slate-900">
            Merchant Portal
          </Link>
          <Link href="/admin" className="hover:text-slate-900">
            Admin Console
          </Link>
        </div>
      </div>
    </footer>
  );
}
