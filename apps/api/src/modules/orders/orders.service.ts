import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MerchantDashboardSummary,
  OrderItemApprovalStatus,
  OrderItemKind,
  OrderStatus,
  OrderSummary,
  PaymentMethod,
  PaymentStatus,
  ProductModerationStatus,
  ScheduleMode,
  ScheduleNegotiationStatus,
  ShopStatus,
  UserRole,
} from '@quickpick/shared-types';
import {
  canTransitionOrderStatus,
  validateScheduleTimeAgainstShop,
} from '@quickpick/validation';
import { randomInt } from 'crypto';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import {
  isSandboxCustomerEmail,
  isSandboxMerchantEmail,
  isSandboxShopId,
} from '../../config/demo-sandbox.config';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { SimulatePaymentDto } from './dto/simulate-payment.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { VerifyPickupDto } from './dto/verify-pickup.dto';

const MAX_ORDER_TOTAL_MINOR = 2_000_000_000;
const MAX_PICKUP_FAILED_ATTEMPTS = 5;
const PICKUP_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_PICKUP_COOLDOWN_ENTRIES = 5000;

interface PickupAttemptState {
  failures: number;
  lockedUntil: number;
  lastSeen: number;
}

@Injectable()
export class OrdersService {
  private readonly pickupAttemptMap = new Map<string, PickupAttemptState>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly configService?: ConfigService,
  ) { }

  async createOrder(
    customerId: string,
    dto: CreateOrderDto,
  ): Promise<OrderSummary> {
    const catalogInputs = dto.items ?? [];
    const customInputs = (dto.customItems ?? []).filter(
      (item) => item.customText?.trim().length > 0,
    );

    if (catalogInputs.length === 0 && customInputs.length === 0) {
      throw new BadRequestException(
        'Order must contain at least one catalog product or free-text request.',
      );
    }

    const mergedQuantities = new Map<string, number>();
    const mergedCustomTexts = new Map<string, string>();
    for (const item of catalogInputs) {
      mergedQuantities.set(
        item.productId,
        (mergedQuantities.get(item.productId) ?? 0) + item.quantity,
      );
      const cleanCustom = item.customText?.trim();
      if (cleanCustom && !mergedCustomTexts.has(item.productId)) {
        mergedCustomTexts.set(item.productId, cleanCustom);
      }
    }

    const productIds = Array.from(mergedQuantities.keys());
    const scheduleMode = dto.scheduleMode ?? ScheduleMode.READY_BY;
    const paymentMethod = dto.paymentMethod ?? PaymentMethod.CASH_AT_SHOP;

    let pickupWindowStart: Date;
    let requestedTime: Date | null = null;
    if (dto.requestedTime) {
      requestedTime = new Date(dto.requestedTime);
      pickupWindowStart = requestedTime;
    } else {
      const offsetMins = dto.pickupOffsetMinutes ?? 20;
      pickupWindowStart = new Date(Date.now() + offsetMins * 60 * 1000);
    }
    const pickupWindowEnd = new Date(
      pickupWindowStart.getTime() + 30 * 60 * 1000,
    );

    const createdOrder = await this.prisma.$transaction(async (tx) => {
      const shop = await tx.shop.findUnique({
        where: { id: dto.shopId },
        include: {
          owner: {
            select: { isActive: true },
          },
        },
      });
      if (!shop) {
        throw new NotFoundException('Shop not found.');
      }
      if ((shop as { owner?: { isActive?: boolean } }).owner?.isActive === false) {
        throw new BadRequestException(
          'This shop owner account is suspended and cannot accept new pre-orders.',
        );
      }
      if (shop.status !== ShopStatus.APPROVED) {
        throw new BadRequestException(
          `This shop is currently ${shop.status.toLowerCase()} and cannot accept new pre-orders.`,
        );
      }
      if (!shop.isOpen) {
        throw new BadRequestException(
          'This shop is currently closed for new pre-orders.',
        );
      }

      if (dto.requestedTime) {
        const scheduleCheck = validateScheduleTimeAgainstShop(dto.requestedTime, {
          openHours: shop.openHours,
          prepMinutesMin: shop.prepMinutesMin,
        });
        if (!scheduleCheck.valid) {
          throw new BadRequestException(scheduleCheck.reason);
        }
      }

      const products =
        productIds.length > 0
          ? await tx.product.findMany({
            where: {
              id: { in: productIds },
              shopId: dto.shopId,
            },
          })
          : [];

      if (products.length !== productIds.length) {
        throw new BadRequestException(
          'One or more selected products do not belong to this shop.',
        );
      }

      let totalMinor = 0;
      const orderItemsData: Array<{
        productId: string | null;
        productNameSnapshot: string;
        unitPriceMinor: number;
        quantity: number;
        itemKind: OrderItemKind;
        customText?: string | null;
        requestedQuantityText?: string | null;
        approvalStatus: OrderItemApprovalStatus;
      }> = [];

      for (const product of products) {
        const moderation = (product as { moderationStatus?: string }).moderationStatus;
        if (
          moderation === ProductModerationStatus.PENDING ||
          moderation === ProductModerationStatus.REJECTED
        ) {
          throw new BadRequestException(
            `Product "${product.name}" is not approved for pre-order.`,
          );
        }
        const requestedQty = mergedQuantities.get(product.id) ?? 0;
        if (!product.isAvailable || product.stockCount < requestedQty) {
          throw new ConflictException(
            `Insufficient stock for "${product.name}". Available: ${product.stockCount}.`,
          );
        }

        const updatedStock = await tx.product.updateMany({
          where: {
            id: product.id,
            shopId: dto.shopId,
            isAvailable: true,
            stockCount: { gte: requestedQty },
          },
          data: {
            stockCount: { decrement: requestedQty },
          },
        });

        if (updatedStock.count === 0) {
          throw new ConflictException(
            `Stock changed while placing order for "${product.name}". Please retry.`,
          );
        }

        totalMinor += product.priceMinor * requestedQty;
        if (
          !Number.isSafeInteger(totalMinor) ||
          totalMinor > MAX_ORDER_TOTAL_MINOR
        ) {
          throw new BadRequestException(
            'Order total exceeds maximum allowed reservation limit.',
          );
        }
        orderItemsData.push({
          productId: product.id,
          productNameSnapshot: product.name,
          unitPriceMinor: product.priceMinor,
          quantity: requestedQty,
          itemKind: OrderItemKind.CATALOG,
          customText: mergedCustomTexts.get(product.id) ?? null,
          approvalStatus: OrderItemApprovalStatus.CONFIRMED,
        });
      }

      for (const custom of customInputs) {
        const qty = custom.quantity ?? 1;
        const cleanText = custom.customText.trim();
        orderItemsData.push({
          productId: null,
          productNameSnapshot: cleanText,
          unitPriceMinor: 0,
          quantity: qty,
          itemKind: OrderItemKind.CUSTOM_TEXT,
          customText: cleanText,
          requestedQuantityText: custom.requestedQuantityText?.trim() || `${qty}`,
          approvalStatus: OrderItemApprovalStatus.PENDING_MERCHANT,
        });
      }

      const pickupCode = await this.generateUniquePickupCode(tx, dto.shopId);
      const orderNumber = await this.generateUniqueOrderNumber(tx);
      const isUpiDemo = paymentMethod === PaymentMethod.UPI_DEMO;

      return tx.order.create({
        data: {
          orderNumber,
          customerId,
          shopId: dto.shopId,
          status: OrderStatus.PENDING,
          pickupCode,
          pickupWindowLabel:
            dto.pickupWindowLabel?.trim() ||
            (scheduleMode === ScheduleMode.PICKUP_AT
              ? 'Pickup At Scheduled Window'
              : 'Ready By Express Pickup (15–20 mins)'),
          pickupWindowStart,
          pickupWindowEnd,
          scheduleMode,
          requestedTime,
          scheduleStatus: ScheduleNegotiationStatus.NONE,
          paymentMethod,
          paymentStatus: isUpiDemo
            ? PaymentStatus.DEMO_PENDING
            : PaymentStatus.PAY_AT_SHOP,
          paymentReference: isUpiDemo ? `DEMO-UPI-${orderNumber}` : null,
          paymentSimulatedNotice: isUpiDemo
            ? 'DEMO / SIMULATED UPI payment (no real money transferred)'
            : null,
          totalMinor,
          notes: dto.notes?.trim() || null,
          items: {
            create: orderItemsData,
          },
        },
        include: {
          shop: {
            select: {
              ownerId: true,
              name: true,
              address: true,
              pickupInstructions: true,
            },
          },
          items: true,
        },
      });
    });

    const shopOwnerId = (createdOrder.shop as { ownerId?: string })?.ownerId;
    if (shopOwnerId) {
      await this.notifications?.createNotification({
        userId: shopOwnerId,
        type: 'NEW_ORDER',
        title: 'New pre-order received.',
        message: `Order ${createdOrder.orderNumber} is waiting for your acceptance.`,
        orderId: createdOrder.id,
      });
    }
    await this.notifications?.recordActivity({
      actorId: customerId,
      actorRole: UserRole.CUSTOMER,
      action: 'ORDER_CREATED',
      targetType: 'ORDER',
      targetId: createdOrder.id,
      summary: `Order ${createdOrder.orderNumber} created (${paymentMethod}, ${scheduleMode})`,
      metadata: { customItemsCount: customInputs.length },
    });

    const maskCustomerNotes =
      (await this.isSandboxCustomerId(customerId)) ||
      isSandboxShopId(dto.shopId, this.configService);

    return this.toOrderSummary(createdOrder, {
      maskPickupCode: this.shouldMaskPickupCode(
        createdOrder.status as OrderStatus,
        UserRole.CUSTOMER,
      ),
      maskCustomerNotes,
    });
  }

  async listCustomerOrders(customerId: string): Promise<OrderSummary[]> {
    const isSandboxCust = await this.isSandboxCustomerId(customerId);
    const orders = await this.prisma.order.findMany({
      where: { customerId },
      include: {
        shop: {
          select: {
            name: true,
            address: true,
            pickupInstructions: true,
          },
        },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return orders.map((o) =>
      this.toOrderSummary(o, {
        maskPickupCode: this.shouldMaskPickupCode(
          o.status as OrderStatus,
          UserRole.CUSTOMER,
        ),
        maskCustomerNotes:
          isSandboxCust || isSandboxShopId(o.shopId, this.configService),
      }),
    );
  }

  async listMerchantOrders(
    merchantId: string,
    status?: OrderStatus,
    shopId?: string,
  ): Promise<OrderSummary[]> {
    await this.assertMerchantHasApprovedShop(merchantId);
    if (shopId) {
      await this.assertMerchantOwnsShop(merchantId, shopId, true);
    }

    const where: Record<string, unknown> = {
      shop: { ownerId: merchantId },
    };
    if (status) {
      where.status = status;
    }
    if (shopId) {
      where.shopId = shopId;
    }

    const merchantUser = await this.prisma.user?.findUnique?.({
      where: { id: merchantId },
      select: { email: true },
    });
    const isSandboxMerchant = isSandboxMerchantEmail(
      merchantUser?.email,
      this.configService,
    );

    const orders = await this.prisma.order.findMany({
      where,
      include: {
        customer: {
          select: {
            fullName: true,
            email: true,
            phone: true,
          },
        },
        shop: {
          select: {
            name: true,
            address: true,
            pickupInstructions: true,
            owner: { select: { email: true } },
          },
        },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return orders.map((o) => {
      const maskCustomerPii =
        isSandboxMerchant ||
        isSandboxShopId(o.shopId, this.configService) ||
        isSandboxMerchantEmail(
          (o.shop as { owner?: { email?: string } })?.owner?.email,
          this.configService,
        );
      return this.toOrderSummary(o, {
        maskPickupCode: this.shouldMaskPickupCode(
          o.status as OrderStatus,
          UserRole.MERCHANT,
        ),
        maskCustomerPii,
      });
    });
  }

  async getMerchantSummary(
    merchantId: string,
    shopId?: string,
  ): Promise<MerchantDashboardSummary> {
    await this.assertMerchantHasApprovedShop(merchantId);
    if (shopId) {
      await this.assertMerchantOwnsShop(merchantId, shopId, true);
    }

    const where: Record<string, unknown> = {
      shop: { ownerId: merchantId },
    };
    if (shopId) {
      where.shopId = shopId;
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [statusGroups, todayTotalAgg, todayValidSalesAgg] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
      this.prisma.order.aggregate({
        where: { ...where, createdAt: { gte: startOfToday } },
        _count: { _all: true },
      }),
      this.prisma.order.aggregate({
        where: {
          ...where,
          createdAt: { gte: startOfToday },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        },
        _sum: { totalMinor: true },
      }),
    ]);

    let totalOrders = 0;
    let pendingOrders = 0;
    let confirmedOrders = 0;
    let preparingOrders = 0;
    let readyForPickupOrders = 0;
    let completedOrders = 0;
    let cancelledOrRejectedOrders = 0;

    for (const group of statusGroups) {
      const count = group._count._all;
      totalOrders += count;
      switch (group.status) {
        case OrderStatus.PENDING:
          pendingOrders = count;
          break;
        case OrderStatus.CONFIRMED:
          confirmedOrders = count;
          break;
        case OrderStatus.PREPARING:
          preparingOrders = count;
          break;
        case OrderStatus.READY_FOR_PICKUP:
          readyForPickupOrders = count;
          break;
        case OrderStatus.PICKED_UP:
          completedOrders = count;
          break;
        case OrderStatus.CANCELLED:
        case OrderStatus.REJECTED:
          cancelledOrRejectedOrders += count;
          break;
      }
    }

    return {
      totalOrders,
      pendingOrders,
      confirmedOrders,
      preparingOrders,
      readyForPickupOrders,
      completedOrders,
      cancelledOrRejectedOrders,
      todayOrdersCount: todayTotalAgg._count._all,
      todaySalesMinor: todayValidSalesAgg._sum.totalMinor ?? 0,
    };
  }

  async verifyPickupByCode(
    merchantId: string,
    dto: VerifyPickupDto,
  ): Promise<OrderSummary> {
    await this.assertMerchantHasApprovedShop(merchantId);
    if (dto.shopId) {
      await this.assertMerchantOwnsShop(merchantId, dto.shopId, true);
    }

    const attemptKey = `verify:${merchantId}:${dto.shopId ?? '*'}`;
    this.assertPickupVerificationAllowed(attemptKey);

    const code = dto.pickupCode.trim();
    const where: Record<string, unknown> = {
      pickupCode: code,
      shop: { ownerId: merchantId },
    };
    if (dto.shopId) {
      where.shopId = dto.shopId;
    }

    const matchingOrders = await this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    if (matchingOrders.length === 0) {
      this.recordFailedPickupAttempt(attemptKey);
      throw new NotFoundException(
        'No order found matching this 6-digit pickup verification code.',
      );
    }

    const readyOrder = matchingOrders.find(
      (o) => o.status === OrderStatus.READY_FOR_PICKUP,
    );

    if (!readyOrder) {
      const latest = matchingOrders[0];
      throw new BadRequestException(
        `Order ${latest.orderNumber} is currently ${latest.status}. Only READY_FOR_PICKUP orders can be completed.`,
      );
    }

    const completed = await this.updateOrderStatus(readyOrder.id, merchantId, {
      status: OrderStatus.PICKED_UP,
      pickupCode: code,
    });
    this.clearPickupAttempts(attemptKey);
    this.clearPickupAttempts(`verify:${merchantId}:*`);
    return completed;
  }

  async getOrderById(
    orderId: string,
    user: AuthenticatedUser,
  ): Promise<OrderSummary> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        customer: {
          select: {
            fullName: true,
            email: true,
            phone: true,
          },
        },
        shop: {
          select: {
            ownerId: true,
            name: true,
            address: true,
            pickupInstructions: true,
            owner: { select: { email: true } },
          },
        },
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    const isOwnerCustomer = order.customerId === user.userId;
    const isShopOwner = order.shop.ownerId === user.userId;
    const isAdmin = user.role === UserRole.ADMIN;

    if (!isOwnerCustomer && !isShopOwner && !isAdmin) {
      throw new ForbiddenException('You do not have access to this order.');
    }

    const actorRole = isOwnerCustomer
      ? UserRole.CUSTOMER
      : isShopOwner
        ? UserRole.MERCHANT
        : UserRole.ADMIN;

    const maskPickupCode = this.shouldMaskPickupCode(
      order.status as OrderStatus,
      actorRole,
    );
    const maskCustomerPii =
      actorRole === UserRole.MERCHANT &&
      (isSandboxMerchantEmail(user.email, this.configService) ||
        isSandboxShopId(order.shopId, this.configService) ||
        isSandboxMerchantEmail(
          (order.shop as { owner?: { email?: string } })?.owner?.email,
          this.configService,
        ));

    const maskCustomerNotes =
      maskCustomerPii ||
      isSandboxCustomerEmail(user.email, this.configService) ||
      (await this.isSandboxCustomerId(order.customerId));

    return this.toOrderSummary(order, {
      maskPickupCode,
      maskCustomerPii,
      maskCustomerNotes,
    });
  }

  async updateOrderStatus(
    orderId: string,
    merchantId: string,
    dto: UpdateOrderStatusDto,
  ): Promise<OrderSummary> {
    if (dto.status === OrderStatus.PICKED_UP) {
      this.assertPickupVerificationAllowed(`order:${orderId}`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          shop: {
            select: {
              ownerId: true,
              name: true,
              address: true,
              pickupInstructions: true,
              status: true,
              owner: {
                select: {
                  isActive: true,
                },
              },
            },
          },
          items: true,
        },
      });

      if (!order) {
        throw new NotFoundException('Order not found.');
      }
      if (order.shop.ownerId !== merchantId) {
        throw new ForbiddenException('You do not own this order’s shop.');
      }
      const shopStatus = (order.shop as { status?: string }).status;
      if (shopStatus && shopStatus !== ShopStatus.APPROVED) {
        throw new ForbiddenException(
          'Shop must be approved and not suspended before performing order fulfillment actions.',
        );
      }
      if ((order.shop as { owner?: { isActive?: boolean } }).owner?.isActive === false) {
        throw new ForbiddenException(
          'Shop owner account is currently suspended.',
        );
      }

      const currentStatus = order.status as OrderStatus;
      if (!canTransitionOrderStatus(currentStatus, dto.status)) {
        throw new BadRequestException(
          `Cannot transition order from ${currentStatus} to ${dto.status}.`,
        );
      }

      if (dto.status === OrderStatus.PICKED_UP) {
        if (!dto.pickupCode || dto.pickupCode.trim() !== order.pickupCode) {
          this.recordFailedPickupAttempt(`order:${orderId}`);
          throw new BadRequestException(
            'Valid pickup verification code is required to complete pickup.',
          );
        }
        this.clearPickupAttempts(`order:${orderId}`);
      }

      const updateData: Record<string, unknown> = { status: dto.status };
      if (dto.status === OrderStatus.REJECTED) {
        const cleanReason = dto.rejectionReason?.trim();
        if (!cleanReason) {
          throw new BadRequestException(
            'Please provide a reason for rejecting this order.',
          );
        }
        updateData.rejectionReason = cleanReason;
      }

      if (dto.status === OrderStatus.CONFIRMED) {
        updateData.pickupCode = await this.generateUniquePickupCode(
          tx,
          order.shopId,
          order.shop.ownerId,
        );
        updateData.requiresCustomerConfirmation = false;
        updateData.scheduleStatus = ScheduleNegotiationStatus.CONFIRMED;
        updateData.confirmedTime =
          (order as { requestedTime?: Date | null }).requestedTime ??
          order.pickupWindowStart;
      }
      if (
        (dto.status === OrderStatus.REJECTED ||
          dto.status === OrderStatus.CANCELLED) &&
        (order as { paymentMethod?: string }).paymentMethod ===
        PaymentMethod.UPI_DEMO
      ) {
        updateData.paymentStatus = PaymentStatus.VOIDED;
      }

      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: currentStatus },
        data: updateData,
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          'Order status was already updated concurrently. Please refresh and retry.',
        );
      }

      if (
        dto.status === OrderStatus.REJECTED ||
        dto.status === OrderStatus.CANCELLED
      ) {
        await this.restoreOrderStock(tx, order.items);
      }

      const refreshed = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          customer: {
            select: {
              fullName: true,
              email: true,
              phone: true,
            },
          },
          shop: {
            select: {
              name: true,
              address: true,
              pickupInstructions: true,
              owner: { select: { email: true } },
            },
          },
          items: true,
        },
      });

      if (!refreshed) {
        throw new NotFoundException('Order not found after update.');
      }

      return refreshed;
    });

    const maskCustomerPii =
      isSandboxShopId(updated.shopId, this.configService) ||
      isSandboxMerchantEmail(
        (updated.shop as { owner?: { email?: string } })?.owner?.email,
        this.configService,
      );

    const shopName = updated.shop?.name ?? 'Shop';
    const rejectionReason = (updated as { rejectionReason?: string | null })
      .rejectionReason;
    if (
      updated.status === OrderStatus.CONFIRMED ||
      updated.status === OrderStatus.READY_FOR_PICKUP ||
      updated.status === OrderStatus.PICKED_UP ||
      updated.status === OrderStatus.REJECTED
    ) {
      await this.notifications?.createNotification({
        userId: updated.customerId,
        type: `ORDER_${updated.status}`,
        title:
          updated.status === OrderStatus.CONFIRMED
            ? 'Your order has been accepted.'
            : updated.status === OrderStatus.READY_FOR_PICKUP
              ? 'Your order is ready for pickup.'
              : updated.status === OrderStatus.PICKED_UP
                ? 'Your order has been successfully delivered.'
                : `Order ${updated.orderNumber} was rejected`,
        message:
          updated.status === OrderStatus.CONFIRMED
            ? `${shopName} accepted order ${updated.orderNumber}.`
            : updated.status === OrderStatus.READY_FOR_PICKUP
              ? `${shopName} marked order ${updated.orderNumber} ready. Share your pickup OTP at collection.`
              : updated.status === OrderStatus.PICKED_UP
                ? `${shopName} confirmed pickup for order ${updated.orderNumber}.`
                : `${shopName} could not fulfil order ${updated.orderNumber}. Reason: ${rejectionReason ?? 'Rejected by shop.'}`,
        orderId: updated.id,
      });
    }
    await this.notifications?.recordActivity({
      actorId: merchantId,
      actorRole: UserRole.MERCHANT,
      action: 'ORDER_STATUS_CHANGED',
      targetType: 'ORDER',
      targetId: updated.id,
      summary:
        updated.status === OrderStatus.REJECTED && rejectionReason
          ? `Order ${updated.orderNumber} rejected (${rejectionReason})`
          : `Order ${updated.orderNumber} transitioned to ${updated.status}`,
    });

    return this.toOrderSummary(updated, {
      maskPickupCode: this.shouldMaskPickupCode(
        updated.status as OrderStatus,
        UserRole.MERCHANT,
      ),
      maskCustomerPii,
    });
  }

  /** Simulates a DEMO / PORTFOLIO UPI payment outcome cleanly without transferring real money. */
  async simulateDemoPayment(
    orderId: string,
    customerId: string,
    dto: SimulatePaymentDto,
  ): Promise<OrderSummary> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          shop: {
            select: {
              ownerId: true,
              name: true,
              address: true,
              pickupInstructions: true,
            },
          },
          items: true,
        },
      });

      if (!order) {
        throw new NotFoundException('Order not found.');
      }
      if (order.customerId !== customerId) {
        throw new ForbiddenException('You can only pay for your own orders.');
      }
      if (order.paymentMethod !== PaymentMethod.UPI_DEMO) {
        throw new BadRequestException(
          'This order uses Cash at Shop and does not support UPI demo simulation.',
        );
      }
      if (
        order.status === OrderStatus.CANCELLED ||
        order.status === OrderStatus.REJECTED ||
        order.status === OrderStatus.PICKED_UP
      ) {
        throw new BadRequestException(
          'Cannot simulate payment for a cancelled, rejected, or completed order.',
        );
      }
      if (order.paymentStatus === PaymentStatus.DEMO_PAID) {
        throw new BadRequestException(
          'Simulated UPI payment is already completed for this order.',
        );
      }

      const nextPaymentStatus =
        dto.outcome === 'APPROVE'
          ? PaymentStatus.DEMO_PAID
          : PaymentStatus.DEMO_FAILED;

      return tx.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: nextPaymentStatus,
          paymentSimulatedNotice:
            dto.outcome === 'APPROVE'
              ? 'DEMO / SIMULATED UPI payment approved (portfolio demo only — no real money transferred)'
              : 'DEMO / SIMULATED UPI payment marked failed (you can retry or switch to Cash at Shop at the counter)',
        },
        include: {
          shop: {
            select: {
              ownerId: true,
              name: true,
              address: true,
              pickupInstructions: true,
            },
          },
          items: true,
        },
      });
    });

    await this.notifications?.recordActivity({
      actorId: customerId,
      actorRole: UserRole.CUSTOMER,
      action: 'UPI_DEMO_PAYMENT_UPDATED',
      targetType: 'ORDER',
      targetId: updated.id,
      summary: `Simulated UPI payment ${dto.outcome} on ${updated.orderNumber} (${updated.paymentStatus})`,
    });

    const maskCustomerNotes =
      (await this.isSandboxCustomerId(customerId)) ||
      isSandboxShopId(updated.shopId, this.configService);

    return this.toOrderSummary(updated, {
      maskPickupCode: this.shouldMaskPickupCode(
        updated.status as OrderStatus,
        UserRole.CUSTOMER,
      ),
      maskCustomerNotes,
    });
  }

  /** Cancels a PENDING or CONFIRMED order owned by customerId and restores stock transactionally. */
  async cancelCustomerOrder(
    orderId: string,
    customerId: string,
  ): Promise<OrderSummary> {
    const cancelled = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: true,
        },
      });

      if (!order) {
        throw new NotFoundException('Order not found.');
      }
      if (order.customerId !== customerId) {
        throw new ForbiddenException('You can only cancel your own pre-orders.');
      }

      const currentStatus = order.status as OrderStatus;
      if (currentStatus === OrderStatus.CANCELLED) {
        throw new BadRequestException('This pre-order has already been cancelled.');
      }
      if (!canTransitionOrderStatus(currentStatus, OrderStatus.CANCELLED)) {
        throw new BadRequestException(
          `Cannot cancel pre-order once status is ${currentStatus}. Only PENDING and CONFIRMED orders can be cancelled.`,
        );
      }

      const updateCancelData: Record<string, unknown> = {
        status: OrderStatus.CANCELLED,
      };
      if ((order as { paymentMethod?: string }).paymentMethod === PaymentMethod.UPI_DEMO) {
        updateCancelData.paymentStatus = PaymentStatus.VOIDED;
      }
      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: currentStatus },
        data: updateCancelData,
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          'Order status was updated concurrently. Please refresh and retry.',
        );
      }

      await this.restoreOrderStock(tx, order.items);

      const refreshed = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          customer: {
            select: {
              fullName: true,
              email: true,
              phone: true,
            },
          },
          shop: {
            select: {
              ownerId: true,
              name: true,
              address: true,
              pickupInstructions: true,
            },
          },
          items: true,
        },
      });

      if (!refreshed) {
        throw new NotFoundException('Order not found after cancellation.');
      }

      return refreshed;
    });

    const ownerId = (cancelled.shop as { ownerId?: string })?.ownerId;
    if (ownerId) {
      await this.notifications?.createNotification({
        userId: ownerId,
        type: 'ORDER_CANCELLED',
        title: `Order ${cancelled.orderNumber} Cancelled`,
        message: `Customer cancelled pre-order ${cancelled.orderNumber}. Reserved store stock was released.`,
        orderId: cancelled.id,
      });
    }
    await this.notifications?.recordActivity({
      actorId: customerId,
      actorRole: UserRole.CUSTOMER,
      action: 'ORDER_CANCELLED',
      targetType: 'ORDER',
      targetId: cancelled.id,
      summary: `Customer cancelled order ${cancelled.orderNumber}`,
    });

    const maskCustomerNotes =
      (await this.isSandboxCustomerId(customerId)) ||
      isSandboxShopId(cancelled.shopId, this.configService);

    return this.toOrderSummary(cancelled, {
      maskPickupCode: this.shouldMaskPickupCode(
        cancelled.status as OrderStatus,
        UserRole.CUSTOMER,
      ),
      maskCustomerNotes,
    });
  }

  private async isSandboxCustomerId(customerId: string): Promise<boolean> {
    const customerUser = await this.prisma.user?.findUnique?.({
      where: { id: customerId },
      select: { email: true },
    });
    return isSandboxCustomerEmail(customerUser?.email, this.configService);
  }

  private redactSandboxFreeText(text?: string | null): string | null {
    if (!text) return null;
    return text
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted]')
      .replace(/\+?\d[\d\s-]{6,}\d/g, '[redacted]');
  }

  /**
   * Role-aware OTP masking policy:
   * - Customers see their own code once an order is CONFIRMED / PREPARING / READY_FOR_PICKUP / PICKED_UP.
   * - Merchants and Admins NEVER receive plaintext unverified customer OTPs prior to PICKED_UP completion.
   */
  private shouldMaskPickupCode(status: OrderStatus, actorRole: UserRole): boolean {
    if (actorRole === UserRole.CUSTOMER) {
      return (
        status === OrderStatus.PENDING ||
        status === OrderStatus.CANCELLED ||
        status === OrderStatus.REJECTED
      );
    }

    return status !== OrderStatus.PICKED_UP;
  }

  private assertPickupVerificationAllowed(key: string): void {
    const now = Date.now();
    const entry = this.pickupAttemptMap.get(key);
    if (!entry) return;

    if (entry.lockedUntil > now) {
      const remainingSec = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
      throw new HttpException(
        `Too many invalid pickup verification attempts. Try again in ${remainingSec} seconds.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
      this.pickupAttemptMap.delete(key);
    }
  }

  private recordFailedPickupAttempt(key: string): void {
    const now = Date.now();
    const current = this.pickupAttemptMap.get(key);
    const activeFailures =
      current && now - current.lastSeen < PICKUP_COOLDOWN_MS ? current.failures : 0;
    const nextFailures = activeFailures + 1;
    const lockedUntil =
      nextFailures >= MAX_PICKUP_FAILED_ATTEMPTS ? now + PICKUP_COOLDOWN_MS : 0;

    this.pickupAttemptMap.delete(key);
    this.pickupAttemptMap.set(key, {
      failures: nextFailures,
      lockedUntil,
      lastSeen: now,
    });

    if (this.pickupAttemptMap.size > MAX_PICKUP_COOLDOWN_ENTRIES) {
      for (const [k, v] of this.pickupAttemptMap.entries()) {
        if (now - v.lastSeen >= PICKUP_COOLDOWN_MS) {
          this.pickupAttemptMap.delete(k);
        }
      }
      while (this.pickupAttemptMap.size > MAX_PICKUP_COOLDOWN_ENTRIES) {
        const oldest = this.pickupAttemptMap.keys().next().value;
        if (!oldest) break;
        this.pickupAttemptMap.delete(oldest);
      }
    }
  }

  private clearPickupAttempts(key: string): void {
    this.pickupAttemptMap.delete(key);
  }

  private async restoreOrderStock(
    tx: Pick<PrismaService, 'product'>,
    items: Array<{ productId: string | null; quantity: number }>,
  ): Promise<void> {
    for (const item of items) {
      if (!item.productId) continue;
      await tx.product.update({
        where: { id: item.productId },
        data: {
          stockCount: { increment: item.quantity },
        },
      });
    }
  }

  private async assertMerchantHasApprovedShop(merchantId: string): Promise<void> {
    const approvedCount = await this.prisma.shop.count({
      where: {
        ownerId: merchantId,
        status: ShopStatus.APPROVED,
      },
    });
    if (approvedCount === 0) {
      throw new ForbiddenException(
        'Your merchant shop application is pending administrator approval (or paused). Operational features unlock once approved.',
      );
    }
  }

  private async assertMerchantOwnsShop(
    merchantId: string,
    shopId: string,
    requireApproved = false,
  ): Promise<void> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: { ownerId: true, status: true },
    });
    if (!shop) {
      throw new NotFoundException('Shop not found.');
    }
    if (shop.ownerId !== merchantId) {
      throw new ForbiddenException('You do not own this shop.');
    }
    if (requireApproved && shop.status !== ShopStatus.APPROVED) {
      throw new ForbiddenException(
        'Shop must be approved by an administrator before performing order operations.',
      );
    }
  }

  private async generateUniquePickupCode(
    tx: Pick<PrismaService, 'order'>,
    shopId: string,
    ownerId?: string,
  ): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = String(randomInt(100000, 1000000));
      const existing = await tx.order.findFirst({
        where: {
          ...(ownerId ? { shop: { ownerId } } : { shopId }),
          pickupCode: code,
          status: {
            in: [
              OrderStatus.PENDING,
              OrderStatus.CONFIRMED,
              OrderStatus.PREPARING,
              OrderStatus.READY_FOR_PICKUP,
            ],
          },
        },
        select: { id: true },
      });
      if (!existing) {
        return code;
      }
    }
    return String(randomInt(100000, 1000000));
  }

  private async generateUniqueOrderNumber(
    tx: Pick<PrismaService, 'order'>,
  ): Promise<string> {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    for (let attempt = 0; attempt < 10; attempt++) {
      const suffix = String(randomInt(1000, 9999));
      const candidate = `QP-${datePart}-${suffix}`;
      const existing = await tx.order.findUnique({
        where: { orderNumber: candidate },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
    }
    return `QP-${datePart}-${Date.now().toString().slice(-5)}`;
  }

  private toOrderSummary(
    order: {
      id: string;
      orderNumber: string;
      customerId: string;
      shopId: string;
      status: string;
      pickupCode: string;
      pickupWindowLabel: string;
      pickupWindowStart: Date;
      pickupWindowEnd: Date;
      scheduleMode?: string;
      requestedTime?: Date | null;
      confirmedTime?: Date | null;
      proposedTime?: Date | null;
      proposedWindowLabel?: string | null;
      scheduleStatus?: string;
      scheduleProposalReason?: string | null;
      requiresCustomerConfirmation?: boolean;
      paymentMethod?: string;
      paymentStatus?: string;
      paymentReference?: string | null;
      paymentSimulatedNotice?: string | null;
      totalMinor: number;
      notes: string | null;
      rejectionReason?: string | null;
      createdAt: Date;
      customer?: {
        fullName: string;
        email: string;
        phone?: string | null;
      };
      shop?: {
        name: string;
        address: string;
        pickupInstructions: string;
      };
      items: Array<{
        id: string;
        orderId: string;
        productId: string | null;
        productNameSnapshot: string;
        unitPriceMinor: number;
        quantity: number;
        itemKind?: string;
        customText?: string | null;
        requestedQuantityText?: string | null;
        approvalStatus?: string;
        merchantNote?: string | null;
      }>;
    },
    options?: {
      maskPickupCode?: boolean;
      maskCustomerPii?: boolean;
      maskCustomerNotes?: boolean;
    },
  ): OrderSummary {
    const redactCustomer = Boolean(options?.maskCustomerPii);
    const redactNotes = Boolean(
      options?.maskCustomerPii || options?.maskCustomerNotes,
    );
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: redactCustomer
        ? `Evaluator #${order.customerId.slice(-4)}`
        : order.customer?.fullName,
      customerEmail: redactCustomer ? undefined : order.customer?.email,
      customerPhone: redactCustomer ? null : (order.customer?.phone ?? null),
      shopId: order.shopId,
      shopName: order.shop?.name,
      shopAddress: order.shop?.address,
      pickupInstructions: order.shop?.pickupInstructions,
      status: order.status as OrderStatus,
      pickupCode: options?.maskPickupCode ? '••••••' : order.pickupCode,
      pickupWindowLabel: order.pickupWindowLabel,
      pickupWindowStart: order.pickupWindowStart.toISOString(),
      pickupWindowEnd: order.pickupWindowEnd.toISOString(),
      scheduleMode: (order.scheduleMode as ScheduleMode | undefined) ?? ScheduleMode.READY_BY,
      requestedTime: order.requestedTime ? order.requestedTime.toISOString() : null,
      confirmedTime: order.confirmedTime ? order.confirmedTime.toISOString() : null,
      proposedTime: order.proposedTime ? order.proposedTime.toISOString() : null,
      proposedWindowLabel: order.proposedWindowLabel ?? null,
      scheduleStatus:
        (order.scheduleStatus as ScheduleNegotiationStatus | undefined) ??
        ScheduleNegotiationStatus.NONE,
      scheduleProposalReason: order.scheduleProposalReason ?? null,
      requiresCustomerConfirmation: order.requiresCustomerConfirmation ?? false,
      paymentMethod:
        (order.paymentMethod as PaymentMethod | undefined) ??
        PaymentMethod.CASH_AT_SHOP,
      paymentStatus:
        (order.paymentStatus as PaymentStatus | undefined) ??
        PaymentStatus.PAY_AT_SHOP,
      paymentReference: order.paymentReference ?? null,
      paymentSimulatedNotice: order.paymentSimulatedNotice ?? null,
      totalMinor: order.totalMinor,
      notes: redactNotes
        ? order.notes
          ? '[Hidden on shared sandbox]'
          : null
        : order.notes,
      rejectionReason: order.rejectionReason ?? null,
      createdAt: order.createdAt.toISOString(),
      items: order.items.map((item) => ({
        id: item.id,
        orderId: item.orderId,
        productId: item.productId,
        productNameSnapshot: item.productNameSnapshot,
        unitPriceMinor: item.unitPriceMinor,
        quantity: item.quantity,
        itemKind: (item.itemKind as OrderItemKind | undefined) ?? OrderItemKind.CATALOG,
        customText: redactNotes
          ? this.redactSandboxFreeText(item.customText)
          : (item.customText ?? null),
        requestedQuantityText: item.requestedQuantityText ?? null,
        approvalStatus:
          (item.approvalStatus as OrderItemApprovalStatus | undefined) ??
          OrderItemApprovalStatus.CONFIRMED,
        merchantNote: item.merchantNote ?? null,
      })),
    };
  }
}
