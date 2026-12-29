import { ConfigService } from '@nestjs/config';

export const SANDBOX_CUSTOMER_EMAIL = 'demo.customer@quickpick.local';
export const SANDBOX_MERCHANT_EMAIL = 'demo.merchant@quickpick.local';
export const SANDBOX_SHOP_ID = 'shop-quickpick-sandbox';

export const SANDBOX_CORE_PRODUCT_IDS = new Set([
  'prod-sbx-1',
  'prod-sbx-2',
  'prod-sbx-3',
  'prod-sbx-4',
]);

export const SANDBOX_MAX_PRODUCTS = 25;

function parseEmailList(raw?: string | null): string[] {
  return (raw ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Resolves protected sandbox merchant emails (defaulting to the dedicated sandbox account
 * plus any additional comma-separated entries from DEMO_SANDBOX_MERCHANT_EMAILS).
 */
export function resolveSandboxMerchantEmails(
  configService?: ConfigService,
): Set<string> {
  const configured = configService?.get<string>('DEMO_SANDBOX_MERCHANT_EMAILS');
  const raw = configured ?? process.env.DEMO_SANDBOX_MERCHANT_EMAILS;
  return new Set([SANDBOX_MERCHANT_EMAIL, ...parseEmailList(raw)]);
}

/**
 * Resolves protected sandbox customer emails (defaulting to the dedicated sandbox customer
 * plus any additional comma-separated entries from DEMO_SANDBOX_CUSTOMER_EMAILS).
 */
export function resolveSandboxCustomerEmails(
  configService?: ConfigService,
): Set<string> {
  const configured = configService?.get<string>('DEMO_SANDBOX_CUSTOMER_EMAILS');
  const raw = configured ?? process.env.DEMO_SANDBOX_CUSTOMER_EMAILS;
  return new Set([SANDBOX_CUSTOMER_EMAIL, ...parseEmailList(raw)]);
}

/** Resolves protected sandbox shop IDs. */
export function resolveSandboxShopIds(configService?: ConfigService): Set<string> {
  const configured = configService?.get<string>('DEMO_SANDBOX_SHOP_IDS');
  const raw = configured ?? process.env.DEMO_SANDBOX_SHOP_IDS;
  const extras = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return new Set([SANDBOX_SHOP_ID, ...extras]);
}

export function isSandboxMerchantEmail(
  email?: string | null,
  configService?: ConfigService,
): boolean {
  if (!email) return false;
  return resolveSandboxMerchantEmails(configService).has(email.trim().toLowerCase());
}

export function isSandboxCustomerEmail(
  email?: string | null,
  configService?: ConfigService,
): boolean {
  if (!email) return false;
  return resolveSandboxCustomerEmails(configService).has(email.trim().toLowerCase());
}

export function isSandboxAccountEmail(
  email?: string | null,
  configService?: ConfigService,
): boolean {
  return (
    isSandboxMerchantEmail(email, configService) ||
    isSandboxCustomerEmail(email, configService)
  );
}

export function isSandboxShopId(
  shopId?: string | null,
  configService?: ConfigService,
): boolean {
  if (!shopId) return false;
  return resolveSandboxShopIds(configService).has(shopId.trim());
}
