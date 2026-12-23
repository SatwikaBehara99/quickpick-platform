import {
  ProductModerationStatus,
  ShopStatus,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'crypto';
import * as path from 'path';
import {
  DEMO_BASE_CITIES,
  DEMO_BASE_MERCHANTS,
  DEMO_BASE_PRODUCTS,
  DEMO_BASE_SHOPS,
  DEMO_CUSTOMER_SPEC,
  DemoProductSpec,
  DemoShopSpec,
} from './demo-catalog';
import { VIZIANAGARAM_CITY, VIZIANAGARAM_MERCHANTS } from './vizianagaram-merchants';

export interface EntityInitCount {
  created: number;
  existing: number;
}

export interface CreatedDemoAccountCredential {
  role: UserRole;
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

export interface DemoInitReport {
  dryRun: boolean;
  cities: EntityInitCount;
  customers: EntityInitCount;
  merchants: EntityInitCount;
  shops: EntityInitCount;
  products: EntityInitCount;
  warnings: string[];
  createdCredentials: CreatedDemoAccountCredential[];
}

export interface DemoInitPrismaLike {
  city: {
    findUnique(args: {
      where: { id: string };
      select?: { id?: boolean };
    }): Promise<{ id: string } | null>;
    create(args: {
      data: {
        id: string;
        name: string;
        state: string;
        latitude: number;
        longitude: number;
        neighborhoods: string[];
      };
    }): Promise<{ id: string }>;
  };
  user: {
    findFirst(args: {
      where: {
        OR: Array<{ email?: string; phone?: string }>;
      };
      select: { id: true; email: true; role: true };
    }): Promise<{ id: string; email: string; role: UserRole } | null>;
    create(args: {
      data: {
        email: string;
        phone?: string;
        fullName: string;
        passwordHash: string;
        role: UserRole;
        isActive: boolean;
      };
      select: { id: true; email: true; role: true };
    }): Promise<{ id: string; email: string; role: UserRole }>;
  };
  shop: {
    findUnique(args: {
      where: { id: string };
      select?: { id?: boolean };
    }): Promise<{ id: string } | null>;
    create(args: {
      data: {
        id: string;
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
      };
    }): Promise<{ id: string }>;
  };
  product: {
    findUnique(args: {
      where: { id: string };
      select?: { id?: boolean };
    }): Promise<{ id: string } | null>;
    create(args: {
      data: {
        id: string;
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
      };
    }): Promise<{ id: string }>;
  };
}

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*-_';

/** Generates a unique >= 24-char cryptographically random password for each newly created demo user. */
export function generateStrongDemoPassword(): string {
  const prefix = [
    UPPER[randomInt(0, UPPER.length)],
    LOWER[randomInt(0, LOWER.length)],
    DIGITS[randomInt(0, DIGITS.length)],
    SYMBOLS[randomInt(0, SYMBOLS.length)],
  ].join('');
  const suffix = [
    UPPER[randomInt(0, UPPER.length)],
    SYMBOLS[randomInt(0, SYMBOLS.length)],
    DIGITS[randomInt(0, DIGITS.length)],
  ].join('');
  return `${prefix}${randomBytes(14).toString('base64url')}${suffix}`;
}

/** Ensures optional local credential export paths never land inside tracked code or public web directories. */
export function validateCredentialsOutPath(
  rawPath: string,
  repoRoot: string,
): string {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    throw new Error('--credentials-out requires a non-empty file path.');
  }

  const resolved = path.resolve(trimmed);
  const fileName = path.basename(resolved);
  if (!fileName.endsWith('.local.json')) {
    throw new Error(
      'Credentials output file must end with ".local.json" (for example .quickpick-prod-credentials.local.json).',
    );
  }

  const rel = path.relative(path.resolve(repoRoot), resolved).replace(/\\/g, '/');
  const blockedPrefixes = ['apps/', 'packages/', 'docs/', 'scripts/', '.git/'];
  if (
    blockedPrefixes.some((prefix) => rel === prefix.slice(0, -1) || rel.startsWith(prefix)) ||
    /\/(public|src|dist|\.next[^/]*)\b/i.test(`/${rel}`)
  ) {
    throw new Error(
      'Refusing to write demo credentials inside application, source, build, or public directories.',
    );
  }

  return resolved;
}

function buildCombinedCatalog() {
  const cities = [...DEMO_BASE_CITIES, VIZIANAGARAM_CITY];

  const merchants = [
    ...DEMO_BASE_MERCHANTS,
    ...VIZIANAGARAM_MERCHANTS.map((m) => ({
      email: m.email,
      phone: m.phone,
      fullName: m.fullName,
      role: UserRole.MERCHANT,
    })),
  ];

  const vzmShops: DemoShopSpec[] = VIZIANAGARAM_MERCHANTS.map((m) => ({
    id: m.shop.id,
    ownerEmail: m.email,
    cityId: VIZIANAGARAM_CITY.id,
    name: m.shop.name,
    neighborhood: m.shop.neighborhood,
    category: m.shop.category,
    tagline: m.shop.tagline,
    description: m.shop.description,
    address: m.shop.address,
    latitude: VIZIANAGARAM_CITY.latitude,
    longitude: VIZIANAGARAM_CITY.longitude,
    status: ShopStatus.APPROVED,
    isOpen: true,
    rating: 4.8,
    reviewCount: 48,
    prepMinutesMin: m.shop.prepMinutesMin,
    prepMinutesMax: m.shop.prepMinutesMax,
    openHours: m.shop.openHours,
    pickupInstructions: m.shop.pickupInstructions,
    accentGradient: m.shop.accentGradient,
  }));

  const shops = [...DEMO_BASE_SHOPS, ...vzmShops];

  const vzmProducts: DemoProductSpec[] = VIZIANAGARAM_MERCHANTS.flatMap((m) =>
    m.products.map((prod) => ({
      id: prod.id,
      shopId: m.shop.id,
      name: prod.name,
      category: prod.category,
      description: prod.description,
      priceMinor: prod.priceMinor,
      currency: 'INR',
      stockCount: prod.stockCount,
      isAvailable: true,
      unitLabel: prod.unitLabel,
      badge: prod.badge,
    })),
  );

  const products = [...DEMO_BASE_PRODUCTS, ...vzmProducts];

  return { cities, merchants, shops, products };
}

/**
 * Safely and idempotently creates missing Quick Pick demo cities, customer, merchants,
 * approved shops, and products without deleting, resetting, or modifying existing records.
 */
export async function initProductionDemoData(
  prisma: DemoInitPrismaLike,
  options: { dryRun?: boolean; bcryptRounds?: number } = {},
): Promise<DemoInitReport> {
  const dryRun = Boolean(options.dryRun);
  const bcryptRounds = options.bcryptRounds ?? 12;

  const { cities, merchants, shops, products } = buildCombinedCatalog();

  const report: DemoInitReport = {
    dryRun,
    cities: { created: 0, existing: 0 },
    customers: { created: 0, existing: 0 },
    merchants: { created: 0, existing: 0 },
    shops: { created: 0, existing: 0 },
    products: { created: 0, existing: 0 },
    warnings: [],
    createdCredentials: [],
  };

  for (const city of cities) {
    const existing = await prisma.city.findUnique({
      where: { id: city.id },
      select: { id: true },
    });
    if (existing) {
      report.cities.existing += 1;
      continue;
    }
    if (!dryRun) {
      await prisma.city.create({ data: city });
    }
    report.cities.created += 1;
  }

  // Ensure demo customer exists without overwriting any existing user/admin/password
  const customerLookupClauses: Array<{ email?: string; phone?: string }> = [
    { email: DEMO_CUSTOMER_SPEC.email },
  ];
  if (DEMO_CUSTOMER_SPEC.phone) {
    customerLookupClauses.push({ phone: DEMO_CUSTOMER_SPEC.phone });
  }
  const existingCustomer = await prisma.user.findFirst({
    where: { OR: customerLookupClauses },
    select: { id: true, email: true, role: true },
  });
  if (existingCustomer) {
    report.customers.existing += 1;
    if (existingCustomer.role !== UserRole.CUSTOMER) {
      report.warnings.push(
        `Preserved existing ${existingCustomer.role} account matching demo customer email/phone without modification.`,
      );
    }
  } else {
    if (!dryRun) {
      const password = generateStrongDemoPassword();
      const passwordHash = await bcrypt.hash(password, bcryptRounds);
      await prisma.user.create({
        data: {
          email: DEMO_CUSTOMER_SPEC.email,
          ...(DEMO_CUSTOMER_SPEC.phone ? { phone: DEMO_CUSTOMER_SPEC.phone } : {}),
          fullName: DEMO_CUSTOMER_SPEC.fullName,
          passwordHash,
          role: UserRole.CUSTOMER,
          isActive: true,
        },
        select: { id: true, email: true, role: true },
      });
      report.createdCredentials.push({
        role: UserRole.CUSTOMER,
        fullName: DEMO_CUSTOMER_SPEC.fullName,
        email: DEMO_CUSTOMER_SPEC.email,
        ...(DEMO_CUSTOMER_SPEC.phone ? { phone: DEMO_CUSTOMER_SPEC.phone } : {}),
        password,
      });
    }
    report.customers.created += 1;
  }

  // Ensure demo merchants exist without touching existing accounts or passwords
  const merchantIdsByEmail = new Map<string, string>();
  for (const merchant of merchants) {
    const clauses: Array<{ email?: string; phone?: string }> = [
      { email: merchant.email },
    ];
    if (merchant.phone) {
      clauses.push({ phone: merchant.phone });
    }
    const existing = await prisma.user.findFirst({
      where: { OR: clauses },
      select: { id: true, email: true, role: true },
    });
    if (existing) {
      report.merchants.existing += 1;
      if (existing.role === UserRole.MERCHANT) {
        merchantIdsByEmail.set(merchant.email, existing.id);
      } else {
        report.warnings.push(
          `Skipped merchant mapping for ${merchant.email}: existing account holds role ${existing.role}.`,
        );
      }
      continue;
    }

    if (dryRun) {
      merchantIdsByEmail.set(merchant.email, `dry-run:${merchant.email}`);
    } else {
      const password = generateStrongDemoPassword();
      const passwordHash = await bcrypt.hash(password, bcryptRounds);
      const created = await prisma.user.create({
        data: {
          email: merchant.email,
          ...(merchant.phone ? { phone: merchant.phone } : {}),
          fullName: merchant.fullName,
          passwordHash,
          role: UserRole.MERCHANT,
          isActive: true,
        },
        select: { id: true, email: true, role: true },
      });
      merchantIdsByEmail.set(merchant.email, created.id);
      report.createdCredentials.push({
        role: UserRole.MERCHANT,
        fullName: merchant.fullName,
        email: merchant.email,
        ...(merchant.phone ? { phone: merchant.phone } : {}),
        password,
      });
    }
    report.merchants.created += 1;
  }

  // Ensure approved demo shops exist
  const readyShopIds = new Set<string>();
  for (const { ownerEmail, ...shopData } of shops) {
    const existing = await prisma.shop.findUnique({
      where: { id: shopData.id },
      select: { id: true },
    });
    if (existing) {
      report.shops.existing += 1;
      readyShopIds.add(shopData.id);
      continue;
    }

    const ownerId = merchantIdsByEmail.get(ownerEmail);
    if (!ownerId) {
      report.warnings.push(
        `Skipped shop ${shopData.id} because merchant owner ${ownerEmail} was not attached.`,
      );
      continue;
    }

    if (!dryRun) {
      await prisma.shop.create({
        data: {
          ...shopData,
          ownerId,
          status: ShopStatus.APPROVED,
        },
      });
    }
    readyShopIds.add(shopData.id);
    report.shops.created += 1;
  }

  // Ensure approved products exist for ready shops
  for (const product of products) {
    const existing = await prisma.product.findUnique({
      where: { id: product.id },
      select: { id: true },
    });
    if (existing) {
      report.products.existing += 1;
      continue;
    }
    if (!readyShopIds.has(product.shopId)) {
      report.warnings.push(
        `Skipped product ${product.id} because parent shop ${product.shopId} is unavailable.`,
      );
      continue;
    }
    if (!dryRun) {
      await prisma.product.create({
        data: {
          ...product,
          moderationStatus: ProductModerationStatus.APPROVED,
        },
      });
    }
    report.products.created += 1;
  }

  return report;
}
