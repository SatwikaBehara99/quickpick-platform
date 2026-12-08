'use client';

import React, { useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';

export function AuthModal() {
  const { isAuthModalOpen, closeAuthModal, signIn, registerAccount } =
    useCustomerStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        await registerAccount(fullName, email, password);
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
    <Dialog
      open={isAuthModalOpen}
      onClose={closeAuthModal}
      title={mode === 'login' ? 'Sign in to Quick Pick' : 'Create Customer Account'}
      subtitle="Authenticated with PostgreSQL & NestJS JWT."
    >
      <div className="flex rounded-xl border border-border bg-surface-muted p-1 text-xs font-semibold">
        <button
          type="button"
          data-testid="auth-tab-login"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`flex-1 rounded-lg py-2 transition ${
            mode === 'login' ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          data-testid="auth-tab-register"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`flex-1 rounded-lg py-2 transition ${
            mode === 'register' ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
          }`}
        >
          Register
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        {mode === 'register' && (
          <Input
            id="auth-fullname"
            label="Full Name"
            type="text"
            required
            minLength={2}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Priya Sharma"
          />
        )}

        <Input
          id="auth-email"
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="customer@quickpick.local"
        />

        <Input
          id="auth-password"
          label="Password"
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Minimum 6 characters"
        />

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <Button
          type="submit"
          disabled={submitting}
          data-testid="auth-submit-btn"
          className="w-full"
        >
          {submitting
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
        </Button>
      </form>
    </Dialog>
  );
}
