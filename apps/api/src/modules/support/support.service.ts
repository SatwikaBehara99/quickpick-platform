import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { SupportTicketRecord, SupportTicketStatus, UserRole } from '@quickpick/shared-types';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateSupportTicketDto } from './dto/create-support-ticket.dto';

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async createTicket(
    user: AuthenticatedUser,
    dto: CreateSupportTicketDto,
  ): Promise<SupportTicketRecord> {
    let orderNumber: string | null = null;
    if (dto.orderId) {
      const order = await this.prisma.order.findUnique({
        where: { id: dto.orderId },
        include: { shop: { select: { ownerId: true } } },
      });
      if (!order) {
        throw new NotFoundException('Referenced order not found.');
      }
      const isParticipant =
        order.customerId === user.userId ||
        order.shop.ownerId === user.userId ||
        user.role === UserRole.ADMIN;
      if (!isParticipant) {
        throw new ForbiddenException('You can only link orders you participate in.');
      }
      orderNumber = order.orderNumber;
    }

    const created = await this.prisma.supportTicket.create({
      data: {
        userId: user.userId,
        orderId: dto.orderId ?? null,
        subject: dto.subject.trim(),
        message: dto.message.trim(),
        status: SupportTicketStatus.OPEN,
      },
      include: {
        user: { select: { fullName: true, email: true } },
      },
    });

    const admins = await this.prisma.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true },
      select: { id: true },
    });
    for (const admin of admins) {
      await this.notifications.createNotification({
        userId: admin.id,
        type: 'SUPPORT_TICKET_OPENED',
        title: `New Support Ticket: ${created.subject}`,
        message: `${created.user.fullName} opened a ticket${orderNumber ? ` for ${orderNumber}` : ''}.`,
        orderId: dto.orderId ?? null,
      });
    }

    await this.notifications.recordActivity({
      actorId: user.userId,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'SUPPORT_TICKET_CREATED',
      targetType: 'SUPPORT_TICKET',
      targetId: created.id,
      summary: `Support ticket opened: ${created.subject}`,
      metadata: { orderId: dto.orderId ?? null },
    });

    return {
      id: created.id,
      userId: created.userId,
      userName: created.user.fullName,
      userEmail: created.user.email,
      orderId: created.orderId,
      orderNumber,
      subject: created.subject,
      message: created.message,
      status: created.status as SupportTicketStatus,
      adminNotes: created.adminNotes,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async listMyTickets(userId: string): Promise<SupportTicketRecord[]> {
    const rows = await this.prisma.supportTicket.findMany({
      where: { userId },
      include: {
        user: { select: { fullName: true, email: true } },
        order: { select: { orderNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => ({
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
  }
}
