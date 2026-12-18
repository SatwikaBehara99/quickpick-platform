import { AuthResponse, UserRole, UserSummary } from '@quickpick/shared-types';
import { PortalMode } from './portal';

export interface PortalAuthSession {
  token: string | null;
  user: UserSummary | null;
  loading: boolean;
}

export type PortalSessionsState = Record<PortalMode, PortalAuthSession>;

export interface TokenStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const LEGACY_TOKEN_STORAGE_KEY = 'quickpick_access_token';

export const PORTAL_TOKEN_STORAGE_KEYS: Record<PortalMode, string> = {
  customer: 'quickpick_customer_access_token',
  merchant: 'quickpick_merchant_access_token',
  admin: 'quickpick_admin_access_token',
};

export const PORTAL_EXPECTED_ROLE: Record<PortalMode, UserRole> = {
  customer: UserRole.CUSTOMER,
  merchant: UserRole.MERCHANT,
  admin: UserRole.ADMIN,
};

export const ALL_PORTAL_MODES: readonly PortalMode[] = ['customer', 'merchant', 'admin'];

export function createInitialPortalSessions(loading = true): PortalSessionsState {
  return {
    customer: { token: null, user: null, loading },
    merchant: { token: null, user: null, loading },
    admin: { token: null, user: null, loading },
  };
}

export function isRoleAllowedForPortal(role: UserRole, portal: PortalMode): boolean {
  return role === PORTAL_EXPECTED_ROLE[portal];
}

export function readPortalToken(
  portal: PortalMode,
  storage?: TokenStorageLike | null,
): string | null {
  if (!storage) return null;
  try {
    const token = storage.getItem(PORTAL_TOKEN_STORAGE_KEYS[portal]);
    return token && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

export function clearLegacySharedToken(storage?: TokenStorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Applies a login/registration result exclusively to `targetPortal` without affecting
 * sessions in any other portal. Only persists tokens when the authenticated role matches
 * the portal's required role so cross-role tokens are never stored across reloads.
 */
export function applyPortalAuthSuccess(
  prev: PortalSessionsState,
  targetPortal: PortalMode,
  auth: AuthResponse,
  storage?: TokenStorageLike | null,
): PortalSessionsState {
  const roleMatches = isRoleAllowedForPortal(auth.user.role, targetPortal);

  if (storage) {
    try {
      if (roleMatches) {
        storage.setItem(PORTAL_TOKEN_STORAGE_KEYS[targetPortal], auth.accessToken);
      } else {
        storage.removeItem(PORTAL_TOKEN_STORAGE_KEYS[targetPortal]);
      }
    } catch {
      // ignore storage errors
    }
  }

  return {
    ...prev,
    [targetPortal]: {
      token: roleMatches ? auth.accessToken : null,
      user: auth.user,
      loading: false,
    },
  };
}

/**
 * Signs out ONLY `targetPortal`, clearing its storage key while preserving
 * authenticated sessions in the other two portals.
 */
export function applyPortalSignOut(
  prev: PortalSessionsState,
  targetPortal: PortalMode,
  storage?: TokenStorageLike | null,
): PortalSessionsState {
  if (storage) {
    try {
      storage.removeItem(PORTAL_TOKEN_STORAGE_KEYS[targetPortal]);
    } catch {
      // ignore storage errors
    }
  }

  return {
    ...prev,
    [targetPortal]: {
      token: null,
      user: null,
      loading: false,
    },
  };
}

/**
 * Applies a hydrated `fetchMe` user for a single portal, clearing that portal's
 * stored token if the server reports a role that does not belong to `targetPortal`.
 */
export function applyPortalHydrationSuccess(
  prev: PortalSessionsState,
  targetPortal: PortalMode,
  token: string,
  user: UserSummary,
  storage?: TokenStorageLike | null,
): PortalSessionsState {
  if (!isRoleAllowedForPortal(user.role, targetPortal)) {
    return applyPortalSignOut(prev, targetPortal, storage);
  }

  return {
    ...prev,
    [targetPortal]: {
      token,
      user,
      loading: false,
    },
  };
}

export function applyPortalHydrationError(
  prev: PortalSessionsState,
  targetPortal: PortalMode,
  storedToken: string,
  isAuthError: boolean,
  storage?: TokenStorageLike | null,
): PortalSessionsState {
  if (isAuthError) {
    return applyPortalSignOut(prev, targetPortal, storage);
  }

  // Preserve token on transient API/network failures so session isn't dropped
  return {
    ...prev,
    [targetPortal]: {
      ...prev[targetPortal],
      token: storedToken,
      loading: false,
    },
  };
}
