import { UserRole } from '@prisma/client';
import {
  initSandboxDemoData,
  SANDBOX_CUSTOMER_SPEC,
  SANDBOX_MERCHANT_SPEC,
  SANDBOX_PRODUCTS_SPEC,
  SANDBOX_SHOP_SPEC,
  validateSandboxPassword,
} from './sandbox-demo';

describe('initSandboxDemoData', () => {
  it('enforces strong non-trivial sandbox passwords', () => {
    expect(() => validateSandboxPassword('short1', 'Sandbox')).toThrow();
    expect(() => validateSandboxPassword('onlyletterslongpw', 'Sandbox')).toThrow();
    expect(validateSandboxPassword('SandboxDemo2026!', 'Sandbox')).toBe(
      'SandboxDemo2026!',
    );
  });

  it('provisions isolated sandbox customer, merchant, shop, and 4 products idempotently', async () => {
    const prisma = {
      city: {
        findUnique: jest.fn().mockResolvedValue({ id: 'vizianagaram' }),
        create: jest.fn(),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest
          .fn()
          .mockResolvedValueOnce({ id: 'cust-sbx-id' })
          .mockResolvedValueOnce({ id: 'merch-sbx-id' }),
        update: jest.fn(),
      },
      shop: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: SANDBOX_SHOP_SPEC.id }),
        update: jest.fn(),
      },
      product: {
        upsert: jest.fn().mockResolvedValue({}),
      },
    };

    const report = await initSandboxDemoData(prisma, {
      customerPassword: 'SandboxCust2026!',
      merchantPassword: 'SandboxMerch2026!',
      bcryptRounds: 4,
    });

    expect(report).toEqual({
      dryRun: false,
      cityEnsured: true,
      customerStatus: 'created',
      merchantStatus: 'created',
      shopStatus: 'created',
      productsUpserted: SANDBOX_PRODUCTS_SPEC.length,
    });
    expect(prisma.user.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          email: SANDBOX_CUSTOMER_SPEC.email,
          role: UserRole.CUSTOMER,
        }),
      }),
    );
    expect(prisma.user.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          email: SANDBOX_MERCHANT_SPEC.email,
          role: UserRole.MERCHANT,
        }),
      }),
    );
    expect(prisma.product.upsert).toHaveBeenCalledTimes(SANDBOX_PRODUCTS_SPEC.length);
  });
});
