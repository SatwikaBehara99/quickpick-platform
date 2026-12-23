import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';
import { assertSeedAllowed } from './bootstrap-admin.lib';
import {
  DEMO_BASE_CITIES,
  DEMO_BASE_MERCHANTS,
  DEMO_BASE_PRODUCTS,
  DEMO_BASE_SHOPS,
  DEMO_CUSTOMER_SPEC,
} from './demo-catalog';
import {
  seedVizianagaramDemoEnvironment,
  VIZIANAGARAM_MERCHANTS,
} from './vizianagaram-merchants';

const prisma = new PrismaClient();

async function main() {
  assertSeedAllowed(process.env.NODE_ENV);

  const passwordHash = await bcrypt.hash('QuickPick@2026', 10);

  for (const city of DEMO_BASE_CITIES) {
    await prisma.city.upsert({
      where: { id: city.id },
      update: {
        name: city.name,
        state: city.state,
        latitude: city.latitude,
        longitude: city.longitude,
        neighborhoods: city.neighborhoods,
      },
      create: city,
    });
  }

  await prisma.user.upsert({
    where: { email: 'admin@quickpick.local' },
    update: {},
    create: {
      email: 'admin@quickpick.local',
      fullName: 'Quick Pick Admin',
      passwordHash,
      role: UserRole.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: DEMO_CUSTOMER_SPEC.email },
    update: { phone: DEMO_CUSTOMER_SPEC.phone },
    create: {
      email: DEMO_CUSTOMER_SPEC.email,
      phone: DEMO_CUSTOMER_SPEC.phone,
      fullName: DEMO_CUSTOMER_SPEC.fullName,
      passwordHash,
      role: UserRole.CUSTOMER,
    },
  });

  const merchantIdsByEmail = new Map<string, string>();
  for (const merchant of DEMO_BASE_MERCHANTS) {
    const saved = await prisma.user.upsert({
      where: { email: merchant.email },
      update: {},
      create: {
        email: merchant.email,
        fullName: merchant.fullName,
        passwordHash,
        role: UserRole.MERCHANT,
      },
    });
    merchantIdsByEmail.set(merchant.email, saved.id);
  }

  for (const { ownerEmail, ...shopData } of DEMO_BASE_SHOPS) {
    const ownerId = merchantIdsByEmail.get(ownerEmail);
    if (!ownerId) {
      throw new Error(`Missing merchant owner for shop ${shopData.id}: ${ownerEmail}`);
    }
    await prisma.shop.upsert({
      where: { id: shopData.id },
      update: {
        cityId: shopData.cityId,
        name: shopData.name,
        neighborhood: shopData.neighborhood,
        category: shopData.category,
        tagline: shopData.tagline,
        description: shopData.description,
        address: shopData.address,
        latitude: shopData.latitude,
        longitude: shopData.longitude,
        status: shopData.status,
        isOpen: shopData.isOpen,
        rating: shopData.rating,
        reviewCount: shopData.reviewCount,
        prepMinutesMin: shopData.prepMinutesMin,
        prepMinutesMax: shopData.prepMinutesMax,
        openHours: shopData.openHours,
        pickupInstructions: shopData.pickupInstructions,
        accentGradient: shopData.accentGradient,
      },
      create: {
        ...shopData,
        ownerId,
      },
    });
  }

  for (const product of DEMO_BASE_PRODUCTS) {
    await prisma.product.upsert({
      where: { id: product.id },
      update: {},
      create: product,
    });
  }

  const createdVzmCreds = await seedVizianagaramDemoEnvironment(prisma);
  if (createdVzmCreds.length > 0) {
    const credsOutPath = path.resolve(
      __dirname,
      '../../../.quickpick-dev-credentials.local.json',
    );
    fs.writeFileSync(
      credsOutPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          note: 'Local development credentials only (gitignored). Do not commit.',
          merchants: createdVzmCreds,
        },
        null,
        2,
      ),
    );
    console.log(
      `Provisioned ${createdVzmCreds.length} new Vizianagaram merchants -> saved local-only credentials to .quickpick-dev-credentials.local.json`,
    );
  }

  console.log(
    `Seed complete: ${DEMO_BASE_CITIES.length + 1} cities, ${DEMO_BASE_SHOPS.length + VIZIANAGARAM_MERCHANTS.length} base+Vizianagaram shops, ${DEMO_BASE_PRODUCTS.length + VIZIANAGARAM_MERCHANTS.reduce((n, m) => n + m.products.length, 0)} products.`,
  );
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
