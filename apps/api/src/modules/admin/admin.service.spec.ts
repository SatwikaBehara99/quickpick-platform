import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  OrderStatus,
  ProductModerationStatus,
  ShopStatus,
  UserRole,
} from '@quickpick/shared-types';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  let mockPrisma: {
    user: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      groupBy: jest.Mock;
    };
    shop: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      groupBy: jest.Mock;
    };
    product: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      groupBy: jest.Mock;
    };
    order: {
      findMany: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
      aggregate: jest.Mock;
    };
    orderItem: { findMany: jest.Mock };
  };
  let adminService: AdminService;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        groupBy: jest.fn(),
      },
      shop: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        groupBy: jest.fn(),
      },
      product: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        groupBy: jest.fn(),
      },
      order: {
        findMany: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn(),
        aggregate: jest.fn(),
      },
      orderItem: {
        findMany: jest.fn(),
      },
    };
    adminService = new AdminService(mockPrisma as never);
  });

  it('computes real database overview metrics with pay-at-pickup distinction', async () => {
    mockPrisma.user.groupBy.mockResolvedValue([
      { role: UserRole.CUSTOMER, isActive: true, _count: { _all: 1 } },
      { role: UserRole.CUSTOMER, isActive: false, _count: { _all: 1 } },
      { role: UserRole.MERCHANT, isActive: true, _count: { _all: 1 } },
      { role: UserRole.ADMIN, isActive: true, _count: { _all: 1 } },
    ]);
    mockPrisma.shop.groupBy.mockResolvedValue([
      { status: ShopStatus.PENDING_APPROVAL, _count: { _all: 1 } },
      { status: ShopStatus.APPROVED, _count: { _all: 1 } },
      { status: ShopStatus.SUSPENDED, _count: { _all: 1 } },
      { status: ShopStatus.REJECTED, _count: { _all: 1 } },
    ]);
    mockPrisma.product.groupBy.mockResolvedValue([
      { moderationStatus: ProductModerationStatus.APPROVED, isAvailable: true, _count: { _all: 1 } },
      { moderationStatus: ProductModerationStatus.REJECTED, isAvailable: false, _count: { _all: 1 } },
    ]);
    mockPrisma.order.groupBy.mockResolvedValue([
      { status: OrderStatus.PICKED_UP, _count: { _all: 1 }, _sum: { totalMinor: 25000 } },
      { status: OrderStatus.CONFIRMED, _count: { _all: 1 }, _sum: { totalMinor: 15000 } },
      { status: OrderStatus.CANCELLED, _count: { _all: 1 }, _sum: { totalMinor: 90000 } },
    ]);
    mockPrisma.order.aggregate
      .mockResolvedValueOnce({ _count: { _all: 3 } })
      .mockResolvedValueOnce({ _sum: { totalMinor: 40000 } });

    const overview = await adminService.getOverview();

    expect(overview.totalCustomers).toBe(2);
    expect(overview.totalMerchants).toBe(1);
    expect(overview.activeUsers).toBe(3);
    expect(overview.suspendedUsers).toBe(1);
    expect(overview.pendingShops).toBe(1);
    expect(overview.approvedShops).toBe(1);
    expect(overview.suspendedShops).toBe(1);
    expect(overview.rejectedShops).toBe(1);
    expect(overview.approvedProducts).toBe(1);
    expect(overview.rejectedProducts).toBe(1);
    expect(overview.disabledProducts).toBe(1);
    expect(overview.totalOrders).toBe(3);
    expect(overview.completedOrdersCount).toBe(1);
    expect(overview.cancelledOrRejectedOrdersCount).toBe(1);
    expect(overview.platformOrderTotalMinor).toBe(40000);
    expect(overview.pickedUpOrderTotalMinor).toBe(25000);
    expect(overview.paymentModel).toBe('PAY_AT_PICKUP');
  });

  it('prevents admin self-suspension and suspending other admin accounts', async () => {
    await expect(
      adminService.updateUserStatus('admin-1', 'admin-1', { isActive: false }),
    ).rejects.toThrow(BadRequestException);

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'admin-2',
      role: UserRole.ADMIN,
      isActive: true,
    });
    await expect(
      adminService.updateUserStatus('admin-2', 'admin-1', { isActive: false }),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates customer/merchant account active status safely', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.CUSTOMER,
      isActive: true,
    });
    mockPrisma.user.update.mockResolvedValue({
      id: 'cust-1',
      email: 'cust@quickpick.local',
      fullName: 'Aarav Demo',
      role: UserRole.CUSTOMER,
      isActive: false,
      createdAt: new Date('2026-12-08T10:00:00Z'),
      _count: { shops: 0, orders: 2 },
    });

    const updated = await adminService.updateUserStatus('cust-1', 'admin-1', {
      isActive: false,
    });
    expect(updated.isActive).toBe(false);
    expect(updated.orderCount).toBe(2);
  });

  it('throws NotFoundException when moderating missing shop or product', async () => {
    mockPrisma.shop.findUnique.mockResolvedValue(null);
    await expect(
      adminService.updateShopStatus('missing-shop', { status: ShopStatus.APPROVED }),
    ).rejects.toThrow(NotFoundException);

    await expect(adminService.moderateProduct('prod-1', {})).rejects.toThrow(
      BadRequestException,
    );

    mockPrisma.product.findUnique.mockResolvedValue(null);
    await expect(
      adminService.moderateProduct('missing-prod', {
        moderationStatus: ProductModerationStatus.REJECTED,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('buckets today orders accurately in the final analytics time-series slot', async () => {
    const now = new Date();
    mockPrisma.order.groupBy
      .mockResolvedValueOnce([
        { status: OrderStatus.PICKED_UP, _count: { _all: 1 } },
        { status: OrderStatus.CANCELLED, _count: { _all: 1 } },
      ])
      .mockResolvedValueOnce([
        { shopId: 'shop-1', status: OrderStatus.PICKED_UP, _count: { _all: 1 }, _sum: { totalMinor: 46000 } },
        { shopId: 'shop-1', status: OrderStatus.CANCELLED, _count: { _all: 1 }, _sum: { totalMinor: 20000 } },
      ]);
    mockPrisma.order.findMany.mockResolvedValue([
      { status: OrderStatus.PICKED_UP, totalMinor: 46000, createdAt: now },
      { status: OrderStatus.CANCELLED, totalMinor: 20000, createdAt: now },
    ]);
    mockPrisma.shop.findMany.mockResolvedValue([
      { id: 'shop-1', name: 'Roast Bar', category: 'Coffee', status: ShopStatus.APPROVED },
    ]);
    mockPrisma.orderItem.findMany.mockResolvedValue([
      {
        productId: 'prod-1',
        productNameSnapshot: 'Iced Oat Latte',
        unitPriceMinor: 23000,
        quantity: 2,
        order: { shop: { name: 'Roast Bar' } },
      },
    ]);

    const analytics = await adminService.getAnalytics();
    const lastBucket = analytics.ordersOverTime[analytics.ordersOverTime.length - 1];

    expect(lastBucket.orders).toBe(2);
    expect(lastBucket.completedOrders).toBe(1);
    expect(lastBucket.orderTotalMinor).toBe(46000);
    expect(analytics.topProducts[0].unitsOrdered).toBe(2);
  });

  it('masks pickupCode in admin listOrders until PICKED_UP and forces isOpen false on shop suspension', async () => {
    mockPrisma.order.count.mockResolvedValue(2);
    mockPrisma.order.findMany.mockResolvedValue([
      {
        id: 'ord-a1',
        orderNumber: 'QP-101',
        customerId: 'c1',
        shopId: 's1',
        status: OrderStatus.READY_FOR_PICKUP,
        pickupCode: '112233',
        pickupWindowLabel: 'Express',
        pickupWindowStart: new Date('2026-12-08T10:00:00Z'),
        pickupWindowEnd: new Date('2026-12-08T10:30:00Z'),
        scheduleMode: 'ASAP',
        paymentMethod: 'CASH_AT_SHOP',
        paymentStatus: 'UNPAID',
        paymentReference: null,
        totalMinor: 10000,
        notes: null,
        rejectionReason: null,
        createdAt: new Date('2026-12-08T10:00:00Z'),
        customer: { fullName: 'Cust', email: 'c@example.com', phone: null },
        shop: { name: 'Shop', city: { name: 'City' } },
        items: [],
      },
      {
        id: 'ord-a2',
        orderNumber: 'QP-102',
        customerId: 'c1',
        shopId: 's1',
        status: OrderStatus.PICKED_UP,
        pickupCode: '445566',
        pickupWindowLabel: 'Express',
        pickupWindowStart: new Date('2026-12-08T10:00:00Z'),
        pickupWindowEnd: new Date('2026-12-08T10:30:00Z'),
        scheduleMode: 'ASAP',
        paymentMethod: 'CASH_AT_SHOP',
        paymentStatus: 'UNPAID',
        paymentReference: null,
        totalMinor: 10000,
        notes: null,
        rejectionReason: null,
        createdAt: new Date('2026-12-08T10:00:00Z'),
        customer: { fullName: 'Cust', email: 'c@example.com', phone: null },
        shop: { name: 'Shop', city: { name: 'City' } },
        items: [],
      },
    ]);

    const res = await adminService.listOrders({ page: 1, pageSize: 12 });
    expect(res.items[0].pickupCode).toBe('••••••');
    expect(res.items[1].pickupCode).toBe('445566');

    mockPrisma.shop.findUnique.mockResolvedValue({
      id: 'shop-1',
      status: ShopStatus.APPROVED,
    });
    mockPrisma.shop.update.mockResolvedValue({
      id: 'shop-1',
      ownerId: 'owner-1',
      cityId: 'bengaluru',
      name: 'Shop 1',
      category: 'Bakery',
      neighborhood: 'Koramangala',
      status: ShopStatus.SUSPENDED,
      isOpen: false,
      createdAt: new Date('2026-12-08T10:00:00Z'),
      owner: { fullName: 'Owner', email: 'o@example.com', isActive: true },
      city: { name: 'Bengaluru' },
      _count: { products: 1, orders: 1 },
    });

    await adminService.updateShopStatus('shop-1', { status: ShopStatus.SUSPENDED }, 'admin-1');
    expect(mockPrisma.shop.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: ShopStatus.SUSPENDED, isOpen: false },
      }),
    );
  });
});
