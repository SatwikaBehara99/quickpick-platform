import type { Metadata } from 'next';
import React from 'react';
import { AuthModal } from '@/components/customer/AuthModal';
import { CartDrawer } from '@/components/customer/CartDrawer';
import { CustomerStoreProvider } from '@/components/customer/CustomerStoreProvider';
import { ShoppingListSheet } from '@/components/customer/ShoppingListSheet';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Quick Pick — Local Shop Discovery & Pre-Order Pickup',
  description:
    'Search nearby local shops, check item availability, and pre-order for fast pickup.',
};

const THEME_INIT_SCRIPT = `
  (function () {
    try {
      var saved = localStorage.getItem('quickpick_theme');
      if (saved === 'dark') document.documentElement.classList.add('dark');
    } catch (e) {}
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-fg antialiased">
        <ThemeProvider>
          <CustomerStoreProvider>
            <SiteHeader />
            <CartDrawer />
            <ShoppingListSheet />
            <AuthModal />
            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
            <SiteFooter />
          </CustomerStoreProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
