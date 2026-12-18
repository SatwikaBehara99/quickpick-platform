'use client';

import { UserRole } from '@quickpick/shared-types';
import React, { useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StoreIcon } from '@/components/ui/Icons';
import { Input, Textarea } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { SHOP_CATEGORIES } from '@/data/demo-customer-data';
import { getPortalNavigationUrl } from '@/lib/portal';

const MERCHANT_CATEGORIES = SHOP_CATEGORIES.filter((c) => c !== 'All');

export function MerchantAuthGate({ children }: { children: React.ReactNode }) {
  const {
    authUser,
    authLoading,
    cities,
    selectedCity,
    signIn,
    registerMerchantAccount,
    signOut,
  } = useCustomerStore();

  const [clientPort, setClientPort] = useState<string | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [shopName, setShopName] = useState('');
  const [shopCategory, setShopCategory] = useState('Food & Tiffins');
  const [cityId, setCityId] = useState('vizianagaram');
  const [shopAddress, setShopAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setClientPort(window.location.port || null);
    }
  }, []);

  const customerHref = getPortalNavigationUrl('customer', clientPort);

  useEffect(() => {
    if (cities.length > 0 && !cities.some((c) => c.id === cityId)) {
      const preferred =
        cities.find((c) => c.id === selectedCity?.id) ??
        cities.find((c) => c.id === 'vizianagaram') ??
        cities[0];
      if (preferred) setCityId(preferred.id);
    }
  }, [cities, cityId, selectedCity?.id]);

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
        if (mode === 'login') {
          await signIn(email, password);
        } else {
          if (password !== confirmPassword) {
            setError('Passwords do not match.');
            setSubmitting(false);
            return;
          }
          await registerMerchantAccount({
            fullName,
            email,
            phone,
            password,
            shopName,
            shopCategory,
            shopAddress,
            cityId,
          });
        }
        setFullName('');
        setEmail('');
        setPhone('');
        setPassword('');
        setConfirmPassword('');
        setShopName('');
        setShopAddress('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className={`mx-auto py-6 ${mode === 'register' ? 'max-w-xl' : 'max-w-md'}`}>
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
              className={`flex-1 rounded-lg py-2 transition ${mode === 'login' ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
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
              className={`flex-1 rounded-lg py-2 transition ${mode === 'register'
                  ? 'bg-surface text-fg shadow-sm'
                  : 'text-fg-muted hover:text-fg'
                }`}
            >
              Register as Merchant
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' ? (
              <>
                <div className="rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs text-fg-secondary">
                  New merchant shops start in <strong className="text-fg">Pending Admin Approval</strong> status before appearing to customers or accepting pre-orders.
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="merchant-fullname"
                    label="Owner Full Name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Lakshmi Narayana"
                  />

                  <Input
                    id="merchant-phone"
                    label="Business Phone Number"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919440112201"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="merchant-email"
                    label="Business Email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@shopname.in"
                  />

                  <Input
                    id="merchant-password"
                    label="Password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                  />

                  <Input
                    id="merchant-confirm-password"
                    label="Confirm Password"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    id="merchant-shop-name"
                    label="Shop Name"
                    type="text"
                    required
                    minLength={2}
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Sri Kanaka Mahalakshmi Tiffins"
                  />

                  <div className="space-y-1.5">
                    <label
                      htmlFor="merchant-shop-category"
                      className="block text-xs font-semibold text-fg-secondary"
                    >
                      Shop Category
                    </label>
                    <select
                      id="merchant-shop-category"
                      data-testid="merchant-shop-category"
                      value={shopCategory}
                      onChange={(e) => setShopCategory(e.target.value)}
                      className="h-10 w-full rounded-xl border border-border-strong bg-surface-muted px-3 text-sm font-medium text-fg outline-none focus:border-brand"
                    >
                      {MERCHANT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="merchant-city"
                    className="block text-xs font-semibold text-fg-secondary"
                  >
                    City
                  </label>
                  <select
                    id="merchant-city"
                    data-testid="merchant-city-select"
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-border-strong bg-surface-muted px-3 text-sm font-medium text-fg outline-none focus:border-brand"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}, {c.state}
                      </option>
                    ))}
                  </select>
                </div>

                <Textarea
                  id="merchant-shop-address"
                  label="Shop Address"
                  required
                  minLength={5}
                  rows={2}
                  value={shopAddress}
                  onChange={(e) => setShopAddress(e.target.value)}
                  placeholder="12-4-18 MG Road, Near Clock Tower, Vizianagaram"
                />
              </>
            ) : (
              <>
                <Input
                  id="merchant-email"
                  label="Merchant Email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kanaka.tiffins@vizianagaram.quickpick.local"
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
              </>
            )}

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
                  : 'Submit Merchant & Shop Application'}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
