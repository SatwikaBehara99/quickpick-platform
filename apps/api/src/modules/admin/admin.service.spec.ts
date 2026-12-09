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
    user: { findMany: jest.Mock; count: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
    shop: { findMany: jest.Mock; count: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
    product: { findMany: jest.Mock; count: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
    order: { findMany: jest.Mock; count: jest.Mock };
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
      },
      shop: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      product: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      order: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
      orderItem: {
        findMany: jest.fn(),
      },
    };
    adminService = new AdminService(mockPrisma as never);
  });

  it('computes real database overview metrics with pay-at-pickup distinction', async () => {
    const now = new Date();
    mockPrisma.user.findMany.mockResolvedValue([
      { role: UserRole.CUSTOMER, isActive: true },
      { role: UserRole.CUSTOMER, isActive: false },
      { role: UserRole.MERCHANT, isActive: true },
      { role: UserRole.ADMIN, isActive: true },
    ]);
    mockPrisma.shop.findMany.mockResolvedValue([
      { status: ShopStatus.PENDING_APPROVAL },
      { status: ShopStatus.APPROVED },
      { status: ShopStatus.SUSPENDED },
      { status: ShopStatus.REJECTED },
    ]);
    mockPrisma.product.findMany.mockResolvedValue([
      { moderationStatus: ProductModerationStatus.APPROVED, isAvailable: true },
      { moderationStatus: ProductModerationStatus.REJECTED, isAvailable: false },
    ]);
    mockPrisma.order.findMany.mockResolvedValue([
      { status: OrderStatus.PICKED_UP, totalMinor: 25000, createdAt: now },
      { status: OrderStatus.CONFIRMED, totalMinor: 15000, createdAt: now },
      { status: OrderStatus.CANCELLED, totalMinor: 90000, createdAt: now },
    ]);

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
    mockPrisma.order.findMany.mockResolvedValue([
      { shopId: 'shop-1', status: OrderStatus.PICKED_UP, totalMinor: 46000, createdAt: now },
      { shopId: 'shop-1', status: OrderStatus.CANCELLED, totalMinor: 20000, createdAt: now },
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
});
