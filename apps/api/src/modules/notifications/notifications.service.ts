import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationSummary, UserRole } from '@quickpick/shared-types';
import { PrismaService } from '../../database/prisma.service';

export interface CreateNotificationInput {
  userId: string;
  type: string;
  title: string;
  message: string;
  orderId?: string | null;
}

export interface RecordActivityInput {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: UserRole | string | null;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async createNotification(input: CreateNotificationInput): Promise<void> {
    try {
      const normalizedOrderId = input.orderId ?? null;
      if (normalizedOrderId) {
        const existing = await this.prisma.notification.findFirst({
          where: {
            userId: input.userId,
            type: input.type,
            orderId: normalizedOrderId,
          },
          select: { id: true },
        });
        if (existing) {
          return;
        }
      }

      await this.prisma.notification.create({
        data: {
          userId: input.userId,
          type: input.type,
          title: input.title,
          message: input.message,
          orderId: normalizedOrderId,
        },
      });
    } catch {
      // Notifications must never break primary order/auth transactions
    }
  }

  async recordActivity(input: RecordActivityInput): Promise<void> {
    try {
      await this.prisma.activityLog.create({
        data: {
          actorId: input.actorId ?? null,
          actorEmail: input.actorEmail ?? null,
          actorRole: (input.actorRole as UserRole | undefined) ?? null,
          action: input.action,
          targetType: input.targetType,
          targetId: input.targetId,
          summary: input.summary,
          metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
        },
      });
    } catch {
      // Audit log failures should not crash operational endpoints
    }
  }

  async listForUser(userId: string): Promise<{
    items: NotificationSummary[];
    unreadCount: number;
  }> {
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        type: row.type,
        title: row.title,
        message: row.message,
        orderId: row.orderId,
        isRead: row.isRead,
        createdAt: row.createdAt.toISOString(),
      })),
      unreadCount,
    };
  }

  async markRead(notificationId: string, userId: string): Promise<NotificationSummary> {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!existing) {
      throw new NotFoundException('Notification not found.');
    }
    if (existing.userId !== userId) {
      throw new ForbiddenException('You can only update your own notifications.');
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });

    return {
      id: updated.id,
      userId: updated.userId,
      type: updated.type,
      title: updated.title,
      message: updated.message,
      orderId: updated.orderId,
      isRead: updated.isRead,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async markAllRead(userId: string): Promise<{ updatedCount: number }> {
    const res = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { updatedCount: res.count };
  }
}
