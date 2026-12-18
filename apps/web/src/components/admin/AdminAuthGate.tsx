'use client';

import { UserRole } from '@quickpick/shared-types';
import React, { useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ShieldIcon } from '@/components/ui/Icons';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { getPortalNavigationUrl } from '@/lib/portal';

/** Guards `/admin` UI routes so only authenticated administrator accounts can view admin tools. */
export function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const { authUser, authLoading, signIn, signOut } = useCustomerStore();

  const [clientPort, setClientPort] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientPort(window.location.port || null);
    }
  }, []);

  const customerHref = getPortalNavigationUrl('customer', clientPort);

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

  if (authUser && authUser.role !== UserRole.ADMIN) {
    return (
      <Card
        data-testid="admin-role-blocked"
        className="mx-auto max-w-lg space-y-4 p-8 text-center"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
          <ShieldIcon className="h-6 w-6" />
        </div>
        <div className="flex justify-center">
          <Badge variant="warning">Administrator Role Required</Badge>
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-fg">
          Access restricted to administrator accounts
        </h1>
        <p className="text-sm text-fg-secondary">
          You are currently signed in as <strong className="text-fg">{authUser.email}</strong> (
          <span className="font-mono text-xs">{authUser.role}</span>). Sign out to authenticate
          with an Administrator account.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button variant="primary" onClick={signOut} data-testid="admin-switch-account">
            Sign Out & Switch Account
          </Button>
          <a href={customerHref}>
            <Button variant="outline">Open Customer Storefront</Button>
          </a>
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
        await signIn(email, password);
        setEmail('');
        setPassword('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Administrator sign-in failed.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="mx-auto max-w-md py-6">
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <ShieldIcon className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-fg">Admin Console</h1>
              <p className="text-xs text-fg-muted">
                Platform governance for shop approvals, moderation, and analytics.
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs text-fg-secondary">
            Admin sign-in requires an existing <strong className="text-fg">ADMIN</strong>{' '}
            account. Public admin self-registration is disabled for platform security.
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <Input
              id="admin-email"
              label="Administrator Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@quickpick.local"
            />

            <Input
              id="admin-password"
              label="Password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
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
              data-testid="admin-auth-submit"
              className="w-full"
            >
              {submitting ? 'Authenticating...' : 'Sign In to Admin Console'}
            </Button>
          </form>

          <div className="mt-5 border-t border-border pt-4 text-center text-xs text-fg-muted">
            Restricted to authorized Quick Pick platform administrators.
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
