import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MerchantDashboardSummary,
  OrderStatus,
  OrderSummary,
  ProductModerationStatus,
  ShopStatus,
  UserRole,
} from '@quickpick/shared-types';
import { canTransitionOrderStatus } from '@quickpick/validation';
import { randomInt } from 'crypto';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../database/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { VerifyPickupDto } from './dto/verify-pickup.dto';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async createOrder(
    customerId: string,
    dto: CreateOrderDto,
  ): Promise<OrderSummary> {
    const mergedQuantities = new Map<string, number>();
    for (const item of dto.items) {
      mergedQuantities.set(
        item.productId,
        (mergedQuantities.get(item.productId) ?? 0) + item.quantity,
      );
    }

    const productIds = Array.from(mergedQuantities.keys());
    const offsetMins = dto.pickupOffsetMinutes ?? 20;
    const pickupWindowStart = new Date(Date.now() + offsetMins * 60 * 1000);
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

      const products = await tx.product.findMany({
        where: {
          id: { in: productIds },
          shopId: dto.shopId,
        },
      });

      if (products.length !== productIds.length) {
        throw new BadRequestException(
          'One or more selected products do not belong to this shop.',
        );
      }

      let totalMinor = 0;
      const orderItemsData: Array<{
        productId: string;
        productNameSnapshot: string;
        unitPriceMinor: number;
        quantity: number;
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
        });
      }

      const pickupCode = await this.generateUniquePickupCode(tx, dto.shopId);
      const orderNumber = await this.generateUniqueOrderNumber(tx);

      return tx.order.create({
        data: {
          orderNumber,
          customerId,
          shopId: dto.shopId,
          status: OrderStatus.PENDING,
          pickupCode,
          pickupWindowLabel:
            dto.pickupWindowLabel?.trim() || 'Express Pickup (Ready in 15–20 mins)',
          pickupWindowStart,
          pickupWindowEnd,
          totalMinor,
          notes: dto.notes?.trim() || null,
          items: {
            create: orderItemsData,
          },
        },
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
      });
    });

    return this.toOrderSummary(createdOrder);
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
        maskPickupCode: o.status !== OrderStatus.PICKED_UP,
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
        maskPickupCode: o.status !== OrderStatus.PICKED_UP,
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
      !isOwnerCustomer &&
      !isAdmin &&
      order.status !== OrderStatus.PICKED_UP;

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

      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: currentStatus },
        data: { status: dto.status },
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

    return this.toOrderSummary(updated, {
      maskPickupCode: updated.status !== OrderStatus.PICKED_UP,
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

      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: currentStatus },
        data: { status: OrderStatus.CANCELLED },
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
        throw new NotFoundException('Order not found after cancellation.');
      }

      return refreshed;
    });

    return this.toOrderSummary(cancelled, { maskPickupCode: false });
  }

  private async restoreOrderStock(
    tx: Pick<PrismaService, 'product'>,
    items: Array<{ productId: string; quantity: number }>,
  ): Promise<void> {
    for (const item of items) {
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
      totalMinor: number;
      notes: string | null;
      createdAt: Date;
      customer?: {
        fullName: string;
        email: string;
      };
      shop?: {
        name: string;
        address: string;
        pickupInstructions: string;
      };
      items: Array<{
        id: string;
        orderId: string;
        productId: string;
        productNameSnapshot: string;
        unitPriceMinor: number;
        quantity: number;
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
      shopId: order.shopId,
      shopName: order.shop?.name,
      shopAddress: order.shop?.address,
      pickupInstructions: order.shop?.pickupInstructions,
      status: order.status as OrderStatus,
      pickupCode: options?.maskPickupCode ? '••••••' : order.pickupCode,
      pickupWindowLabel: order.pickupWindowLabel,
      pickupWindowStart: order.pickupWindowStart.toISOString(),
      pickupWindowEnd: order.pickupWindowEnd.toISOString(),
      totalMinor: order.totalMinor,
      notes: order.notes,
      createdAt: order.createdAt.toISOString(),
      items: order.items,
    };
  }
}
