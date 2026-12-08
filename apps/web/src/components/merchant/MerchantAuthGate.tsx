'use client';

import { UserRole } from '@quickpick/shared-types';
import Link from 'next/link';
import React, { useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StoreIcon } from '@/components/ui/Icons';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';

export function MerchantAuthGate({ children }: { children: React.ReactNode }) {
  const {
    authUser,
    authLoading,
    signIn,
    registerMerchantAccount,
    signOut,
  } = useCustomerStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (authUser && authUser.role !== UserRole.MERCHANT) {
    return (
      <Card
        data-testid="merchant-role-blocked"
        className="mx-auto max-w-lg space-y-4 p-8 text-center"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
          <StoreIcon className="h-6 w-6" />
        </div>
        <div className="flex justify-center">
          <Badge variant="warning">Merchant Role Required</Badge>
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-fg">
          Access restricted to merchant accounts
        </h1>
        <p className="text-sm text-fg-secondary">
          You are currently signed in as <strong className="text-fg">{authUser.email}</strong> (
          <span className="font-mono text-xs">{authUser.role}</span>). Sign out to log in with a
          Merchant account.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button variant="primary" onClick={signOut} data-testid="merchant-switch-account">
            Sign Out & Switch Account
          </Button>
          <Link href="/customer">
            <Button variant="outline">Back to Customer Store</Button>
          </Link>
        </div>
      </Card>
    );
  }

  if (!authUser) {
    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      setSubmitting(true);
      try {
        if (mode === 'login') {
          await signIn(email, password);
        } else {
          await registerMerchantAccount(fullName, email, password);
        }
        setFullName('');
        setEmail('');
        setPassword('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="mx-auto max-w-md py-6">
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <StoreIcon className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-fg">
                Merchant Portal
              </h1>
              <p className="text-xs text-fg-muted">
                Manage incoming pre-orders, pickup codes, and store catalog.
              </p>
            </div>
          </div>

          <div className="mt-5 flex rounded-xl border border-border bg-surface-muted p-1 text-xs font-semibold">
            <button
              type="button"
              data-testid="merchant-tab-login"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 transition ${
                mode === 'login' ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
              }`}
            >
              Merchant Sign In
            </button>
            <button
              type="button"
              data-testid="merchant-tab-register"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 transition ${
                mode === 'register'
                  ? 'bg-surface text-fg shadow-sm'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              Register Merchant
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <Input
                id="merchant-fullname"
                label="Owner Full Name"
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Meera Nair"
              />
            )}

            <Input
              id="merchant-email"
              label="Merchant Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="baker@quickpick.local"
            />

            <Input
              id="merchant-password"
              label="Password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={submitting}
              data-testid="merchant-auth-submit"
              className="w-full"
            >
              {submitting
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign In to Merchant Dashboard'
                  : 'Create Merchant Account'}
            </Button>
          </form>

          <div className="mt-5 border-t border-border pt-4 text-center text-xs text-fg-muted">
            Looking to shop?{' '}
            <Link href="/customer" className="font-semibold text-brand hover:underline">
              Explore Customer Storefront →
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
