'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/Button';
import {
  BellIcon,
  CloseIcon,
  MapPinIcon,
  ShoppingCartIcon,
  UserIcon,
} from '@/components/ui/Icons';
import { resolvePortalFromPortOrPath } from '@/lib/portal';

export function SiteHeader() {
  const pathname = usePathname();
  const [clientPort, setClientPort] = useState<string | null>(null);
  const {
    selectedCity,
    cartCount,
    openCart,
    authUser,
    openAuthModal,
    signOut,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useCustomerStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientPort(window.location.port || null);
    }
  }, []);

  useEffect(() => {
    if (notifOpen && unreadNotificationCount > 0) {
      void markAllNotificationsRead();
    }
  }, [markAllNotificationsRead, notifOpen, unreadNotificationCount]);

  useEffect(() => {
    if (!notifOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(event.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen]);

  const portal = resolvePortalFromPortOrPath(pathname, clientPort);

  const navItems =
    portal === 'customer'
      ? [
        { href: '/customer', label: 'Explore Shops' },
        { href: '/customer/orders', label: 'My Orders' },
      ]
      : [];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0F172A] text-white shadow-md dark:bg-[#070B14]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-sm font-black text-white shadow-sm ring-1 ring-white/25">
              QP
            </span>
            <span className="flex items-center gap-2 whitespace-nowrap text-base font-extrabold tracking-tight text-white sm:text-lg">
              <span>Quick Pick</span>
              {portal === 'merchant' && (
                <span className="hidden rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-sky-200 sm:inline-flex">
                  Merchant
                </span>
              )}
              {portal === 'admin' && (
                <span className="hidden rounded-lg border border-pink-400/40 bg-pink-500/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-pink-200 sm:inline-flex">
                  Admin
                </span>
              )}
            </span>
          </Link>

          {navItems.length > 0 && (
            <nav className="hidden items-center gap-2 lg:flex" aria-label="Primary navigation">
              {navItems.map((item) => {
                const active =
                  item.href === '/customer'
                    ? pathname === '/customer' || pathname.startsWith('/customer/shops')
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`whitespace-nowrap rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'border-sky-400/50 bg-blue-600 text-white shadow-sm'
                        : 'border-white/20 bg-white/10 text-slate-100 hover:border-white/35 hover:bg-white/20'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {portal === 'customer' && (
            <Link
              href="/customer"
              className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-slate-100 transition hover:border-white/35 hover:bg-white/20 lg:inline-flex"
            >
              <MapPinIcon className="h-3.5 w-3.5 text-sky-400" />
              {selectedCity?.name ?? 'Select City'}
            </Link>
          )}

          <ThemeToggle />

          {authUser && (
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                data-testid="header-notifications-btn"
                aria-label="In-app notifications"
                aria-expanded={notifOpen}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:border-white/35 hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
              >
                <BellIcon className="h-4 w-4" />
                {unreadNotificationCount > 0 && (
                  <span
                    data-testid="header-notifications-badge"
                    className="absolute -right-1 -top-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-pink-500 px-1 text-[10px] font-bold text-white"
                  >
                    {unreadNotificationCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Notifications"
                  data-testid="notifications-popover"
                  className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border-strong bg-elevated p-3.5 text-fg shadow-elevated"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-border pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-fg-muted">
                      Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      data-testid="notifications-close-btn"
                      aria-label="Close notifications"
                      className="rounded-lg border border-border bg-surface p-1 text-fg-muted transition hover:bg-surface-muted hover:text-fg"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-fg-muted">
                      No notifications yet. Order updates and alerts appear here.
                    </p>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                      {notifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void markNotificationRead(n.id)}
                          className={`w-full rounded-xl border p-2.5 text-left text-xs transition ${n.isRead
                            ? 'border-border bg-surface text-fg-secondary'
                            : 'border-brand/40 bg-brand-soft/60 text-fg'
                            }`}
                        >
                          <div className="font-semibold">{n.title}</div>
                          <div className="mt-0.5 text-[11px] text-fg-muted">{n.message}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {authUser ? (
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {portal !== 'admin' && (
                <Link
                  href={portal === 'merchant' ? '/merchant/profile' : '/customer/profile'}
                  data-testid="header-profile-btn"
                  aria-label="My Profile"
                  title="My Profile"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white shadow-sm transition hover:border-white/40 hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                >
                  <UserIcon className="h-4 w-4" />
                </Link>
              )}
              <button
                type="button"
                onClick={signOut}
                data-testid="header-signout-btn"
                className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-xl border border-red-700 bg-red-600 px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 active:bg-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                Sign Out
              </button>
            </div>
          ) : portal === 'customer' ? (
            <Button
              size="sm"
              onClick={openAuthModal}
              data-testid="header-signin-btn"
              className="h-9 whitespace-nowrap border border-white/25 bg-white/10 px-3.5 text-xs font-bold text-white hover:bg-white/20"
            >
              Sign In
            </Button>
          ) : null}

          {portal === 'customer' && (
            <Button
              variant="primary"
              size="sm"
              onClick={openCart}
              data-testid="header-cart-btn"
              className="h-9 shrink-0 whitespace-nowrap bg-blue-600 text-white shadow-sm hover:bg-blue-500"
            >
              <ShoppingCartIcon className="h-4 w-4" />
              <span>Cart</span>
              {cartCount > 0 && (
                <span
                  data-testid="header-cart-badge"
                  className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-extrabold text-blue-700"
                >
                  {cartCount}
                </span>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Responsive Customer Secondary Bar on Mobile & Tablet (< lg) */}
      {portal === 'customer' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0B1120] px-4 py-2 text-xs text-slate-200 lg:hidden">
          <div className="flex items-center gap-2">
            {navItems.map((item) => {
              const active =
                item.href === '/customer'
                  ? pathname === '/customer' || pathname.startsWith('/customer/shops')
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-lg border px-2.5 py-1 font-bold transition ${
                    active
                      ? 'border-sky-400/50 bg-blue-600 text-white'
                      : 'border-white/20 bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          <Link
            href="/customer"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-slate-100"
          >
            <MapPinIcon className="h-3 w-3 text-sky-400" />
            <span>{selectedCity?.name ?? 'Select City'}</span>
          </Link>
        </div>
      )}
    </header>
  );
}
