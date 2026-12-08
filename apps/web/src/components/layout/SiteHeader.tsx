'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { MapPinIcon, ShoppingBagIcon } from '@/components/ui/Icons';

export function SiteHeader() {
  const pathname = usePathname();
  const { selectedCity, cartCount, openCart, authUser, openAuthModal, signOut } =
    useCustomerStore();

  const navItems = [
    { href: '/customer', label: 'Explore Shops' },
    { href: '/merchant', label: 'Merchant Portal' },
    { href: '/admin', label: 'Admin Console' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-sm font-extrabold text-white shadow-sm">
              QP
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">Quick Pick</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/customer"
            className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 sm:inline-flex"
          >
            <MapPinIcon className="h-3.5 w-3.5 text-emerald-700" />
            {selectedCity?.name ?? 'Select City'}
          </Link>

          {authUser ? (
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:flex">
              <span className="max-w-[120px] truncate font-semibold text-slate-800">
                {authUser.fullName}
              </span>
              <button
                type="button"
                onClick={signOut}
                className="font-semibold text-slate-500 hover:text-rose-600"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            onClick={openCart}
            className="relative inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <ShoppingBagIcon className="h-4 w-4" />
            <span>Cart</span>
            {cartCount > 0 && (
              <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-emerald-400 px-1.5 text-[11px] font-bold text-slate-950">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <nav className="flex items-center gap-2 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden">
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold ${
                active ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
