import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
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
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { SimulatePaymentDto } from './dto/simulate-payment.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { VerifyPickupDto } from './dto/verify-pickup.dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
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

    return this.toOrderSummary(createdOrder, {
      maskPickupCode: this.shouldMaskPickupCode(createdOrder.status as OrderStatus),
    });
  }

  async listCustomerOrders(customerId: string): Promise<OrderSummary[]> {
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
    });

    return orders.map((o) =>
      this.toOrderSummary(o, {
        maskPickupCode:
          o.status === OrderStatus.PENDING ||
          o.status === OrderStatus.CANCELLED ||
          o.status === OrderStatus.REJECTED,
      }),
    );
  }

  async listMerchantOrders(
    merchantId: string,
    status?: OrderStatus,
    shopId?: string,
  ): Promise<OrderSummary[]> {
    if (shopId) {
      await this.assertMerchantOwnsShop(merchantId, shopId);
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
          },
        },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((o) =>
      this.toOrderSummary(o, {
        maskPickupCode:
          o.status === OrderStatus.PENDING ||
          o.status === OrderStatus.CANCELLED ||
          o.status === OrderStatus.REJECTED,
      }),
    );
  }

  async getMerchantSummary(
    merchantId: string,
    shopId?: string,
  ): Promise<MerchantDashboardSummary> {
    if (shopId) {
      await this.assertMerchantOwnsShop(merchantId, shopId);
    }

    const where: Record<string, unknown> = {
      shop: { ownerId: merchantId },
    };
    if (shopId) {
      where.shopId = shopId;
    }

    const orders = await this.prisma.order.findMany({
      where,
      select: {
        status: true,
        totalMinor: true,
        createdAt: true,
      },
    });

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    let pendingOrders = 0;
    let confirmedOrders = 0;
    let preparingOrders = 0;
    let readyForPickupOrders = 0;
    let completedOrders = 0;
    let cancelledOrRejectedOrders = 0;
    let todayOrdersCount = 0;
    let todaySalesMinor = 0;

    for (const order of orders) {
      switch (order.status) {
        case OrderStatus.PENDING:
          pendingOrders++;
          break;
        case OrderStatus.CONFIRMED:
          confirmedOrders++;
          break;
        case OrderStatus.PREPARING:
          preparingOrders++;
          break;
        case OrderStatus.READY_FOR_PICKUP:
          readyForPickupOrders++;
          break;
        case OrderStatus.PICKED_UP:
          completedOrders++;
          break;
        case OrderStatus.CANCELLED:
        case OrderStatus.REJECTED:
          cancelledOrRejectedOrders++;
          break;
      }

      if (order.createdAt >= startOfToday) {
        todayOrdersCount++;
        if (
          order.status !== OrderStatus.CANCELLED &&
          order.status !== OrderStatus.REJECTED
        ) {
          todaySalesMinor += order.totalMinor;
        }
      }
    }

    return {
      totalOrders: orders.length,
      pendingOrders,
      confirmedOrders,
      preparingOrders,
      readyForPickupOrders,
      completedOrders,
      cancelledOrRejectedOrders,
      todayOrdersCount,
      todaySalesMinor,
    };
  }

  async verifyPickupByCode(
    merchantId: string,
    dto: VerifyPickupDto,
  ): Promise<OrderSummary> {
    if (dto.shopId) {
      await this.assertMerchantOwnsShop(merchantId, dto.shopId);
    }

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

    return this.updateOrderStatus(readyOrder.id, merchantId, {
      status: OrderStatus.PICKED_UP,
      pickupCode: code,
    });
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

    const maskPickupCode =
      !isAdmin &&
      this.shouldMaskPickupCode(order.status as OrderStatus);

    return this.toOrderSummary(order, { maskPickupCode });
  }

  async updateOrderStatus(
    orderId: string,
    merchantId: string,
    dto: UpdateOrderStatusDto,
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
              status: true,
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
      if (
        (order.shop as { status?: string }).status === ShopStatus.PENDING_APPROVAL ||
        (order.shop as { status?: string }).status === ShopStatus.REJECTED
      ) {
        throw new ForbiddenException(
          'Shop must be approved before performing order fulfillment actions.',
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
          throw new BadRequestException(
            'Valid pickup verification code is required to complete pickup.',
          );
        }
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
      maskPickupCode: this.shouldMaskPickupCode(updated.status as OrderStatus),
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
        order.status === OrderStatus.REJECTED
      ) {
        throw new BadRequestException(
          'Cannot simulate payment for a cancelled or rejected order.',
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

    return this.toOrderSummary(updated, {
      maskPickupCode: this.shouldMaskPickupCode(updated.status as OrderStatus),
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

    return this.toOrderSummary(cancelled, {
      maskPickupCode: this.shouldMaskPickupCode(cancelled.status as OrderStatus),
    });
  }

  private shouldMaskPickupCode(status: OrderStatus): boolean {
    return (
      status === OrderStatus.PENDING ||
      status === OrderStatus.CANCELLED ||
      status === OrderStatus.REJECTED
    );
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

  private async assertMerchantOwnsShop(
    merchantId: string,
    shopId: string,
  ): Promise<void> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: { ownerId: true },
    });
    if (!shop) {
      throw new NotFoundException('Shop not found.');
    }
    if (shop.ownerId !== merchantId) {
      throw new ForbiddenException('You do not own this shop.');
    }
  }

  private async generateUniquePickupCode(
    tx: Pick<PrismaService, 'order'>,
    shopId: string,
  ): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = String(randomInt(100000, 999999));
      const existing = await tx.order.findFirst({
        where: {
          shopId,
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
    return String(randomInt(100000, 999999));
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
    options?: { maskPickupCode?: boolean },
  ): OrderSummary {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: order.customer?.fullName,
      customerEmail: order.customer?.email,
      customerPhone: order.customer?.phone ?? null,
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
      notes: order.notes,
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
        customText: item.customText ?? null,
        requestedQuantityText: item.requestedQuantityText ?? null,
        approvalStatus:
          (item.approvalStatus as OrderItemApprovalStatus | undefined) ??
          OrderItemApprovalStatus.CONFIRMED,
        merchantNote: item.merchantNote ?? null,
      })),
    };
  }
}
