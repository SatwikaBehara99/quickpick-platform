'use client';

import React, { useState } from 'react';
import { useCustomerStore } from '@/components/customer/CustomerStoreProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';

export function AuthModal() {
  const {
    isAuthModalOpen,
    closeAuthModal,
    signIn,
    registerAccount,
    requestOtpCode,
    verifyOtpSignIn,
  } = useCustomerStore();

  const [mode, setMode] = useState<'login' | 'register' | 'otp'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpBanner, setDemoOtpBanner] = useState<string | null>(null);
  const [otpRequested, setOtpRequested] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForms = () => {
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');
    setOtpIdentifier('');
    setOtpCode('');
    setDemoOtpBanner(null);
    setOtpRequested(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        resetForms();
      } else if (mode === 'register') {
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          setSubmitting(false);
          return;
        }
        await registerAccount(fullName, email, password, phone);
        resetForms();
      } else if (!otpRequested) {
        const res = await requestOtpCode(otpIdentifier, fullName.trim() || undefined);
        setOtpRequested(true);
        if (res.demoOtp) {
          setDemoOtpBanner(res.demoOtp);
          setOtpCode(res.demoOtp);
        }
      } else {
        await verifyOtpSignIn(otpIdentifier, otpCode, fullName.trim() || undefined);
        resetForms();
      }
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
      title={
        mode === 'login'
          ? 'Sign in to Quick Pick'
          : mode === 'register'
            ? 'Create Customer Account'
            : 'Customer Demo OTP Sign In'
      }
      subtitle={
        mode === 'otp'
          ? 'Local demo verification code for customer phone or email login (no real SMS or email sent).'
          : 'Sign in or create your Quick Pick account to place and track pickup orders.'
      }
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
          data-testid="auth-tab-otp"
          onClick={() => {
            setMode('otp');
            setError(null);
          }}
          className={`flex-1 rounded-lg py-2 transition ${
            mode === 'otp' ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
          }`}
        >
          Demo OTP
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
        {mode === 'otp' ? (
          <>
            <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <strong>DEMO OTP MODE:</strong> Generates a local 6-digit test OTP in development without paid SMS/email delivery.
            </div>
            <Input
              id="auth-otp-identifier"
              label="Phone Number or Email"
              type="text"
              required
              value={otpIdentifier}
              onChange={(e) => setOtpIdentifier(e.target.value)}
              placeholder="+919876543210 or customer@quickpick.local"
            />
            {!otpRequested && (
              <Input
                id="auth-otp-fullname"
                label="Full Name (only if creating new account)"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Optional for existing customers"
              />
            )}
            {demoOtpBanner && (
              <div
                data-testid="otp-demo-code"
                className="rounded-xl border border-emerald-300/60 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
              >
                Development Demo OTP: <span className="font-mono text-sm">{demoOtpBanner}</span>
              </div>
            )}
            {otpRequested && (
              <Input
                id="auth-otp-code"
                label="Enter 6-digit OTP"
                type="text"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="123456"
              />
            )}
            {otpRequested && (
              <button
                type="button"
                onClick={() => {
                  setOtpRequested(false);
                  setDemoOtpBanner(null);
                  setOtpCode('');
                }}
                className="text-xs font-semibold text-brand hover:underline"
              >
                Use a different phone/email or request a new OTP
              </button>
            )}
          </>
        ) : (
          <>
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
              label={mode === 'login' ? 'Email or Phone Number' : 'Email'}
              type={mode === 'register' ? 'email' : 'text'}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={
                mode === 'login'
                  ? 'customer@quickpick.local or +919876543210'
                  : 'priya@example.com'
              }
            />

            {mode === 'register' && (
              <Input
                id="auth-phone"
                label="Mobile Phone Number"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
              />
            )}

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

            {mode === 'register' && (
              <Input
                id="auth-confirm-password"
                label="Confirm Password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
              />
            )}
          </>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <Button
          type="submit"
          disabled={submitting}
          data-testid={
            mode === 'otp'
              ? otpRequested
                ? 'otp-verify-btn'
                : 'otp-request-btn'
              : 'auth-submit-btn'
          }
          className="w-full"
        >
          {submitting
            ? 'Please wait...'
            : mode === 'login'
              ? 'Sign In'
              : mode === 'register'
                ? 'Create Account'
                : otpRequested
                  ? 'Verify Demo OTP & Sign In'
                  : 'Generate Demo OTP'}
        </Button>
      </form>
    </Dialog>
  );
}
