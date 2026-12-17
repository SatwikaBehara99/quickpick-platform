'use client';

import { UserRole } from '@quickpick/shared-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { UserIcon } from '@/components/ui/Icons';
import { Input, Textarea } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/StatePanels';

interface AccountProfileViewProps {
  portal: 'customer' | 'merchant';
}

export function AccountProfileView({ portal }: AccountProfileViewProps) {
  const router = useRouter();
  const { authUser, authLoading, openAuthModal, updateProfile, signOut } = useCustomerStore();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [profileNote, setProfileNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authUser) {
      setFullName(authUser.fullName ?? '');
      setPhone(authUser.phone ?? '');
      setAddressLine(authUser.addressLine ?? '');
      setCity(authUser.city ?? '');
      setStateName(authUser.state ?? '');
      setPincode(authUser.pincode ?? '');
      setProfileNote(authUser.profileNote ?? '');
    }
  }, [authUser]);

  const backHref = portal === 'merchant' ? '/merchant' : '/customer';
  const backLabel =
    portal === 'merchant' ? 'Back to Merchant Dashboard' : 'Back to Explore Shops';

  if (authLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<UserIcon className="h-6 w-6" />}
          title="Sign in to view your profile"
          description={
            portal === 'merchant'
              ? 'Sign in with your Merchant account to manage your profile and shop settings.'
              : 'Sign in or register to view and update your Quick Pick profile and saved pickup details.'
          }
          action={
            portal === 'customer' ? (
              <Button onClick={openAuthModal} data-testid="profile-signin-btn">
                Sign In / Register
              </Button>
            ) : (
              <Link href="/merchant">
                <Button>Go to Merchant Sign In</Button>
              </Link>
            )
          }
        />
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    const cleanPin = pincode.trim();
    if (cleanPin && !/^\d{6}$/.test(cleanPin)) {
      setError('Pincode must be a valid 6-digit number.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        addressLine: addressLine.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: cleanPin,
        profileNote: profileNote.trim(),
      });
      setSavedMsg('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="profile-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
              My Profile
            </h1>
            <Badge variant="brand">
              {authUser.role === UserRole.MERCHANT ? 'Merchant Account' : 'Customer Account'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-fg-secondary">
            {portal === 'merchant'
              ? 'Manage your merchant contact details and business address.'
              : 'Manage your contact details and address for smoother local shop pickups.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={backHref}>
            <Button variant="outline" size="sm" data-testid="profile-back-btn">
              ← {backLabel}
            </Button>
          </Link>
          <Button
            type="button"
            size="sm"
            data-testid="profile-signout-btn"
            onClick={() => {
              signOut();
              router.push(backHref);
            }}
            className="border border-rose-300 bg-rose-50 text-rose-700 hover:border-rose-400 hover:bg-rose-100 hover:text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
          >
            Sign Out
          </Button>
        </div>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="profile-fullname"
              data-testid="profile-fullname-input"
              label="Full Name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />

            <div className="space-y-1.5">
              <Input
                id="profile-email"
                data-testid="profile-email-input"
                label="Email Address (Read-only)"
                type="email"
                value={authUser.email}
                readOnly
                disabled
              />
            </div>

            <Input
              id="profile-phone"
              data-testid="profile-phone-input"
              label="Mobile Number"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
            />

            <Input
              id="profile-pincode"
              data-testid="profile-pincode-input"
              label="Pincode"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="535002"
            />
          </div>

          <Input
            id="profile-address"
            data-testid="profile-address-input"
            label={portal === 'merchant' ? 'Business / Contact Address' : 'Street Address'}
            type="text"
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            placeholder="House/Flat No., Street, Landmark"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="profile-city"
              data-testid="profile-city-input"
              label="City"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Vizianagaram"
            />

            <Input
              id="profile-state"
              data-testid="profile-state-input"
              label="State"
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="e.g. Andhra Pradesh"
            />
          </div>

          <Textarea
            id="profile-note"
            data-testid="profile-note-input"
            label={
              portal === 'merchant'
                ? 'Merchant Desk / Dispatch Note (Optional)'
                : 'Default Pickup Note / Preferences (Optional)'
            }
            rows={2}
            value={profileNote}
            onChange={(e) => setProfileNote(e.target.value)}
            placeholder={
              portal === 'merchant'
                ? 'Preferred contact hours or pickup counter note'
                : 'e.g. Prefer paper bag or call on arrival'
            }
          />

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {savedMsg && (
            <div
              role="status"
              data-testid="profile-saved-msg"
              className="rounded-xl border border-emerald-300/60 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
            >
              {savedMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            <Link href={backHref}>
              <Button type="button" variant="outline" size="md">
                Cancel
              </Button>
            </Link>
            <Button type="submit" size="md" disabled={saving} data-testid="profile-save-btn">
              {saving ? 'Saving Changes...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
