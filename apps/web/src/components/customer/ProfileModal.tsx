'use client';

import React, { useEffect, useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';

export function ProfileModal() {
  const {
    authUser,
    isProfileModalOpen,
    closeProfileModal,
    updateProfile,
    signOut,
  } = useCustomerStore();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isProfileModalOpen && authUser) {
      setFullName(authUser.fullName ?? '');
      setPhone(authUser.phone ?? '');
      setError(null);
      setSavedMsg(null);
    }
  }, [authUser, isProfileModalOpen]);

  if (!authUser) {
    return null;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
      });
      setSavedMsg('Account settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={isProfileModalOpen}
      onClose={closeProfileModal}
      title="Profile & Account Settings"
      subtitle="Update your name and phone number so shops can contact you about your pickup."
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-xs text-fg-secondary">
          Signed in as <strong className="text-fg">{authUser.email}</strong>
        </div>

        <Input
          id="profile-fullname"
          label="Full Name"
          type="text"
          required
          minLength={2}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />

        <Input
          id="profile-phone"
          label="Mobile Phone Number"
          type="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+919876543210"
        />

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        {savedMsg && (
          <div className="rounded-xl border border-emerald-300/60 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            {savedMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              closeProfileModal();
              signOut();
            }}
          >
            Sign Out
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={closeProfileModal}>
              Close
            </Button>
            <Button type="submit" size="sm" disabled={saving} data-testid="profile-save-btn">
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
