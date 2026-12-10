'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/Button';
import { MapPinIcon, ShoppingBagIcon } from '@/components/ui/Icons';

export function SiteHeader() {
  const pathname = usePathname();
  const { selectedCity, cartCount, openCart, authUser, openAuthModal, signOut } =
    useCustomerStore();

  const navItems = [
    { href: '/customer', label: 'Explore Shops' },
    { href: '/customer/orders', label: 'My Orders' },
    { href: '/merchant', label: 'Merchant Portal' },
    { href: '/admin', label: 'Admin Console' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white shadow-sm">
              QP
            </span>
            <span className="whitespace-nowrap text-lg font-bold tracking-tight text-fg">
              Quick Pick
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-brand-soft text-brand-soft-fg font-semibold'
                      : 'text-fg-secondary hover:bg-surface-muted hover:text-fg'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/customer"
            className="hidden items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1.5 text-xs font-semibold text-fg-secondary transition hover:border-border-strong hover:text-fg sm:inline-flex"
          >
            <MapPinIcon className="h-3.5 w-3.5 text-brand" />
            {selectedCity?.name ?? 'Select City'}
          </Link>

          <ThemeToggle />

          {authUser ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted px-2.5 py-1.5 text-xs">
              <span className="hidden max-w-[110px] truncate font-semibold text-fg sm:inline">
                {authUser.fullName}
              </span>
              <button
                type="button"
                onClick={signOut}
                className="font-semibold text-fg-muted transition hover:text-rose-600 dark:hover:text-rose-400"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={openAuthModal}
              data-testid="header-signin-btn"
              className="h-9"
            >
              Sign in
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={openCart}
            data-testid="header-cart-btn"
            className="h-9"
          >
            <ShoppingBagIcon className="h-4 w-4" />
            <span>Cart</span>
            {cartCount > 0 && (
              <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      <nav
        className="flex items-center gap-2 overflow-x-auto border-t border-border px-4 py-2 lg:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition ${
                active ? 'bg-brand-soft text-brand-soft-fg' : 'text-fg-secondary'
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
