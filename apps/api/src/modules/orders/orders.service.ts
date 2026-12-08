import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  OrderSummary,
  ShopStatus,
  UserRole,
} from '@quickpick/shared-types';
import { canTransitionOrderStatus } from '@quickpick/validation';
import { randomInt } from 'crypto';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../database/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';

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
      const shop = await tx.shop.findUnique({ where: { id: dto.shopId } });
      if (!shop || shop.status !== ShopStatus.APPROVED) {
        throw new NotFoundException('Approved shop not found.');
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

    return orders.map((o) => this.toOrderSummary(o));
  }

  async listMerchantOrders(
    merchantId: string,
    status?: OrderStatus,
    shopId?: string,
  ): Promise<OrderSummary[]> {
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

    return orders.map((o) => this.toOrderSummary(o));
  }

  async getOrderById(
    orderId: string,
    user: AuthenticatedUser,
  ): Promise<OrderSummary> {
    const order = await this.prisma.order.findUnique({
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

    const isOwnerCustomer = order.customerId === user.userId;
    const isShopOwner = order.shop.ownerId === user.userId;
    const isAdmin = user.role === UserRole.ADMIN;

    if (!isOwnerCustomer && !isShopOwner && !isAdmin) {
      throw new ForbiddenException('You do not have access to this order.');
    }

    return this.toOrderSummary(order);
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

      if (
        dto.status === OrderStatus.REJECTED ||
        dto.status === OrderStatus.CANCELLED
      ) {
        for (const item of order.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stockCount: { increment: item.quantity },
            },
          });
        }
      }

      return tx.order.update({
        where: { id: orderId },
        data: { status: dto.status },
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

    return this.toOrderSummary(updated);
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

  private toOrderSummary(order: {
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
  }): OrderSummary {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      shopId: order.shopId,
      shopName: order.shop?.name,
      shopAddress: order.shop?.address,
      pickupInstructions: order.shop?.pickupInstructions,
      status: order.status as OrderStatus,
      pickupCode: order.pickupCode,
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
