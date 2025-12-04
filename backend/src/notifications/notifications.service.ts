import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { EmailService } from '../email/email.service';

@Injectable()
export class NotificationsService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
  ) {}

  async createNotification(
    type: string,
    recipientId: string,
    senderId: string,
    postId?: string,
    message?: string,
  ) {
    // Don't notify yourself
    if (recipientId === senderId) return;

    const notification = await this.prisma.notification.create({
      data: {
        type,
        recipientId,
        senderId,
        postId,
        message,
      },
      include: {
        recipient: true,
        sender: true,
      },
    });

    // Send email notification
    if (notification.recipient.email) {
      await this.emailService.sendNotificationEmail(
        notification.recipient.email,
        notification.recipient.displayName || notification.recipient.username,
        type,
        notification.sender?.displayName || notification.sender?.username || 'Someone',
        message,
      );
    }

    return notification;
  }

  async getNotifications(userId: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [notifications, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { recipientId: userId },
        include: {
          sender: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.notification.count({
        where: { recipientId: userId },
      }),
      this.prisma.notification.count({
        where: { recipientId: userId, read: false },
      }),
    ]);

    return {
      notifications,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      unreadCount,
    };
  }

  async markAsRead(notificationId: string, userId: string) {
    return this.prisma.notification.updateMany({
      where: {
        id: notificationId,
        recipientId: userId,
      },
      data: { read: true },
    });
  }

  async markAllAsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { recipientId: userId, read: false },
      data: { read: true },
    });
  }
}
