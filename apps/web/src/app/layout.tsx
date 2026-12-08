import type { Metadata } from 'next';
import React from 'react';
import { AuthModal } from '@/components/customer/AuthModal';
import { CartDrawer } from '@/components/customer/CartDrawer';
import { CustomerStoreProvider } from '@/components/customer/CustomerStoreProvider';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import './globals.css';

export const metadata: Metadata = {
  title: 'Quick Pick — Local Pre-Order & Pickup Platform',
  description:
    'Discover nearby neighborhood shops, browse live inventory, pre-order items, and pick up without waiting.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-slate-50 font-sans text-slate-900 antialiased">
        <CustomerStoreProvider>
          <SiteHeader />
          <CartDrawer />
          <AuthModal />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
          <SiteFooter />
        </CustomerStoreProvider>
      </body>
    </html>
  );
}
