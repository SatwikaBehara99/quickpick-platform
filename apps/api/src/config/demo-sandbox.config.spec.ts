import { ConfigService } from '@nestjs/config';
import { ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OrderStatus, ShopStatus, UserRole } from '@quickpick/shared-types';
import { AuthService } from '../modules/auth/auth.service';
import { CatalogService } from '../modules/catalog/catalog.service';
import { OrdersService } from '../modules/orders/orders.service';
import { ShopsService } from '../modules/shops/shops.service';
import {
  isSandboxAccountEmail,
  isSandboxMerchantEmail,
  isSandboxShopId,
  SANDBOX_CUSTOMER_EMAIL,
  SANDBOX_MERCHANT_EMAIL,
  SANDBOX_SHOP_ID,
} from './demo-sandbox.config';

describe('Sandbox demo guardrails', () => {
  it('identifies built-in and env-configured sandbox accounts and shops', () => {
    const mockConfig = {
      get: (key: string) =>
        key === 'DEMO_SANDBOX_MERCHANT_EMAILS'
          ? 'extra.merchant@example.com'
          : undefined,
    } as unknown as ConfigService;

    expect(isSandboxMerchantEmail(SANDBOX_MERCHANT_EMAIL, mockConfig)).toBe(true);
    expect(isSandboxMerchantEmail('EXTRA.MERCHANT@example.com', mockConfig)).toBe(true);
    expect(isSandboxMerchantEmail('baker@quickpick.local', mockConfig)).toBe(false);
    expect(isSandboxAccountEmail(SANDBOX_CUSTOMER_EMAIL, mockConfig)).toBe(true);
    expect(isSandboxShopId(SANDBOX_SHOP_ID, mockConfig)).toBe(true);
  });

  it('blocks profile mutation on shared sandbox accounts in AuthService', async () => {
    const mockPrisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sbx-user-1',
          email: SANDBOX_MERCHANT_EMAIL,
          isActive: true,
        }),
      },
    };
    const authService = new AuthService(
      mockPrisma as never,
      {} as JwtService,
    );

    await expect(
      authService.updateMe('sbx-user-1', { fullName: 'Tampered Name' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks closing, editing, or creating additional shops on sandbox merchant in ShopsService', async () => {
    const mockPrisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sbx-merchant-1',
          email: SANDBOX_MERCHANT_EMAIL,
        }),
      },
      shop: {
        count: jest.fn().mockResolvedValue(1),
        findUnique: jest.fn().mockResolvedValue({
          id: SANDBOX_SHOP_ID,
          ownerId: 'sbx-merchant-1',
          status: ShopStatus.APPROVED,
          owner: { email: SANDBOX_MERCHANT_EMAIL },
        }),
      },
    };
    const shopsService = new ShopsService(mockPrisma as never);

    await expect(
      shopsService.updateShopOpenStatus(SANDBOX_SHOP_ID, 'sbx-merchant-1', false),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      shopsService.updateShopProfile(SANDBOX_SHOP_ID, 'sbx-merchant-1', {
        name: 'Hijacked Shop Name',
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      shopsService.createShop('sbx-merchant-1', {
        cityId: 'vizianagaram',
        name: 'Spam Shop',
        neighborhood: 'Fort',
        category: 'Grocery',
        address: '123 Test St',
        latitude: 18.1,
        longitude: 83.39,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('protects core sandbox products while allowing new demo products in CatalogService', async () => {
    const mockPrisma = {
      shop: {
        count: jest.fn().mockResolvedValue(1),
        findUnique: jest.fn().mockResolvedValue({
          id: SANDBOX_SHOP_ID,
          ownerId: 'sbx-merchant-1',
          status: ShopStatus.APPROVED,
          owner: { email: SANDBOX_MERCHANT_EMAIL },
        }),
      },
      product: {
        count: jest.fn().mockResolvedValue(4),
        findUnique: jest.fn().mockResolvedValue({
          id: 'prod-sbx-1',
          shopId: SANDBOX_SHOP_ID,
          shop: {
            id: SANDBOX_SHOP_ID,
            ownerId: 'sbx-merchant-1',
            status: ShopStatus.APPROVED,
            owner: { email: SANDBOX_MERCHANT_EMAIL },
          },
        }),
        create: jest.fn().mockResolvedValue({
          id: 'prod-custom-1',
          shopId: SANDBOX_SHOP_ID,
          name: 'B-Complex',
          category: 'Vitamins',
          description: null,
          priceMinor: 9500,
          currency: 'INR',
          stockCount: 25,
          isAvailable: true,
          unitLabel: 'strip',
          badge: null,
          imageUrl: null,
        }),
      },
    };
    const catalogService = new CatalogService(mockPrisma as never);

    await expect(
      catalogService.updateProduct('prod-sbx-1', 'sbx-merchant-1', {
        isAvailable: false,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      catalogService.updateProduct('prod-sbx-1', 'sbx-merchant-1', {
        description: 'Defaced description',
      }),
    ).rejects.toThrow(ForbiddenException);

    const created = await catalogService.createProduct(
      SANDBOX_SHOP_ID,
      'sbx-merchant-1',
      {
        name: 'B-Complex',
        category: 'Vitamins',
        priceMinor: 9500,
        stockCount: 25,
      },
    );
    expect(created.name).toBe('B-Complex');
  });

  it('masks customer email, phone, and real name on sandbox merchant order reads', async () => {
    const mockPrisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sbx-merchant-1',
          email: SANDBOX_MERCHANT_EMAIL,
        }),
      },
      shop: {
        count: jest.fn().mockResolvedValue(1),
      },
      order: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'ord-1',
            orderNumber: 'QP-20261228-1001',
            customerId: 'real-cust-9876',
            shopId: SANDBOX_SHOP_ID,
            status: OrderStatus.READY_FOR_PICKUP,
            pickupCode: '482910',
            pickupWindowLabel: 'Express',
            pickupWindowStart: new Date('2026-12-28T10:00:00Z'),
            pickupWindowEnd: new Date('2026-12-28T10:30:00Z'),
            totalMinor: 6400,
            notes: null,
            createdAt: new Date('2026-12-28T09:50:00Z'),
            customer: {
              fullName: 'Real Recruiter',
              email: 'recruiter@private.example',
              phone: '+919988776655',
            },
            shop: {
              name: 'QuickPick Sandbox Store',
              address: '101 Demo Plaza',
              pickupInstructions: 'Counter 1',
              owner: { email: SANDBOX_MERCHANT_EMAIL },
            },
            items: [],
          },
        ]),
      },
    };
    const ordersService = new OrdersService(mockPrisma as never);

    const list = await ordersService.listMerchantOrders('sbx-merchant-1');
    expect(list).toHaveLength(1);
    expect(list[0].customerName).toBe('Evaluator #9876');
    expect(list[0].customerEmail).toBeUndefined();
    expect(list[0].customerPhone).toBeNull();
    expect(list[0].pickupCode).toBe('••••••');
  });

  it('redacts free-text customer notes and embedded contact info on shared sandbox customer orders', async () => {
    const mockPrisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sbx-cust-1',
          email: SANDBOX_CUSTOMER_EMAIL,
        }),
      },
      order: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'ord-2',
            orderNumber: 'QP-20261229-2002',
            customerId: 'sbx-cust-1',
            shopId: SANDBOX_SHOP_ID,
            status: OrderStatus.CONFIRMED,
            pickupCode: '123456',
            pickupWindowLabel: 'Express',
            pickupWindowStart: new Date('2026-12-29T10:00:00Z'),
            pickupWindowEnd: new Date('2026-12-29T10:30:00Z'),
            totalMinor: 7500,
            notes: 'Call me at +919876543210 or mail evaluator@private.com',
            createdAt: new Date('2026-12-29T09:50:00Z'),
            shop: {
              name: 'QuickPick Sandbox Store',
              address: '101 Demo Plaza',
              pickupInstructions: 'Counter 1',
            },
            items: [
              {
                id: 'item-1',
                orderId: 'ord-2',
                productId: null,
                productNameSnapshot: 'Custom Request',
                unitPriceMinor: 0,
                quantity: 1,
                itemKind: 'CUSTOM_TEXT',
                customText: 'Need pack, reach me on 9876543210 or foo@bar.in',
              },
            ],
          },
        ]),
      },
    };
    const ordersService = new OrdersService(mockPrisma as never);

    const customerOrders = await ordersService.listCustomerOrders('sbx-cust-1');
    expect(customerOrders).toHaveLength(1);
    expect(customerOrders[0].notes).toBe('[Hidden on shared sandbox]');
    expect(customerOrders[0].items[0].customText).not.toContain('9876543210');
    expect(customerOrders[0].items[0].customText).not.toContain('foo@bar.in');
    expect(customerOrders[0].pickupCode).toBe('123456');
  });
});
