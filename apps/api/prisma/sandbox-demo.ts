import {
  ProductModerationStatus,
  ShopStatus,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  SANDBOX_CUSTOMER_EMAIL,
  SANDBOX_MERCHANT_EMAIL,
  SANDBOX_SHOP_ID,
} from '../src/config/demo-sandbox.config';
import { VIZIANAGARAM_CITY } from './vizianagaram-merchants';

export const SANDBOX_CUSTOMER_SPEC = {
  email: SANDBOX_CUSTOMER_EMAIL,
  phone: '+919000000101',
  fullName: 'Aarav Sandbox Customer',
  role: UserRole.CUSTOMER,
} as const;

export const SANDBOX_MERCHANT_SPEC = {
  email: SANDBOX_MERCHANT_EMAIL,
  phone: '+919000000202',
  fullName: 'Meera Sandbox Merchant',
  role: UserRole.MERCHANT,
} as const;

export const SANDBOX_SHOP_SPEC = {
  id: SANDBOX_SHOP_ID,
  cityId: VIZIANAGARAM_CITY.id,
  name: 'QuickPick Sandbox Store',
  neighborhood: 'Fort Junction',
  category: 'Grocery',
  tagline: 'Isolated recruiter sandbox store for live pickup workflow testing',
  description:
    'Dedicated evaluator storefront stocked for end-to-end Customer-to-Merchant order, preparation, and counter OTP pickup verification.',
  address: '101 Demo Plaza, Fort Junction, Vizianagaram',
  latitude: VIZIANAGARAM_CITY.latitude,
  longitude: VIZIANAGARAM_CITY.longitude,
  status: ShopStatus.APPROVED,
  isOpen: true,
  rating: 4.9,
  reviewCount: 64,
  prepMinutesMin: 10,
  prepMinutesMax: 15,
  openHours: '24 Hours (Demo Sandbox)',
  pickupInstructions: 'Counter 1 — Share your 6-digit pickup verification OTP.',
  accentGradient: 'from-blue-500/20 via-sky-500/10 to-indigo-500/10',
} as const;

export const SANDBOX_PRODUCTS_SPEC = [
  {
    id: 'prod-sbx-1',
    shopId: SANDBOX_SHOP_ID,
    name: 'Farm Fresh Toned Milk (1L)',
    category: 'Dairy & Essentials',
    description: 'Chilled daily toned milk reserved in-store for sandbox pickup tests.',
    priceMinor: 6400,
    currency: 'INR',
    stockCount: 500,
    isAvailable: true,
    moderationStatus: ProductModerationStatus.APPROVED,
    unitLabel: '1L pack',
    badge: 'Sandbox Pick',
  },
  {
    id: 'prod-sbx-2',
    shopId: SANDBOX_SHOP_ID,
    name: 'Multigrain Sandwich Loaf',
    category: 'Bakery',
    description: 'Freshly sliced multigrain loaf stocked for quick pre-order demos.',
    priceMinor: 7500,
    currency: 'INR',
    stockCount: 500,
    isAvailable: true,
    moderationStatus: ProductModerationStatus.APPROVED,
    unitLabel: '400g loaf',
    badge: 'In Stock',
  },
  {
    id: 'prod-sbx-3',
    shopId: SANDBOX_SHOP_ID,
    name: 'Vitamin B-Complex Supplement Pack',
    category: 'Vitamins & Wellness',
    description: 'OTC B-Complex wellness strip stocked for pharmacy/daily-needs demo flows.',
    priceMinor: 12000,
    currency: 'INR',
    stockCount: 500,
    isAvailable: true,
    moderationStatus: ProductModerationStatus.APPROVED,
    unitLabel: '15 tablets',
    badge: 'Verified',
  },
  {
    id: 'prod-sbx-4',
    shopId: SANDBOX_SHOP_ID,
    name: 'Organic Honey & Lemon Tea Box',
    category: 'Beverages',
    description: '25 tea bags ready for express pickup testing.',
    priceMinor: 14500,
    currency: 'INR',
    stockCount: 500,
    isAvailable: true,
    moderationStatus: ProductModerationStatus.APPROVED,
    unitLabel: 'Box of 25',
    badge: null,
  },
] as const;

