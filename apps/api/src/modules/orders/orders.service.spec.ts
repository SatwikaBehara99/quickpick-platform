import { BadRequestException, ConflictException } from '@nestjs/common';
import { OrderStatus, ShopStatus } from '@quickpick/shared-types';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  let txMock: {
    shop: { findUnique: jest.Mock };
    product: { findMany: jest.Mock; updateMany: jest.Mock; update: jest.Mock };
    order: { findFirst: jest.Mock; findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
  };
  let mockPrisma: { $transaction: jest.Mock };
  let ordersService: OrdersService;

  beforeEach(() => {
    txMock = {
      shop: { findUnique: jest.fn() },
      product: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
      order: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    mockPrisma = {
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => unknown) => cb(txMock)),
    };
    ordersService = new OrdersService(mockPrisma as never);
  });

  it('computes totals server-side and generates a 6-digit pickup code', async () => {
    txMock.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      status: ShopStatus.APPROVED,
      isOpen: true,
    });
    txMock.product.findMany.mockResolvedValue([
      {
        id: 'p1',
        shopId: 'shop-1',
        name: 'Sourdough',
        priceMinor: 22000,
        stockCount: 5,
        isAvailable: true,
      },
      {
        id: 'p2',
        shopId: 'shop-1',
        name: 'Croissant',
        priceMinor: 16500,
        stockCount: 4,
        isAvailable: true,
      },
    ]);
    txMock.product.updateMany.mockResolvedValue({ count: 1 });
    txMock.order.create.mockImplementation(async ({ data }) => ({
      id: 'ord-1',
      ...data,
      createdAt: new Date('2026-12-08T10:00:00Z'),
      shop: { name: 'Bakery', address: '100ft Rd', pickupInstructions: 'Counter' },
      items: data.items.create.map((i: Record<string, unknown>, idx: number) => ({
        id: `oi-${idx}`,
        orderId: 'ord-1',
        ...i,
      })),
    }));

    const order = await ordersService.createOrder('cust-1', {
      shopId: 'shop-1',
      items: [
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 1 },
      ],
    });

    expect(order.totalMinor).toBe(22000 * 2 + 16500);
    expect(order.pickupCode).toMatch(/^\d{6}$/);
    expect(order.status).toBe(OrderStatus.PENDING);
  });

  it('rejects order creation when stock is insufficient', async () => {
    txMock.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      status: ShopStatus.APPROVED,
      isOpen: true,
    });
    txMock.product.findMany.mockResolvedValue([
      {
        id: 'p1',
        shopId: 'shop-1',
        name: 'Sourdough',
        priceMinor: 22000,
        stockCount: 1,
        isAvailable: true,
      },
    ]);

    await expect(
      ordersService.createOrder('cust-1', {
        shopId: 'shop-1',
        items: [{ productId: 'p1', quantity: 3 }],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('requires valid pickupCode when marking order PICKED_UP', async () => {
    txMock.order.findUnique.mockResolvedValue({
      id: 'ord-1',
      status: OrderStatus.READY_FOR_PICKUP,
      pickupCode: '123456',
      shop: { ownerId: 'merch-1', name: 'Bakery', address: 'Rd', pickupInstructions: 'Window' },
      items: [],
    });

    await expect(
      ordersService.updateOrderStatus('ord-1', 'merch-1', {
        status: OrderStatus.PICKED_UP,
        pickupCode: '999999',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
