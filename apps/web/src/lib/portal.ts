export type PortalMode = 'customer' | 'merchant' | 'admin';

export const PORTAL_URLS = {
  customer: process.env.NEXT_PUBLIC_CUSTOMER_URL ?? 'http://localhost:3000',
  merchant: process.env.NEXT_PUBLIC_MERCHANT_URL ?? 'http://localhost:3001',
  admin: process.env.NEXT_PUBLIC_ADMIN_URL ?? 'http://localhost:3002',
} as const;

export function getConfiguredPortalMode(): PortalMode | null {
  const raw = process.env.NEXT_PUBLIC_PORTAL_MODE?.trim().toLowerCase();
  if (raw === 'customer' || raw === 'merchant' || raw === 'admin') {
    return raw;
  }
  return null;
}

export function resolvePortalFromPortOrPath(
  pathname: string,
  port?: string | null,
): PortalMode {
  const configured = getConfiguredPortalMode();
  if (configured) return configured;

  if (port === '3001') return 'merchant';
  if (port === '3002') return 'admin';
  if (pathname.startsWith('/merchant')) return 'merchant';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'customer';
}

