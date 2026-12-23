import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, ShopStatus, UserRole } from '@quickpick/shared-types';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  let txMock: {
    shop: { findUnique: jest.Mock };
    product: { findMany: jest.Mock; updateMany: jest.Mock; update: jest.Mock };
    order: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let mockPrisma: {
    $transaction: jest.Mock;
    shop: { findUnique: jest.Mock; count: jest.Mock };
    order: { findMany: jest.Mock; groupBy: jest.Mock; aggregate: jest.Mock };
  };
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
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    mockPrisma = {
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => unknown) => cb(txMock)),
      shop: { findUnique: jest.fn(), count: jest.fn().mockResolvedValue(1) },
      order: {
        findMany: jest.fn(),
        groupBy: jest.fn(),
        aggregate: jest.fn(),
      },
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
    expect(order.pickupCode).toBe('••••••');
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

  it('computes merchant dashboard summary counts and today sales accurately', async () => {
    mockPrisma.order.groupBy.mockResolvedValue([
      { status: OrderStatus.PENDING, _count: { _all: 1 } },
      { status: OrderStatus.PREPARING, _count: { _all: 1 } },
      { status: OrderStatus.READY_FOR_PICKUP, _count: { _all: 1 } },
      { status: OrderStatus.PICKED_UP, _count: { _all: 1 } },
      { status: OrderStatus.REJECTED, _count: { _all: 1 } },
    ]);
    mockPrisma.order.aggregate
      .mockResolvedValueOnce({ _count: { _all: 5 } })
      .mockResolvedValueOnce({ _sum: { totalMinor: 20000 + 15000 + 30000 + 40000 } });

    const summary = await ordersService.getMerchantSummary('merch-1');

    expect(summary.totalOrders).toBe(5);
    expect(summary.pendingOrders).toBe(1);
    expect(summary.preparingOrders).toBe(1);
    expect(summary.readyForPickupOrders).toBe(1);
    expect(summary.completedOrders).toBe(1);
    expect(summary.cancelledOrRejectedOrders).toBe(1);
    expect(summary.todayOrdersCount).toBe(5);
    expect(summary.todaySalesMinor).toBe(20000 + 15000 + 30000 + 40000);
  });

  it('rejects verifyPickupByCode if matching order is not READY_FOR_PICKUP', async () => {
    mockPrisma.order.findMany.mockResolvedValue([
      {
        id: 'ord-2',
        orderNumber: 'QP-20261208-1111',
        status: OrderStatus.PREPARING,
        pickupCode: '654321',
      },
    ]);

    await expect(
      ordersService.verifyPickupByCode('merch-1', { pickupCode: '654321' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects repeated verifyPickupByCode on an already PICKED_UP order', async () => {
    mockPrisma.order.findMany.mockResolvedValue([
      {
        id: 'ord-3',
        orderNumber: 'QP-20261208-2222',
        status: OrderStatus.PICKED_UP,
        pickupCode: '654321',
      },
    ]);

    await expect(
      ordersService.verifyPickupByCode('merch-1', { pickupCode: '654321' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('denies cross-merchant shopId access on merchant orders, summary, and pickup verify', async () => {
    mockPrisma.shop.findUnique.mockResolvedValue({ ownerId: 'merch-other' });

    await expect(
      ordersService.listMerchantOrders('merch-1', undefined, 'shop-other'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      ordersService.getMerchantSummary('merch-1', 'shop-other'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      ordersService.verifyPickupByCode('merch-1', {
        pickupCode: '123456',
        shopId: 'shop-other',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies cross-merchant order status updates', async () => {
    txMock.order.findUnique.mockResolvedValue({
      id: 'ord-4',
      status: OrderStatus.PENDING,
      pickupCode: '123456',
      shop: { ownerId: 'merch-other', name: 'Other', address: 'Rd', pickupInstructions: 'Counter' },
      items: [],
    });

    await expect(
      ordersService.updateOrderStatus('ord-4', 'merch-1', {
        status: OrderStatus.CONFIRMED,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects customer order creation when shop is SUSPENDED or REJECTED', async () => {
    txMock.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      status: ShopStatus.SUSPENDED,
      isOpen: true,
    });

    await expect(
      ordersService.createOrder('cust-1', {
        shopId: 'shop-1',
        items: [{ productId: 'p1', quantity: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);

    txMock.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      status: ShopStatus.REJECTED,
      isOpen: true,
    });

    await expect(
      ordersService.createOrder('cust-1', {
        shopId: 'shop-1',
        items: [{ productId: 'p1', quantity: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects customer order creation when shop owner is suspended', async () => {
    txMock.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      status: ShopStatus.APPROVED,
      isOpen: true,
      owner: { isActive: false },
    });

    await expect(
      ordersService.createOrder('cust-1', {
        shopId: 'shop-1',
        items: [{ productId: 'p1', quantity: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('masks pickupCode for customer while PENDING, reveals to customer once accepted, and masks from merchant until PICKED_UP', async () => {
    const sampleOrder = {
      id: 'ord-masked',
      orderNumber: 'QP-20261209-1001',
      customerId: 'cust-1',
      shopId: 'shop-1',
      status: OrderStatus.PENDING,
      pickupCode: '749201',
      pickupWindowLabel: 'In 20 mins',
      pickupWindowStart: new Date('2026-12-09T10:00:00Z'),
      pickupWindowEnd: new Date('2026-12-09T10:30:00Z'),
      totalMinor: 22000,
      notes: null,
      createdAt: new Date('2026-12-09T09:40:00Z'),
      customer: { fullName: 'Customer', email: 'c@quickpick.local', phone: '+919876543210' },
      shop: { ownerId: 'merch-1', name: 'Bakery', address: '100ft', pickupInstructions: 'Counter' },
      items: [],
    };
    mockPrisma.order.findMany.mockResolvedValue([sampleOrder]);
    (mockPrisma.order as unknown as { findUnique?: jest.Mock }).findUnique = jest
      .fn()
      .mockResolvedValue(sampleOrder);

    const merchListPending = await ordersService.listMerchantOrders('merch-1');
    expect(merchListPending[0]?.pickupCode).toBe('••••••');

    const custListPending = await ordersService.listCustomerOrders('cust-1');
    expect(custListPending[0]?.pickupCode).toBe('••••••');

    const merchDetailPending = await ordersService.getOrderById('ord-masked', {
      userId: 'merch-1',
      email: 'm@quickpick.local',
      role: UserRole.MERCHANT,
    });
    expect(merchDetailPending.pickupCode).toBe('••••••');

    const custDetailPending = await ordersService.getOrderById('ord-masked', {
      userId: 'cust-1',
      email: 'c@quickpick.local',
      role: UserRole.CUSTOMER,
    });
    expect(custDetailPending.pickupCode).toBe('••••••');

    const readyOrder = { ...sampleOrder, status: OrderStatus.READY_FOR_PICKUP };
    mockPrisma.order.findMany.mockResolvedValue([readyOrder]);
    (mockPrisma.order as unknown as { findUnique?: jest.Mock }).findUnique = jest
      .fn()
      .mockResolvedValue(readyOrder);

    const merchListReady = await ordersService.listMerchantOrders('merch-1');
    expect(merchListReady[0]?.pickupCode).toBe('••••••');

    const merchDetailReady = await ordersService.getOrderById('ord-masked', {
      userId: 'merch-1',
      email: 'm@quickpick.local',
      role: UserRole.MERCHANT,
    });
    expect(merchDetailReady.pickupCode).toBe('••••••');

    const custDetailReady = await ordersService.getOrderById('ord-masked', {
      userId: 'cust-1',
      email: 'c@quickpick.local',
      role: UserRole.CUSTOMER,
    });
    expect(custDetailReady.pickupCode).toBe('749201');

    const pickedUpOrder = { ...sampleOrder, status: OrderStatus.PICKED_UP };
    mockPrisma.order.findMany.mockResolvedValue([pickedUpOrder]);
    (mockPrisma.order as unknown as { findUnique?: jest.Mock }).findUnique = jest
      .fn()
      .mockResolvedValue(pickedUpOrder);

    const merchListPickedUp = await ordersService.listMerchantOrders('merch-1');
    expect(merchListPickedUp[0]?.pickupCode).toBe('749201');
  });

  it('requires rejectionReason when rejecting and exposes reason on rejected order', async () => {
    txMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord-rej-1',
      orderNumber: 'QP-20261216-9001',
      customerId: 'cust-1',
      shopId: 'shop-1',
      status: OrderStatus.PENDING,
      pickupCode: '123456',
      shop: { ownerId: 'merch-1', name: 'Bakery', address: 'Rd', pickupInstructions: 'Counter' },
      items: [{ id: 'oi-1', orderId: 'ord-rej-1', productId: 'p1', productNameSnapshot: 'Loaf', unitPriceMinor: 10000, quantity: 1 }],
    });

    await expect(
      ordersService.updateOrderStatus('ord-rej-1', 'merch-1', {
        status: OrderStatus.REJECTED,
        rejectionReason: '   ',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(txMock.order.updateMany).not.toHaveBeenCalled();

    txMock.order.findUnique
      .mockResolvedValueOnce({
        id: 'ord-rej-2',
        orderNumber: 'QP-20261216-9002',
        customerId: 'cust-1',
        shopId: 'shop-1',
        status: OrderStatus.PENDING,
        pickupCode: '123456',
        shop: { ownerId: 'merch-1', name: 'Bakery', address: 'Rd', pickupInstructions: 'Counter' },
        items: [{ id: 'oi-1', orderId: 'ord-rej-2', productId: 'p1', productNameSnapshot: 'Loaf', unitPriceMinor: 10000, quantity: 1 }],
      })
      .mockResolvedValueOnce({
        id: 'ord-rej-2',
        orderNumber: 'QP-20261216-9002',
        customerId: 'cust-1',
        shopId: 'shop-1',
        status: OrderStatus.REJECTED,
        pickupCode: '123456',
        pickupWindowLabel: 'In 20 mins',
        pickupWindowStart: new Date('2026-12-16T10:00:00Z'),
        pickupWindowEnd: new Date('2026-12-16T10:30:00Z'),
        totalMinor: 10000,
        notes: null,
        rejectionReason: 'Fresh batch finished for today.',
        createdAt: new Date('2026-12-16T09:40:00Z'),
        customer: { fullName: 'Customer', email: 'c@quickpick.local', phone: '+919876543210' },
        shop: { name: 'Bakery', address: 'Rd', pickupInstructions: 'Counter' },
        items: [],
      });
    txMock.order.updateMany.mockResolvedValueOnce({ count: 1 });

    const rejected = await ordersService.updateOrderStatus('ord-rej-2', 'merch-1', {
      status: OrderStatus.REJECTED,
      rejectionReason: 'Fresh batch finished for today.',
    });
    expect(rejected.status).toBe(OrderStatus.REJECTED);
    expect(rejected.rejectionReason).toBe('Fresh batch finished for today.');
    expect(rejected.pickupCode).toBe('••••••');
  });

  it('prevents concurrent duplicate order transitions and double stock restoration', async () => {
    txMock.order.findUnique.mockResolvedValue({
      id: 'ord-race',
      status: OrderStatus.PENDING,
      pickupCode: '123456',
      shop: { ownerId: 'merch-1', name: 'Bakery', address: 'Rd', pickupInstructions: 'Window' },
      items: [{ id: 'oi-1', orderId: 'ord-race', productId: 'p1', productNameSnapshot: 'Loaf', unitPriceMinor: 10000, quantity: 2 }],
    });
    txMock.order.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      ordersService.updateOrderStatus('ord-race', 'merch-1', {
        status: OrderStatus.REJECTED,
        rejectionReason: 'Out of stock',
      }),
    ).rejects.toThrow(ConflictException);
    expect(txMock.product.update).not.toHaveBeenCalled();
  });

  it('cancels customer-owned PENDING order and restores stock transactionally', async () => {
    txMock.order.findUnique
      .mockResolvedValueOnce({
        id: 'ord-cust-1',
        customerId: 'cust-1',
        status: OrderStatus.PENDING,
        items: [{ productId: 'p1', quantity: 2 }],
      })
      .mockResolvedValueOnce({
        id: 'ord-cust-1',
        orderNumber: 'QP-20261210-1234',
        customerId: 'cust-1',
        shopId: 'shop-1',
        status: OrderStatus.CANCELLED,
        pickupCode: '918273',
        pickupWindowLabel: 'In 20 mins',
        pickupWindowStart: new Date('2026-12-10T10:00:00Z'),
        pickupWindowEnd: new Date('2026-12-10T10:30:00Z'),
        totalMinor: 20000,
        notes: null,
        createdAt: new Date('2026-12-10T09:40:00Z'),
        customer: { fullName: 'Customer', email: 'c@quickpick.local' },
        shop: { name: 'Bakery', address: 'Rd', pickupInstructions: 'Counter' },
        items: [
          {
            id: 'oi-1',
            orderId: 'ord-cust-1',
            productId: 'p1',
            productNameSnapshot: 'Loaf',
            unitPriceMinor: 10000,
            quantity: 2,
          },
        ],
      });
    txMock.order.updateMany.mockResolvedValueOnce({ count: 1 });

    const cancelled = await ordersService.cancelCustomerOrder('ord-cust-1', 'cust-1');
    expect(cancelled.status).toBe(OrderStatus.CANCELLED);
    expect(txMock.product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { stockCount: { increment: 2 } },
    });
  });

  it('denies cancelling another user order and rejects cancelling PREPARING or duplicate CANCELLED orders', async () => {
    txMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord-other',
      customerId: 'cust-other',
      status: OrderStatus.PENDING,
      items: [],
    });

    await expect(ordersService.cancelCustomerOrder('ord-other', 'cust-1')).rejects.toThrow(
      ForbiddenException,
    );

    txMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord-prep',
      customerId: 'cust-1',
      status: OrderStatus.PREPARING,
      items: [],
    });
    await expect(ordersService.cancelCustomerOrder('ord-prep', 'cust-1')).rejects.toThrow(
      BadRequestException,
    );

    txMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord-dup',
      customerId: 'cust-1',
      status: OrderStatus.CANCELLED,
      items: [],
    });
    await expect(ordersService.cancelCustomerOrder('ord-dup', 'cust-1')).rejects.toThrow(
      BadRequestException,
    );
    expect(txMock.product.update).not.toHaveBeenCalled();
  });

  it('sends customer pickup-completion notification on valid OTP verification and never on failed verification', async () => {
    const mockNotifications = {
      createNotification: jest.fn().mockResolvedValue(undefined),
      recordActivity: jest.fn().mockResolvedValue(undefined),
    };
    const serviceWithNotifs = new OrdersService(
      mockPrisma as never,
      mockNotifications as never,
    );

    mockPrisma.order.findMany.mockResolvedValueOnce([]);
    await expect(
      serviceWithNotifs.verifyPickupByCode('merch-1', { pickupCode: '000000' }),
    ).rejects.toThrow('No order found');
    expect(mockNotifications.createNotification).not.toHaveBeenCalled();

    const readyRecord = {
      id: 'ord-verify-1',
      orderNumber: 'QP-20261217-7777',
      customerId: 'cust-1',
      shopId: 'shop-1',
      status: OrderStatus.READY_FOR_PICKUP,
      pickupCode: '615174',
      pickupWindowLabel: 'Ready By 17:00',
      pickupWindowStart: new Date('2026-12-17T10:00:00Z'),
      pickupWindowEnd: new Date('2026-12-17T10:30:00Z'),
      totalMinor: 12000,
      notes: null,
      createdAt: new Date('2026-12-17T09:00:00Z'),
      customer: { fullName: 'Customer', email: 'c@quickpick.local', phone: '+919876543210' },
      shop: {
        ownerId: 'merch-1',
        name: 'Sri Kanaka Mahalakshmi Tiffins',
        address: 'MG Road',
        pickupInstructions: 'Counter',
        status: ShopStatus.APPROVED,
      },
      items: [],
    };
    mockPrisma.order.findMany.mockResolvedValueOnce([readyRecord]);
    txMock.order.findUnique
      .mockResolvedValueOnce(readyRecord)
      .mockResolvedValueOnce({ ...readyRecord, status: OrderStatus.PICKED_UP });
    txMock.order.updateMany.mockResolvedValueOnce({ count: 1 });

    const completed = await serviceWithNotifs.verifyPickupByCode('merch-1', {
      pickupCode: '615174',
    });

    expect(completed.status).toBe(OrderStatus.PICKED_UP);
    expect(mockNotifications.createNotification).toHaveBeenCalledTimes(1);
    expect(mockNotifications.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'cust-1',
        type: 'ORDER_PICKED_UP',
        title: 'Your order has been successfully delivered.',
        orderId: 'ord-verify-1',
      }),
    );

    mockNotifications.createNotification.mockClear();
    const confirmedRecord = { ...readyRecord, status: OrderStatus.CONFIRMED };
    txMock.order.findUnique
      .mockResolvedValueOnce(confirmedRecord)
      .mockResolvedValueOnce({ ...confirmedRecord, status: OrderStatus.PREPARING });
    txMock.order.updateMany.mockResolvedValueOnce({ count: 1 });

    await serviceWithNotifs.updateOrderStatus('ord-verify-1', 'merch-1', {
      status: OrderStatus.PREPARING,
    });
    expect(mockNotifications.createNotification).not.toHaveBeenCalled();
  });

  it('blocks order fulfillment transitions when the shop is SUSPENDED or owner suspended', async () => {
    txMock.order.findUnique.mockResolvedValueOnce({
      id: 'ord-susp-1',
      status: OrderStatus.PENDING,
      pickupCode: '123456',
      shop: {
        ownerId: 'merch-1',
        name: 'Suspended Shop',
        address: 'Rd',
        pickupInstructions: 'Counter',
        status: ShopStatus.SUSPENDED,
        owner: { isActive: true },
      },
      items: [],
    });

    await expect(
      ordersService.updateOrderStatus('ord-susp-1', 'merch-1', {
        status: OrderStatus.CONFIRMED,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('locks out repeated invalid pickup verification attempts with a temporary cooldown', async () => {
    mockPrisma.order.findMany.mockResolvedValue([]);
    for (let i = 0; i < 5; i++) {
      await expect(
        ordersService.verifyPickupByCode('merch-lockout', { pickupCode: '000000' }),
      ).rejects.toThrow(NotFoundException);
    }

    await expect(
      ordersService.verifyPickupByCode('merch-lockout', { pickupCode: '000000' }),
    ).rejects.toThrow(/Too many invalid pickup verification attempts/i);
  });

  it('blocks pending or unapproved merchants from orders summary, listing, and pickup verification', async () => {
    mockPrisma.shop.count.mockResolvedValue(0);

    await expect(ordersService.listMerchantOrders('pending-merch')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(ordersService.getMerchantSummary('pending-merch')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      ordersService.verifyPickupByCode('pending-merch', { pickupCode: '123456' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
