import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ActivityLogRecord,
  AdminAnalyticsData,
  AdminOrderRecord,
  AdminOverviewMetrics,
  AdminPaymentRecord,
  AdminProductRecord,
  AdminShopDetail,
  AdminShopRecord,
  AdminUserDetail,
  AdminUserRecord,
  OrderItemApprovalStatus,
  OrderItemKind,
  OrderStatus,
  PaginatedResponse,
  PaymentMethod,
  PaymentStatus,
  ProductModerationStatus,
  ScheduleMode,
  ScheduleNegotiationStatus,
  ShopStatus,
  SupportTicketRecord,
  SupportTicketStatus,
  UserRole,
} from '@quickpick/shared-types';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AdminOrdersQueryDto,
  AdminPaginationQueryDto,
  AdminPaymentsQueryDto,
  AdminProductsQueryDto,
  AdminShopsQueryDto,
  AdminSupportTicketsQueryDto,
  AdminUsersQueryDto,
  UpdateSupportTicketDto,
} from './dto/admin-query.dto';
import { ModerateProductDto } from './dto/moderate-product.dto';
import { UpdateShopStatusDto } from './dto/update-shop-status.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

/** Admin service backed by live PostgreSQL aggregations and role-protected governance actions. */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) { }

  /** Computes platform-wide metrics directly via PostgreSQL aggregations. */
  async getOverview(): Promise<AdminOverviewMetrics> {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      userGroups,
      shopGroups,
      productGroups,
      orderGroups,
      todayOrdersAgg,
      todayValidSalesAgg,
    ] = await Promise.all([
      this.prisma.user.groupBy({
        by: ['role', 'isActive'],
        _count: { _all: true },
      }),
      this.prisma.shop.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.product.groupBy({
        by: ['moderationStatus', 'isAvailable'],
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { totalMinor: true },
      }),
      this.prisma.order.aggregate({
        where: { createdAt: { gte: startOfToday } },
        _count: { _all: true },
      }),
      this.prisma.order.aggregate({
        where: {
          createdAt: { gte: startOfToday },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        },
        _sum: { totalMinor: true },
      }),
    ]);

    let totalCustomers = 0;
    let totalMerchants = 0;
    let totalUsers = 0;
    let activeUsers = 0;
    let suspendedUsers = 0;
    for (const g of userGroups) {
      const count = g._count._all;
      totalUsers += count;
      if (g.role === UserRole.CUSTOMER) totalCustomers += count;
      if (g.role === UserRole.MERCHANT) totalMerchants += count;
      if (g.isActive) activeUsers += count;
      else suspendedUsers += count;
    }

    let totalShops = 0;
    let pendingShops = 0;
    let approvedShops = 0;
    let suspendedShops = 0;
    let rejectedShops = 0;
    for (const g of shopGroups) {
      const count = g._count._all;
      totalShops += count;
      if (g.status === ShopStatus.PENDING_APPROVAL) pendingShops = count;
      else if (g.status === ShopStatus.APPROVED) approvedShops = count;
      else if (g.status === ShopStatus.SUSPENDED) suspendedShops = count;
      else if (g.status === ShopStatus.REJECTED) rejectedShops = count;
    }

    let totalProducts = 0;
    let approvedProducts = 0;
    let rejectedProducts = 0;
    let pendingProducts = 0;
    let disabledProducts = 0;
    for (const g of productGroups) {
      const count = g._count._all;
      totalProducts += count;
      if (g.moderationStatus === ProductModerationStatus.APPROVED) approvedProducts += count;
      else if (g.moderationStatus === ProductModerationStatus.REJECTED) rejectedProducts += count;
      else if (g.moderationStatus === ProductModerationStatus.PENDING) pendingProducts += count;
      if (!g.isAvailable) disabledProducts += count;
    }

    let totalOrders = 0;
    let activeOrdersCount = 0;
    let completedOrdersCount = 0;
    let cancelledOrRejectedOrdersCount = 0;
    let platformOrderTotalMinor = 0;
    let pickedUpOrderTotalMinor = 0;

    for (const g of orderGroups) {
      const count = g._count._all;
      const sum = g._sum.totalMinor ?? 0;
      totalOrders += count;

      const isCancelledOrRejected =
        g.status === OrderStatus.CANCELLED || g.status === OrderStatus.REJECTED;
      if (g.status === OrderStatus.PICKED_UP) {
        completedOrdersCount = count;
        pickedUpOrderTotalMinor = sum;
      } else if (isCancelledOrRejected) {
        cancelledOrRejectedOrdersCount += count;
      } else {
        activeOrdersCount += count;
      }

      if (!isCancelledOrRejected) {
        platformOrderTotalMinor += sum;
      }
    }

    return {
      totalCustomers,
      totalMerchants,
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalShops,
      pendingShops,
      approvedShops,
      suspendedShops,
      rejectedShops,
      totalProducts,
      approvedProducts,
      rejectedProducts,
      pendingProducts,
      disabledProducts,
      totalOrders,
      todayOrdersCount: todayOrdersAgg._count._all,
      activeOrdersCount,
      completedOrdersCount,
      cancelledOrRejectedOrdersCount,
      platformOrderTotalMinor,
      pickedUpOrderTotalMinor,
      todayOrderTotalMinor: todayValidSalesAgg._sum.totalMinor ?? 0,
      paymentModel: 'PAY_AT_PICKUP',
    };
  }

  /** Lists platform shops with owner metadata, counts, filtering, and pagination. */
  async listShops(query: AdminShopsQueryDto): Promise<PaginatedResponse<AdminShopRecord>> {
    const { page, pageSize, skip } = this.normalizePagination(query);
    const where: Record<string, unknown> = {};

    if (query.status) where.status = query.status;
    if (query.category && query.category !== 'All') where.category = query.category;
    if (query.cityId && query.cityId !== 'all') where.cityId = query.cityId;

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        { neighborhood: { contains: search, mode: 'insensitive' } },
        { owner: { fullName: { contains: search, mode: 'insensitive' } } },
        { owner: { email: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, shops] = await Promise.all([
      this.prisma.shop.count({ where }),
      this.prisma.shop.findMany({
        where,
        include: {
          owner: { select: { fullName: true, email: true, isActive: true } },
          city: { select: { name: true } },
          _count: { select: { products: true, orders: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]);

    const items: AdminShopRecord[] = shops.map((s) => this.mapAdminShop(s));
    return this.buildPaginatedResult(items, total, page, pageSize);
  }

  /** Returns detailed shop, merchant, catalog, and recent orders for admin review. */
  async getShopById(shopId: string): Promise<AdminShopDetail> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: {
        owner: { select: { fullName: true, email: true, isActive: true } },
        city: { select: { name: true } },
        products: { orderBy: { name: 'asc' } },
        orders: {
          include: { customer: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: { select: { products: true, orders: true } },
      },
    });

    if (!shop) {
      throw new NotFoundException('Shop not found.');
    }

    return {
      ...this.mapAdminShop(shop),
      products: shop.products.map((p) => ({
        id: p.id,
        shopId: p.shopId,
        name: p.name,
        category: p.category,
        description: p.description,
        priceMinor: p.priceMinor,
        currency: p.currency,
        stockCount: p.stockCount,
        isAvailable: p.isAvailable,
        moderationStatus: p.moderationStatus as ProductModerationStatus,
        unitLabel: p.unitLabel,
        badge: p.badge,
        imageUrl: p.imageUrl,
      })),
      recentOrders: shop.orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customer.fullName,
        status: o.status as OrderStatus,
        totalMinor: o.totalMinor,
        createdAt: o.createdAt.toISOString(),
      })),
    };
  }

  /** Approves, rejects, suspends, or sets pending review status for a shop. */
  async updateShopStatus(
    shopId: string,
    dto: UpdateShopStatusDto,
    adminUserId?: string,
  ): Promise<AdminShopRecord> {
    const existing = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!existing) {
      throw new NotFoundException('Shop not found.');
    }

    const updateData: { status: ShopStatus; isOpen?: boolean } = {
      status: dto.status,
    };
    if (dto.status !== ShopStatus.APPROVED) {
      updateData.isOpen = false;
    }

    const updated = await this.prisma.shop.update({
      where: { id: shopId },
      data: updateData,
      include: {
        owner: { select: { fullName: true, email: true, isActive: true } },
        city: { select: { name: true } },
        _count: { select: { products: true, orders: true } },
      },
    });

    await this.notifications?.createNotification({
      userId: updated.ownerId,
      type: 'SHOP_STATUS_CHANGED',
      title: `Shop Status Updated: ${dto.status.replace(/_/g, ' ')}`,
      message:
        dto.status === ShopStatus.APPROVED
          ? `Your shop "${updated.name}" is approved and ready to open for customer pre-orders.`
          : `Your shop "${updated.name}" status was set to ${dto.status.replace(/_/g, ' ')}.`,
    });

    await this.notifications?.recordActivity({
      actorId: adminUserId ?? null,
      actorRole: UserRole.ADMIN,
      action: 'SHOP_STATUS_CHANGED',
      targetType: 'SHOP',
      targetId: shopId,
      summary: `Shop "${updated.name}" status changed to ${dto.status}`,
    });

    return this.mapAdminShop(updated);
  }

  /** Lists platform customer, merchant, and admin accounts with search and filtering. */
  async listUsers(query: AdminUsersQueryDto): Promise<PaginatedResponse<AdminUserRecord>> {
    const { page, pageSize, skip } = this.normalizePagination(query);
    const where: Record<string, unknown> = {};

    if (query.role) where.role = query.role;
    if (query.status === 'ACTIVE') where.isActive = true;
    else if (query.status === 'SUSPENDED') where.isActive = false;

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: {
          _count: { select: { shops: true, orders: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    const items: AdminUserRecord[] = users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role as UserRole,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      shopCount: u._count.shops,
      orderCount: u._count.orders,
    }));

    return this.buildPaginatedResult(items, total, page, pageSize);
  }

  /** Returns detailed user record along with owned shops and recent customer orders. */
  async getUserById(userId: string): Promise<AdminUserDetail> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        shops: {
          select: { id: true, name: true, category: true, status: true, isOpen: true },
          orderBy: { createdAt: 'desc' },
        },
        orders: {
          include: { shop: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: { select: { shops: true, orders: true } },
      },
    });

    if (!user) {
      throw new NotFoundException('User account not found.');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role as UserRole,
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
      shopCount: user._count.shops,
      orderCount: user._count.orders,
      shops: user.shops.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        status: s.status as ShopStatus,
        isOpen: s.isOpen,
      })),
      recentOrders: user.orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        shopName: o.shop.name,
        status: o.status as OrderStatus,
        totalMinor: o.totalMinor,
        createdAt: o.createdAt.toISOString(),
      })),
    };
  }

  /** Safely suspends or reactivates a customer/merchant account without deleting history. */
  async updateUserStatus(
    targetUserId: string,
    adminUserId: string,
    dto: UpdateUserStatusDto,
  ): Promise<AdminUserRecord> {
    if (targetUserId === adminUserId && !dto.isActive) {
      throw new BadRequestException('You cannot suspend your own administrator account.');
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!existing) {
      throw new NotFoundException('User account not found.');
    }
    if (existing.role === UserRole.ADMIN && !dto.isActive) {
      throw new BadRequestException('Administrator accounts cannot be suspended via this action.');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isActive: dto.isActive },
      include: {
        _count: { select: { shops: true, orders: true } },
      },
    });

    await this.notifications?.recordActivity({
      actorId: adminUserId,
      actorRole: UserRole.ADMIN,
      action: 'USER_STATUS_CHANGED',
      targetType: 'USER',
      targetId: targetUserId,
      summary: `User ${updated.email} (${updated.role}) set to ${dto.isActive ? 'ACTIVE' : 'SUSPENDED'}`,
    });

    return {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName,
      role: updated.role as UserRole,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      shopCount: updated._count.shops,
      orderCount: updated._count.orders,
    };
  }

  /** Lists platform-wide orders with search, status, shop, date filters, and pagination. */
  async listOrders(query: AdminOrdersQueryDto): Promise<PaginatedResponse<AdminOrderRecord>> {
    const { page, pageSize, skip } = this.normalizePagination(query);
    const where: Record<string, unknown> = {};

    if (query.status) where.status = query.status;
    if (query.shopId && query.shopId !== 'all') where.shopId = query.shopId;

    if (query.dateFrom || query.dateTo) {
      const createdAt: { gte?: Date; lte?: Date } = {};
      if (query.dateFrom) {
        const from = new Date(`${query.dateFrom}T00:00:00.000Z`);
        if (Number.isNaN(from.getTime())) {
          throw new BadRequestException('Invalid dateFrom filter.');
        }
        createdAt.gte = from;
      }
      if (query.dateTo) {
        const to = new Date(`${query.dateTo}T23:59:59.999Z`);
        if (Number.isNaN(to.getTime())) {
          throw new BadRequestException('Invalid dateTo filter.');
        }
        createdAt.lte = to;
      }
      where.createdAt = createdAt;
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { id: { contains: search, mode: 'insensitive' } },
        { customer: { fullName: { contains: search, mode: 'insensitive' } } },
        { customer: { email: { contains: search, mode: 'insensitive' } } },
        { shop: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: {
          customer: { select: { fullName: true, email: true } },
          shop: {
            select: {
              name: true,
              address: true,
              pickupInstructions: true,
              status: true,
            },
          },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    const items: AdminOrderRecord[] = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerId: o.customerId,
      customerName: o.customer.fullName,
      customerEmail: o.customer.email,
      shopId: o.shopId,
      shopName: o.shop.name,
      shopAddress: o.shop.address,
      shopStatus: o.shop.status as ShopStatus,
      pickupInstructions: o.shop.pickupInstructions,
      status: o.status as OrderStatus,
      pickupCode: o.status === OrderStatus.PICKED_UP ? o.pickupCode : '••••••',
      pickupWindowLabel: o.pickupWindowLabel,
      pickupWindowStart: o.pickupWindowStart.toISOString(),
      pickupWindowEnd: o.pickupWindowEnd.toISOString(),
      scheduleMode: (o.scheduleMode as ScheduleMode | undefined) ?? ScheduleMode.READY_BY,
      requestedTime: o.requestedTime ? o.requestedTime.toISOString() : null,
      confirmedTime: o.confirmedTime ? o.confirmedTime.toISOString() : null,
      proposedTime: o.proposedTime ? o.proposedTime.toISOString() : null,
      proposedWindowLabel: o.proposedWindowLabel ?? null,
      scheduleStatus:
        (o.scheduleStatus as ScheduleNegotiationStatus | undefined) ??
        ScheduleNegotiationStatus.NONE,
      requiresCustomerConfirmation: o.requiresCustomerConfirmation ?? false,
      paymentMethod:
        (o.paymentMethod as PaymentMethod | undefined) ??
        PaymentMethod.CASH_AT_SHOP,
      paymentStatus:
        (o.paymentStatus as PaymentStatus | undefined) ??
        PaymentStatus.PAY_AT_SHOP,
      paymentReference: o.paymentReference ?? null,
      paymentSimulatedNotice: o.paymentSimulatedNotice ?? null,
      totalMinor: o.totalMinor,
      notes: o.notes,
      rejectionReason: (o as { rejectionReason?: string | null }).rejectionReason ?? null,
      createdAt: o.createdAt.toISOString(),
      items: o.items.map((item) => ({
        id: item.id,
        orderId: item.orderId,
        productId: item.productId,
        productNameSnapshot: item.productNameSnapshot,
        unitPriceMinor: item.unitPriceMinor,
        quantity: item.quantity,
        itemKind: (item.itemKind as OrderItemKind | undefined) ?? OrderItemKind.CATALOG,
        customText: item.customText ?? null,
        requestedQuantityText: item.requestedQuantityText ?? null,
        approvalStatus:
          (item.approvalStatus as OrderItemApprovalStatus | undefined) ??
          OrderItemApprovalStatus.CONFIRMED,
        merchantNote: item.merchantNote ?? null,
      })),
    }));

    return this.buildPaginatedResult(items, total, page, pageSize);
  }

  /** Lists merchant products for platform moderation with filters and pagination. */
  async listProducts(
    query: AdminProductsQueryDto,
  ): Promise<PaginatedResponse<AdminProductRecord>> {
    const { page, pageSize, skip } = this.normalizePagination(query);
    const where: Record<string, unknown> = {};

    if (query.moderationStatus) where.moderationStatus = query.moderationStatus;
    if (query.shopId && query.shopId !== 'all') where.shopId = query.shopId;
    if (query.category && query.category !== 'All') where.category = query.category;

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        { shop: { name: { contains: search, mode: 'insensitive' } } },
        { shop: { owner: { fullName: { contains: search, mode: 'insensitive' } } } },
      ];
    }

    const [total, products] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: {
          shop: {
            select: {
              name: true,
              status: true,
              owner: { select: { fullName: true, email: true } },
            },
          },
        },
        orderBy: [{ moderationStatus: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]);

    const items: AdminProductRecord[] = products.map((p) => this.mapAdminProduct(p));
    return this.buildPaginatedResult(items, total, page, pageSize);
  }

  /** Updates product moderation state (APPROVED/REJECTED/PENDING) or availability. */
  async moderateProduct(
    productId: string,
    dto: ModerateProductDto,
    adminUserId?: string,
  ): Promise<AdminProductRecord> {
    if (dto.moderationStatus === undefined && dto.isAvailable === undefined) {
      throw new BadRequestException(
        'Provide moderationStatus or isAvailable to update product moderation.',
      );
    }

    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new NotFoundException('Product not found.');
    }

    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: {
        moderationStatus: dto.moderationStatus,
        isAvailable: dto.isAvailable,
      },
      include: {
        shop: {
          select: {
            name: true,
            status: true,
            owner: { select: { fullName: true, email: true } },
          },
        },
      },
    });

    await this.notifications?.recordActivity({
      actorId: adminUserId ?? null,
      actorRole: UserRole.ADMIN,
      action: 'PRODUCT_MODERATED',
      targetType: 'PRODUCT',
      targetId: productId,
      summary: `Product "${updated.name}" updated (moderation=${updated.moderationStatus}, available=${updated.isAvailable})`,
    });

    return this.mapAdminProduct(updated);
  }

  /** Computes PostgreSQL-backed order trends, shop performance, and top products using bounded DB aggregations. */
  async getAnalytics(): Promise<AdminAnalyticsData> {
    const days = 14;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const windowStart = new Date(today);
    windowStart.setDate(today.getDate() - (days - 1));

    const [
      statusGroups,
      shopStatusGroups,
      recentOrders,
      shops,
      orderItems,
    ] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ['shopId', 'status'],
        _count: { _all: true },
        _sum: { totalMinor: true },
      }),
      this.prisma.order.findMany({
        where: {
          createdAt: { gte: windowStart },
        },
        select: {
          status: true,
          totalMinor: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      }),
      this.prisma.shop.findMany({
        select: {
          id: true,
          name: true,
          category: true,
          status: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.orderItem.findMany({
        where: {
          order: {
            createdAt: { gte: windowStart },
            status: {
              notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
            },
          },
        },
        select: {
          productId: true,
          productNameSnapshot: true,
          unitPriceMinor: true,
          quantity: true,
          order: {
            select: {
              shop: { select: { name: true } },
            },
          },
        },
        orderBy: { id: 'desc' },
        take: 5000,
      }),
    ]);

    const dayMap = new Map<
      string,
      { date: string; label: string; orders: number; completedOrders: number; orderTotalMinor: number }
    >();
    for (let i = 0; i < days; i++) {
      const d = new Date(windowStart);
      d.setDate(windowStart.getDate() + i);
      const key = this.toLocalDateKey(d);
      const label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      dayMap.set(key, { date: key, label, orders: 0, completedOrders: 0, orderTotalMinor: 0 });
    }

    const statusCounts = new Map<OrderStatus, number>();
    for (const s of Object.values(OrderStatus)) {
      statusCounts.set(s, 0);
    }
    for (const grp of statusGroups ?? []) {
      const st = grp.status as OrderStatus;
      statusCounts.set(st, grp._count._all);
    }

    const shopPerfMap = new Map<
      string,
      { totalOrders: number; completedOrders: number; orderTotalMinor: number; pickedUpTotalMinor: number }
    >();
    for (const shop of shops) {
      shopPerfMap.set(shop.id, {
        totalOrders: 0,
        completedOrders: 0,
        orderTotalMinor: 0,
        pickedUpTotalMinor: 0,
      });
    }

    for (const grp of shopStatusGroups ?? []) {
      const perf = shopPerfMap.get(grp.shopId);
      if (!perf) continue;
      const status = grp.status as OrderStatus;
      const isCancelledOrRejected =
        status === OrderStatus.CANCELLED || status === OrderStatus.REJECTED;
      const totalMinor = grp._sum.totalMinor ?? 0;

      perf.totalOrders += grp._count._all;
      if (status === OrderStatus.PICKED_UP) {
        perf.completedOrders += grp._count._all;
        perf.pickedUpTotalMinor += totalMinor;
      }
      if (!isCancelledOrRejected) {
        perf.orderTotalMinor += totalMinor;
      }
    }

    for (const o of recentOrders) {
      const status = o.status as OrderStatus;
      const isCancelledOrRejected =
        status === OrderStatus.CANCELLED || status === OrderStatus.REJECTED;
      if (o.createdAt >= windowStart) {
        const key = this.toLocalDateKey(o.createdAt);
        const bucket = dayMap.get(key);
        if (bucket) {
          bucket.orders++;
          if (status === OrderStatus.PICKED_UP) bucket.completedOrders++;
          if (!isCancelledOrRejected) bucket.orderTotalMinor += o.totalMinor;
        }
      }
    }

    const topProductMap = new Map<
      string,
      {
        productId: string;
        productName: string;
        shopName: string;
        unitsOrdered: number;
        grossOrderTotalMinor: number;
      }
    >();

    for (const item of orderItems) {
      if (!item.productId) continue;
      const existing = topProductMap.get(item.productId) ?? {
        productId: item.productId,
        productName: item.productNameSnapshot,
        shopName: item.order.shop.name,
        unitsOrdered: 0,
        grossOrderTotalMinor: 0,
      };
      existing.unitsOrdered += item.quantity;
      existing.grossOrderTotalMinor += item.unitPriceMinor * item.quantity;
      topProductMap.set(item.productId, existing);
    }

    const shopPerformance = shops
      .map((s) => {
        const perf = shopPerfMap.get(s.id) ?? {
          totalOrders: 0,
          completedOrders: 0,
          orderTotalMinor: 0,
          pickedUpTotalMinor: 0,
        };
        return {
          shopId: s.id,
          shopName: s.name,
          category: s.category,
          status: s.status as ShopStatus,
          ...perf,
        };
      })
      .sort((a, b) => b.orderTotalMinor - a.orderTotalMinor || b.totalOrders - a.totalOrders)
      .slice(0, 10);

    const topProducts = Array.from(topProductMap.values())
      .sort((a, b) => b.unitsOrdered - a.unitsOrdered || b.grossOrderTotalMinor - a.grossOrderTotalMinor)
      .slice(0, 8);

    return {
      ordersOverTime: Array.from(dayMap.values()),
      statusDistribution: Array.from(statusCounts.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      shopPerformance,
      topProducts,
      totalsNote:
        'Quick Pick uses Pay-at-Pickup (Cash at Shop) and DEMO / SIMULATED UPI payments (portfolio simulation only; no real money transfers). Gross order totals exclude cancelled/rejected orders.',
    };
  }

  /** Lists payment records across orders with clear DEMO / SIMULATED badges for UPI demo entries. */
  async listPayments(
    query: AdminPaymentsQueryDto,
  ): Promise<PaginatedResponse<AdminPaymentRecord>> {
    const { page, pageSize, skip } = this.normalizePagination(query);
    const where: Record<string, unknown> = {};
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
    if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { paymentReference: { contains: search, mode: 'insensitive' } },
        { customer: { fullName: { contains: search, mode: 'insensitive' } } },
        { shop: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, orders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: {
          customer: { select: { fullName: true, email: true } },
          shop: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    const items: AdminPaymentRecord[] = orders.map((o) => {
      const method = (o.paymentMethod as PaymentMethod) ?? PaymentMethod.CASH_AT_SHOP;
      const isSimulated = method === PaymentMethod.UPI_DEMO;
      return {
        orderId: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customer.fullName,
        customerEmail: o.customer.email,
        shopId: o.shopId,
        shopName: o.shop.name,
        paymentMethod: method,
        paymentStatus: (o.paymentStatus as PaymentStatus) ?? PaymentStatus.PAY_AT_SHOP,
        paymentReference: o.paymentReference,
        totalMinor: o.totalMinor,
        isSimulated,
        simulatedLabel: isSimulated
          ? 'DEMO / SIMULATED UPI (No real payment)'
          : 'CASH AT SHOP',
        orderStatus: o.status as OrderStatus,
        createdAt: o.createdAt.toISOString(),
      };
    });

    return this.buildPaginatedResult(items, total, page, pageSize);
  }

  /** Lists recent audit/activity logs for admin governance, merchant actions, and demo payments. */
  async listActivityLogs(
    query: AdminPaginationQueryDto,
  ): Promise<PaginatedResponse<ActivityLogRecord>> {
    const { page, pageSize, skip } = this.normalizePagination(query);
    const where: Record<string, unknown> = {};
    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { action: { contains: search, mode: 'insensitive' } },
        { summary: { contains: search, mode: 'insensitive' } },
        { targetId: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, logs] = await Promise.all([
      this.prisma.activityLog.count({ where }),
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    const items: ActivityLogRecord[] = logs.map((l) => ({
      id: l.id,
      actorId: l.actorId,
      actorEmail: l.actorEmail,
      actorRole: (l.actorRole as UserRole | null) ?? null,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId,
      summary: l.summary,
      createdAt: l.createdAt.toISOString(),
    }));

    return this.buildPaginatedResult(items, total, page, pageSize);
  }

  /** Lists customer/merchant support tickets and order complaints for admin resolution. */
  async listSupportTickets(
    query: AdminSupportTicketsQueryDto,
  ): Promise<PaginatedResponse<SupportTicketRecord>> {
    const { page, pageSize, skip } = this.normalizePagination(query);
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: 'insensitive' } },
        { message: { contains: search, mode: 'insensitive' } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, rows] = await Promise.all([
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { fullName: true, email: true } },
          order: { select: { orderNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    const items: SupportTicketRecord[] = rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      userName: row.user.fullName,
      userEmail: row.user.email,
      orderId: row.orderId,
      orderNumber: row.order?.orderNumber ?? null,
      subject: row.subject,
      message: row.message,
      status: row.status as SupportTicketStatus,
      adminNotes: row.adminNotes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    return this.buildPaginatedResult(items, total, page, pageSize);
  }

  async updateSupportTicket(
    ticketId: string,
    adminUserId: string,
    dto: UpdateSupportTicketDto,
  ): Promise<SupportTicketRecord> {
    const existing = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!existing) {
      throw new NotFoundException('Support ticket not found.');
    }

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: dto.status,
        adminNotes: dto.adminNotes?.trim(),
      },
      include: {
        user: { select: { fullName: true, email: true } },
        order: { select: { orderNumber: true } },
      },
    });

    await this.notifications?.createNotification({
      userId: updated.userId,
      type: 'SUPPORT_TICKET_UPDATED',
      title: `Support Ticket Update: ${updated.subject}`,
      message: `Ticket status changed to ${updated.status}${updated.adminNotes ? ` — ${updated.adminNotes}` : ''}.`,
      orderId: updated.orderId,
    });
    await this.notifications?.recordActivity({
      actorId: adminUserId,
      actorRole: UserRole.ADMIN,
      action: 'SUPPORT_TICKET_UPDATED',
      targetType: 'SUPPORT_TICKET',
      targetId: ticketId,
      summary: `Support ticket "${updated.subject}" marked ${updated.status}`,
    });

    return {
      id: updated.id,
      userId: updated.userId,
      userName: updated.user.fullName,
      userEmail: updated.user.email,
      orderId: updated.orderId,
      orderNumber: updated.order?.orderNumber ?? null,
      subject: updated.subject,
      message: updated.message,
      status: updated.status as SupportTicketStatus,
      adminNotes: updated.adminNotes,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  private toLocalDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private normalizePagination(query: AdminPaginationQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const skip = (page - 1) * pageSize;
    return { page, pageSize, skip };
  }

  private buildPaginatedResult<T>(
    items: T[],
    total: number,
    page: number,
    pageSize: number,
  ): PaginatedResponse<T> {
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  private mapAdminShop(shop: {
    id: string;
    ownerId: string;
    cityId: string;
    name: string;
    neighborhood: string;
    category: string;
    tagline: string;
    description: string | null;
    address: string;
    latitude: number;
    longitude: number;
    status: string;
    isOpen: boolean;
    rating: number;
    reviewCount: number;
    prepMinutesMin: number;
    prepMinutesMax: number;
    openHours: string;
    pickupInstructions: string;
    accentGradient: string;
    createdAt: Date;
    owner: { fullName: string; email: string; isActive: boolean };
    city: { name: string };
    _count: { products: number; orders: number };
  }): AdminShopRecord {
    return {
      id: shop.id,
      ownerId: shop.ownerId,
      cityId: shop.cityId,
      name: shop.name,
      neighborhood: shop.neighborhood,
      category: shop.category,
      tagline: shop.tagline,
      description: shop.description,
      address: shop.address,
      latitude: shop.latitude,
      longitude: shop.longitude,
      status: shop.status as ShopStatus,
      isOpen: shop.isOpen,
      rating: shop.rating,
      reviewCount: shop.reviewCount,
      prepMinutesMin: shop.prepMinutesMin,
      prepMinutesMax: shop.prepMinutesMax,
      openHours: shop.openHours,
      pickupInstructions: shop.pickupInstructions,
      accentGradient: shop.accentGradient,
      createdAt: shop.createdAt.toISOString(),
      ownerName: shop.owner.fullName,
      ownerEmail: shop.owner.email,
      ownerIsActive: shop.owner.isActive,
      cityName: shop.city.name,
      productCount: shop._count.products,
      orderCount: shop._count.orders,
    };
  }

  private mapAdminProduct(product: {
    id: string;
    shopId: string;
    name: string;
    category: string;
    description: string | null;
    priceMinor: number;
    currency: string;
    stockCount: number;
    isAvailable: boolean;
    moderationStatus: string;
    unitLabel: string;
    badge: string | null;
    imageUrl: string | null;
    createdAt: Date;
    shop: {
      name: string;
      status: string;
      owner: { fullName: string; email: string };
    };
  }): AdminProductRecord {
    return {
      id: product.id,
      shopId: product.shopId,
      name: product.name,
      category: product.category,
      description: product.description,
      priceMinor: product.priceMinor,
      currency: product.currency,
      stockCount: product.stockCount,
      isAvailable: product.isAvailable,
      moderationStatus: product.moderationStatus as ProductModerationStatus,
      unitLabel: product.unitLabel,
      badge: product.badge,
      imageUrl: product.imageUrl,
      shopName: product.shop.name,
      shopStatus: product.shop.status as ShopStatus,
      merchantName: product.shop.owner.fullName,
      merchantEmail: product.shop.owner.email,
      createdAt: product.createdAt.toISOString(),
    };
  }
}