export interface SandboxInitInput {
  customerPassword: string;
  merchantPassword: string;
  dryRun?: boolean;
  bcryptRounds?: number;
}

export interface SandboxInitReport {
  dryRun: boolean;
  cityEnsured: boolean;
  customerStatus: 'created' | 'updated' | 'dry-run';
  merchantStatus: 'created' | 'updated' | 'dry-run';
  shopStatus: 'created' | 'updated' | 'dry-run';
  productsUpserted: number;
}

export interface SandboxUserWriteData {
  email: string;
  phone?: string | null;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
}

export interface SandboxUserUpdateData {
  fullName: string;
  phone?: string | null;
  passwordHash: string;
  isActive: boolean;
}

export interface SandboxShopWriteData {
  ownerId: string;
  cityId: string;
  name: string;
  neighborhood: string;
  category: string;
  tagline: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  status: ShopStatus;
  isOpen: boolean;
  rating: number;
  reviewCount: number;
  prepMinutesMin: number;
  prepMinutesMax: number;
  openHours: string;
  pickupInstructions: string;
  accentGradient: string;
}

export interface SandboxProductWriteData {
  shopId: string;
  name: string;
  category: string;
  description: string;
  priceMinor: number;
  currency: string;
  stockCount: number;
  isAvailable: boolean;
  moderationStatus: ProductModerationStatus;
  unitLabel: string;
  badge: string | null;
}

export interface SandboxPrismaLike {
  city: {
    findUnique(args: { where: { id: string }; select?: { id?: boolean } }): Promise<{ id: string } | null>;
    create(args: { data: typeof VIZIANAGARAM_CITY }): Promise<{ id: string }>;
  };
  user: {
    findUnique(args: {
      where: { email: string };
      select?: { id?: boolean; role?: boolean };
    }): Promise<{ id: string; role?: string } | null>;
    create(args: { data: SandboxUserWriteData; select: { id: true } }): Promise<{ id: string }>;
    update(args: {
      where: { id: string };
      data: SandboxUserUpdateData;
      select: { id: true };
    }): Promise<{ id: string }>;
  };
  shop: {
    findUnique(args: { where: { id: string }; select?: { id?: boolean } }): Promise<{ id: string } | null>;
    create(args: { data: SandboxShopWriteData & { id: string } }): Promise<unknown>;
    update(args: { where: { id: string }; data: SandboxShopWriteData }): Promise<unknown>;
  };
  product: {
    upsert(args: {
      where: { id: string };
      update: SandboxProductWriteData;
      create: SandboxProductWriteData & { id: string };
    }): Promise<unknown>;
  };
}

export function validateSandboxPassword(password: string, label: string): string {
  const trimmed = password ?? '';
  if (trimmed.length < 10 || trimmed.length > 72) {
    throw new Error(`${label} password must be between 10 and 72 characters.`);
  }
  const hasLetter = /[A-Za-z]/.test(trimmed);
  const hasDigit = /\d/.test(trimmed);
  if (!hasLetter || !hasDigit) {
    throw new Error(`${label} password must include both letters and numbers.`);
  }
  return trimmed;
}

/**
 * Safely provisions or refreshes ONLY the isolated QuickPick sandbox customer, sandbox merchant,
 * sandbox storefront, and 4 high-stock sandbox products without touching any other records.
 */
