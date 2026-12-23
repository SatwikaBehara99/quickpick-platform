import {
  ProductModerationStatus,
  ShopStatus,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as path from 'path';
import { assertSeedAllowed } from './bootstrap-admin.lib';
import {
  DEMO_BASE_CITIES,
  DEMO_BASE_MERCHANTS,
  DEMO_BASE_PRODUCTS,
  DEMO_BASE_SHOPS,
} from './demo-catalog';
import {
  DemoInitPrismaLike,
  generateStrongDemoPassword,
  initProductionDemoData,
  validateCredentialsOutPath,
} from './init-demo.lib';
import { VIZIANAGARAM_MERCHANTS } from './vizianagaram-merchants';

interface InMemoryUser {
  id: string;
  email: string;
  phone?: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
}

function createInMemoryPrisma(initialUsers: InMemoryUser[] = []) {
  const cities = new Map<string, { id: string }>();
  const users = new Map<string, InMemoryUser>();
  const shops = new Map<
    string,
    { id: string; ownerId: string; status: ShopStatus }
  >();
  const products = new Map<
    string,
    { id: string; shopId: string; moderationStatus: ProductModerationStatus }
  >();

  for (const user of initialUsers) {
    users.set(user.id, { ...user });
  }

  let seq = 1;

  const prisma: DemoInitPrismaLike = {
    city: {
      findUnique: async ({ where }) => cities.get(where.id) ?? null,
      create: async ({ data }) => {
        if (cities.has(data.id)) {
          throw new Error(`Duplicate city ${data.id}`);
        }
        cities.set(data.id, { id: data.id });
        return { id: data.id };
      },
    },
    user: {
      findFirst: async ({ where }) => {
        for (const u of users.values()) {
          const matched = where.OR.some(
            (clause) =>
              (clause.email && u.email === clause.email) ||
              (clause.phone && u.phone === clause.phone),
          );
          if (matched) {
            return { id: u.id, email: u.email, role: u.role };
          }
        }
        return null;
      },
      create: async ({ data }) => {
        for (const existing of users.values()) {
          if (existing.email === data.email) {
            throw new Error(`Duplicate email ${data.email}`);
          }
          if (data.phone && existing.phone === data.phone) {
            throw new Error(`Duplicate phone ${data.phone}`);
          }
        }
        const id = `user-${seq++}`;
        const created: InMemoryUser = {
          id,
          email: data.email,
          phone: data.phone,
          fullName: data.fullName,
          passwordHash: data.passwordHash,
          role: data.role,
          isActive: data.isActive,
        };
        users.set(id, created);
        return { id: created.id, email: created.email, role: created.role };
      },
    },
    shop: {
      findUnique: async ({ where }) => shops.get(where.id) ?? null,
      create: async ({ data }) => {
        if (shops.has(data.id)) {
          throw new Error(`Duplicate shop ${data.id}`);
        }
        shops.set(data.id, {
          id: data.id,
          ownerId: data.ownerId,
          status: data.status,
        });
        return { id: data.id };
      },
    },
    product: {
      findUnique: async ({ where }) => products.get(where.id) ?? null,
      create: async ({ data }) => {
        if (products.has(data.id)) {
          throw new Error(`Duplicate product ${data.id}`);
        }
        products.set(data.id, {
          id: data.id,
          shopId: data.shopId,
          moderationStatus: data.moderationStatus,
        });
        return { id: data.id };
      },
    },
  };

  return { prisma, cities, users, shops, products };
}

describe('Production Demo Initialization (init-demo)', () => {
  const expectedCitiesCount = DEMO_BASE_CITIES.length + 1;
  const expectedMerchantsCount =
    DEMO_BASE_MERCHANTS.length + VIZIANAGARAM_MERCHANTS.length;
  const expectedShopsCount =
    DEMO_BASE_SHOPS.length + VIZIANAGARAM_MERCHANTS.length;
  const expectedProductsCount =
    DEMO_BASE_PRODUCTS.length +
    VIZIANAGARAM_MERCHANTS.reduce((sum, m) => sum + m.products.length, 0);

  it('keeps assertSeedAllowed blocking development seed.ts in production', () => {
    expect(() => assertSeedAllowed('production')).toThrow(/production/i);
  });

  it('generates strong unique passwords never matching QuickPick@2026', () => {
    const generated = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      const pw = generateStrongDemoPassword();
      expect(pw).not.toBe('QuickPick@2026');
      expect(pw.length).toBeGreaterThanOrEqual(20);
      expect(/[A-Z]/.test(pw)).toBe(true);
      expect(/[a-z]/.test(pw)).toBe(true);
      expect(/\d/.test(pw)).toBe(true);
      expect(/[^A-Za-z0-9\s]/.test(pw)).toBe(true);
      generated.add(pw);
    }
    expect(generated.size).toBe(20);
  });

  it('preserves existing production ADMIN and idempotently restores missing demo records', async () => {
    const existingAdmin: InMemoryUser = {
      id: 'prod-admin-1',
      email: 'ops-admin@quickpick.example',
      fullName: 'Production Admin',
      passwordHash: '$2b$12$existingProdAdminHashValuePreserved',
      role: UserRole.ADMIN,
      isActive: true,
    };

    const db = createInMemoryPrisma([existingAdmin]);

    // First run on DB containing only existing production admin (use cost 4 in unit tests for speed)
    const first = await initProductionDemoData(db.prisma, { bcryptRounds: 4 });

    expect(first.dryRun).toBe(false);
    expect(first.warnings).toEqual([]);
    expect(first.cities).toEqual({ created: expectedCitiesCount, existing: 0 });
    expect(first.customers).toEqual({ created: 1, existing: 0 });
    expect(first.merchants).toEqual({
      created: expectedMerchantsCount,
      existing: 0,
    });
    expect(first.shops).toEqual({ created: expectedShopsCount, existing: 0 });
    expect(first.products).toEqual({
      created: expectedProductsCount,
      existing: 0,
    });

    // Preserved existing admin & never created admin@quickpick.local or any extra ADMIN
    const allUsers = Array.from(db.users.values());
    const admins = allUsers.filter((u) => u.role === UserRole.ADMIN);
    expect(admins).toHaveLength(1);
    expect(admins[0]).toEqual(existingAdmin);
    expect(allUsers.some((u) => u.email === 'admin@quickpick.local')).toBe(
      false,
    );

    // Every new account received a unique bcrypt-hashed password != QuickPick@2026
    const uniquePasswords = new Set(
      first.createdCredentials.map((c) => c.password),
    );
    expect(first.createdCredentials).toHaveLength(1 + expectedMerchantsCount);
    expect(uniquePasswords.size).toBe(1 + expectedMerchantsCount);
    for (const cred of first.createdCredentials) {
      expect(cred.password).not.toBe('QuickPick@2026');
      const stored = allUsers.find((u) => u.email === cred.email);
      expect(stored).toBeDefined();
      expect(await bcrypt.compare(cred.password, stored!.passwordHash)).toBe(
        true,
      );
    }

    // All created shops and products are approved
    for (const shop of db.shops.values()) {
      expect(shop.status).toBe(ShopStatus.APPROVED);
    }
    for (const product of db.products.values()) {
      expect(product.moderationStatus).toBe(ProductModerationStatus.APPROVED);
    }

    // Second run is strictly idempotent: creates 0, preserves all passwords & entities
    const hashSnapshot = new Map(
      allUsers.map((u) => [u.id, u.passwordHash]),
    );
    const second = await initProductionDemoData(db.prisma, { bcryptRounds: 4 });
    expect(second.warnings).toEqual([]);
    expect(second.cities).toEqual({ created: 0, existing: expectedCitiesCount });
    expect(second.customers).toEqual({ created: 0, existing: 1 });
    expect(second.merchants).toEqual({
      created: 0,
      existing: expectedMerchantsCount,
    });
    expect(second.shops).toEqual({ created: 0, existing: expectedShopsCount });
    expect(second.products).toEqual({
      created: 0,
      existing: expectedProductsCount,
    });
    expect(second.createdCredentials).toEqual([]);
    for (const [id, user] of db.users.entries()) {
      expect(user.passwordHash).toBe(hashSnapshot.get(id));
    }
  });

  it('supports dryRun without writing records or generating credentials', async () => {
    const db = createInMemoryPrisma();
    const dry = await initProductionDemoData(db.prisma, { dryRun: true });

    expect(dry.dryRun).toBe(true);
    expect(dry.cities.created).toBe(expectedCitiesCount);
    expect(dry.customers.created).toBe(1);
    expect(dry.merchants.created).toBe(expectedMerchantsCount);
    expect(dry.shops.created).toBe(expectedShopsCount);
    expect(dry.products.created).toBe(expectedProductsCount);
    expect(dry.createdCredentials).toEqual([]);
    expect(db.cities.size).toBe(0);
    expect(db.users.size).toBe(0);
    expect(db.shops.size).toBe(0);
    expect(db.products.size).toBe(0);
  });

  it('protects an existing non-merchant account sharing a demo email/phone', async () => {
    const collidingAdmin: InMemoryUser = {
      id: 'existing-admin',
      email: 'baker@quickpick.local',
      fullName: 'Preserved Account',
      passwordHash: '$2b$12$doNotTouch',
      role: UserRole.ADMIN,
      isActive: true,
    };
    const db = createInMemoryPrisma([collidingAdmin]);

    const report = await initProductionDemoData(db.prisma, { bcryptRounds: 4 });
    expect(db.users.get('existing-admin')?.passwordHash).toBe('$2b$12$doNotTouch');
    expect(
      report.warnings.some((w) => w.includes('baker@quickpick.local')),
    ).toBe(true);
  });

  it('validates credentials output paths to keep secrets out of public and source dirs', () => {
    const repoRoot = path.resolve(__dirname, '../../..');
    expect(() =>
      validateCredentialsOutPath('creds.json', repoRoot),
    ).toThrow(/\.local\.json/);
    expect(() =>
      validateCredentialsOutPath(
        path.join(repoRoot, 'apps/web/public/demo.local.json'),
        repoRoot,
      ),
    ).toThrow(/Refusing/);
    expect(() =>
      validateCredentialsOutPath(
        path.join(repoRoot, 'apps/api/prisma/demo.local.json'),
        repoRoot,
      ),
    ).toThrow(/Refusing/);

    const valid = validateCredentialsOutPath(
      path.join(repoRoot, '.quickpick-prod-credentials.local.json'),
      repoRoot,
    );
    expect(path.basename(valid)).toBe('.quickpick-prod-credentials.local.json');
  });
});
