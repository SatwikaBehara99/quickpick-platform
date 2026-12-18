import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthResponse, UserRole, UserSummary } from '@quickpick/shared-types';
import { getPortalNavigationUrl } from '../src/lib/portal';
import {
  applyPortalAuthSuccess,
  applyPortalHydrationError,
  applyPortalHydrationSuccess,
  applyPortalSignOut,
  clearLegacySharedToken,
  createInitialPortalSessions,
  isRoleAllowedForPortal,
  LEGACY_TOKEN_STORAGE_KEY,
  PORTAL_TOKEN_STORAGE_KEYS,
  readPortalToken,
  TokenStorageLike,
} from '../src/lib/portal-auth';

function createMemoryStorage(initial: Record<string, string> = {}): TokenStorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function makeUser(role: UserRole, email: string): UserSummary {
  return {
    id: `${role.toLowerCase()}-1`,
    email,
    fullName: `${role} User`,
    role,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeAuth(role: UserRole, email: string, accessToken: string): AuthResponse {
  return {
    accessToken,
    user: makeUser(role, email),
  };
}

test('admin, merchant, and customer maintain isolated sessions in the same browser storage', () => {
  const storage = createMemoryStorage();
  let state = createInitialPortalSessions(false);

  state = applyPortalAuthSuccess(
    state,
    'customer',
    makeAuth(UserRole.CUSTOMER, 'cust@example.com', 'tok-cust'),
    storage,
  );
  assert.equal(state.customer.token, 'tok-cust');
  assert.equal(state.merchant.token, null);
  assert.equal(state.admin.token, null);

  state = applyPortalAuthSuccess(
    state,
    'merchant',
    makeAuth(UserRole.MERCHANT, 'merch@example.com', 'tok-merch'),
    storage,
  );
  assert.equal(state.customer.token, 'tok-cust');
  assert.equal(state.merchant.token, 'tok-merch');
  assert.equal(state.admin.token, null);

  state = applyPortalAuthSuccess(
    state,
    'admin',
    makeAuth(UserRole.ADMIN, 'admin@example.com', 'tok-admin'),
    storage,
  );
  assert.equal(state.customer.token, 'tok-cust');
  assert.equal(state.merchant.token, 'tok-merch');
  assert.equal(state.admin.token, 'tok-admin');

  assert.equal(readPortalToken('customer', storage), 'tok-cust');
  assert.equal(readPortalToken('merchant', storage), 'tok-merch');
  assert.equal(readPortalToken('admin', storage), 'tok-admin');
});

test('logging out of one portal preserves the remaining two portal sessions', () => {
  const storage = createMemoryStorage();
  let state = createInitialPortalSessions(false);
  state = applyPortalAuthSuccess(
    state,
    'customer',
    makeAuth(UserRole.CUSTOMER, 'cust@example.com', 'tok-cust'),
    storage,
  );
  state = applyPortalAuthSuccess(
    state,
    'merchant',
    makeAuth(UserRole.MERCHANT, 'merch@example.com', 'tok-merch'),
    storage,
  );
  state = applyPortalAuthSuccess(
    state,
    'admin',
    makeAuth(UserRole.ADMIN, 'admin@example.com', 'tok-admin'),
    storage,
  );

  // Sign out Admin -> Customer and Merchant stay authenticated
  state = applyPortalSignOut(state, 'admin', storage);
  assert.equal(state.admin.token, null);
  assert.equal(state.admin.user, null);
  assert.equal(readPortalToken('admin', storage), null);
  assert.equal(state.customer.token, 'tok-cust');
  assert.equal(readPortalToken('customer', storage), 'tok-cust');
  assert.equal(state.merchant.token, 'tok-merch');
  assert.equal(readPortalToken('merchant', storage), 'tok-merch');

  // Sign out Merchant -> Customer still stays authenticated
  state = applyPortalSignOut(state, 'merchant', storage);
  assert.equal(state.merchant.token, null);
  assert.equal(readPortalToken('merchant', storage), null);
  assert.equal(state.customer.token, 'tok-cust');
  assert.equal(readPortalToken('customer', storage), 'tok-cust');

  // Sign out Customer -> all three cleared
  state = applyPortalSignOut(state, 'customer', storage);
  assert.equal(state.customer.token, null);
  assert.equal(readPortalToken('customer', storage), null);
});

test('wrong-role login does not persist JWT or disturb other portals', () => {
  const storage = createMemoryStorage();
  let state = createInitialPortalSessions(false);

  state = applyPortalAuthSuccess(
    state,
    'customer',
    makeAuth(UserRole.CUSTOMER, 'cust@example.com', 'tok-cust'),
    storage,
  );

  // Customer attempts to log into Admin -> admin keeps user for gate message only, no persisted token, customer untouched
  state = applyPortalAuthSuccess(
    state,
    'admin',
    makeAuth(UserRole.CUSTOMER, 'cust@example.com', 'tok-cust-wrong'),
    storage,
  );
  assert.equal(state.admin.token, null);
  assert.equal(state.admin.user?.role, UserRole.CUSTOMER);
  assert.equal(storage.getItem(PORTAL_TOKEN_STORAGE_KEYS.admin), null);
  assert.equal(state.customer.token, 'tok-cust');
  assert.equal(storage.getItem(PORTAL_TOKEN_STORAGE_KEYS.customer), 'tok-cust');

  // Clearing blocked admin account preserves customer
  state = applyPortalSignOut(state, 'admin', storage);
  assert.equal(state.admin.user, null);
  assert.equal(state.customer.token, 'tok-cust');
});

test('hydration rejects tampered cross-role tokens and preserves valid sessions on transient errors', () => {
  const storage = createMemoryStorage({
    [PORTAL_TOKEN_STORAGE_KEYS.merchant]: 'tampered-cust-token',
    [PORTAL_TOKEN_STORAGE_KEYS.admin]: 'valid-admin-token',
    [LEGACY_TOKEN_STORAGE_KEY]: 'legacy-shared-token',
  });

  clearLegacySharedToken(storage);
  assert.equal(storage.getItem(LEGACY_TOKEN_STORAGE_KEY), null);

  let state = createInitialPortalSessions(true);
  state = applyPortalHydrationSuccess(
    state,
    'merchant',
    'tampered-cust-token',
    makeUser(UserRole.CUSTOMER, 'cust@example.com'),
    storage,
  );
  assert.equal(state.merchant.token, null);
  assert.equal(state.merchant.user, null);
  assert.equal(readPortalToken('merchant', storage), null);

  // Transient network outage keeps admin token safely
  state = applyPortalHydrationError(state, 'admin', 'valid-admin-token', false, storage);
  assert.equal(state.admin.token, 'valid-admin-token');
  assert.equal(readPortalToken('admin', storage), 'valid-admin-token');

  // 401/403 clears only admin token
  state = applyPortalHydrationError(state, 'admin', 'valid-admin-token', true, storage);
  assert.equal(state.admin.token, null);
  assert.equal(readPortalToken('admin', storage), null);
});

test('role guard helper enforces strict 1:1 portal roles', () => {
  assert.equal(isRoleAllowedForPortal(UserRole.CUSTOMER, 'customer'), true);
  assert.equal(isRoleAllowedForPortal(UserRole.MERCHANT, 'customer'), false);
  assert.equal(isRoleAllowedForPortal(UserRole.ADMIN, 'customer'), false);

  assert.equal(isRoleAllowedForPortal(UserRole.MERCHANT, 'merchant'), true);
  assert.equal(isRoleAllowedForPortal(UserRole.CUSTOMER, 'merchant'), false);
  assert.equal(isRoleAllowedForPortal(UserRole.ADMIN, 'merchant'), false);

  assert.equal(isRoleAllowedForPortal(UserRole.ADMIN, 'admin'), true);
  assert.equal(isRoleAllowedForPortal(UserRole.CUSTOMER, 'admin'), false);
  assert.equal(isRoleAllowedForPortal(UserRole.MERCHANT, 'admin'), false);
});

test('getPortalNavigationUrl avoids hardcoded localhost URLs in single-origin deployments', () => {
  assert.equal(getPortalNavigationUrl('customer', null), '/customer');
  assert.equal(getPortalNavigationUrl('merchant', null), '/merchant');
  assert.equal(getPortalNavigationUrl('admin', null), '/admin');

  // Split-port local development (3001/3002) still routes back to :3000 when unconfigured
  assert.equal(getPortalNavigationUrl('customer', '3001'), 'http://localhost:3000');
  assert.equal(getPortalNavigationUrl('customer', '3002'), 'http://localhost:3000');
});