export async function initSandboxDemoData(
  prisma: SandboxPrismaLike,
  input: SandboxInitInput,
): Promise<SandboxInitReport> {
  const dryRun = Boolean(input.dryRun);
  const bcryptRounds = input.bcryptRounds ?? 12;
  const customerPw = validateSandboxPassword(input.customerPassword, 'Sandbox customer');
  const merchantPw = validateSandboxPassword(input.merchantPassword, 'Sandbox merchant');

  const city = await prisma.city.findUnique({
    where: { id: VIZIANAGARAM_CITY.id },
    select: { id: true },
  });
  let cityEnsured = Boolean(city);
  if (!city && !dryRun) {
    await prisma.city.create({ data: VIZIANAGARAM_CITY });
    cityEnsured = true;
  }

  const existingCustomer = await prisma.user.findUnique({
    where: { email: SANDBOX_CUSTOMER_SPEC.email },
    select: { id: true, role: true },
  });
  if (existingCustomer && existingCustomer.role !== UserRole.CUSTOMER) {
    throw new Error(
      `Refusing to overwrite non-CUSTOMER account for ${SANDBOX_CUSTOMER_SPEC.email}.`,
    );
  }

  const existingMerchant = await prisma.user.findUnique({
    where: { email: SANDBOX_MERCHANT_SPEC.email },
    select: { id: true, role: true },
  });
  if (existingMerchant && existingMerchant.role !== UserRole.MERCHANT) {
    throw new Error(
      `Refusing to overwrite non-MERCHANT account for ${SANDBOX_MERCHANT_SPEC.email}.`,
    );
  }

  if (dryRun) {
    return {
      dryRun: true,
      cityEnsured,
      customerStatus: 'dry-run',
      merchantStatus: 'dry-run',
      shopStatus: 'dry-run',
      productsUpserted: SANDBOX_PRODUCTS_SPEC.length,
    };
  }

  const [customerHash, merchantHash] = await Promise.all([
    bcrypt.hash(customerPw, bcryptRounds),
    bcrypt.hash(merchantPw, bcryptRounds),
  ]);

  let customerStatus: 'created' | 'updated';
  if (existingCustomer) {
    await prisma.user.update({
      where: { id: existingCustomer.id },
      data: {
        fullName: SANDBOX_CUSTOMER_SPEC.fullName,
        phone: SANDBOX_CUSTOMER_SPEC.phone,
        passwordHash: customerHash,
        isActive: true,
      },
      select: { id: true },
    });
    customerStatus = 'updated';
  } else {
    await prisma.user.create({
      data: {
        email: SANDBOX_CUSTOMER_SPEC.email,
        phone: SANDBOX_CUSTOMER_SPEC.phone,
        fullName: SANDBOX_CUSTOMER_SPEC.fullName,
        passwordHash: customerHash,
        role: UserRole.CUSTOMER,
        isActive: true,
      },
      select: { id: true },
    });
    customerStatus = 'created';
  }

  let merchantId: string;
  let merchantStatus: 'created' | 'updated';
  if (existingMerchant) {
    const updated = await prisma.user.update({
      where: { id: existingMerchant.id },
      data: {
        fullName: SANDBOX_MERCHANT_SPEC.fullName,
        phone: SANDBOX_MERCHANT_SPEC.phone,
        passwordHash: merchantHash,
        isActive: true,
      },
      select: { id: true },
    });
    merchantId = updated.id;
    merchantStatus = 'updated';
  } else {
    const created = await prisma.user.create({
      data: {
        email: SANDBOX_MERCHANT_SPEC.email,
        phone: SANDBOX_MERCHANT_SPEC.phone,
        fullName: SANDBOX_MERCHANT_SPEC.fullName,
        passwordHash: merchantHash,
        role: UserRole.MERCHANT,
        isActive: true,
      },
      select: { id: true },
    });
    merchantId = created.id;
    merchantStatus = 'created';
  }

  const existingShop = await prisma.shop.findUnique({
    where: { id: SANDBOX_SHOP_SPEC.id },
    select: { id: true },
  });
  let shopStatus: 'created' | 'updated';
  if (existingShop) {
    const { id: _id, ...shopUpdateData } = SANDBOX_SHOP_SPEC;
    await prisma.shop.update({
      where: { id: SANDBOX_SHOP_SPEC.id },
      data: {
        ...shopUpdateData,
        ownerId: merchantId,
      },
    });
    shopStatus = 'updated';
  } else {
    await prisma.shop.create({
      data: {
        ...SANDBOX_SHOP_SPEC,
        ownerId: merchantId,
      },
    });
    shopStatus = 'created';
  }

  for (const product of SANDBOX_PRODUCTS_SPEC) {
    const { id: _prodId, ...prodUpdateData } = product;
    await prisma.product.upsert({
      where: { id: product.id },
      update: prodUpdateData,
      create: { ...product },
    });
  }

  return {
    dryRun: false,
    cityEnsured: true,
    customerStatus,
    merchantStatus,
    shopStatus,
    productsUpserted: SANDBOX_PRODUCTS_SPEC.length,
  };
}
