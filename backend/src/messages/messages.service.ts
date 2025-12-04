import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class MessagesService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  async getOrCreateConversation(username1: string, username2: string) {
    if (username1 === username2) {
      throw new BadRequestException('Cannot create conversation with yourself');
    }

    // Sort usernames to ensure consistent ordering
    const [participant1, participant2] = [username1, username2].sort();

    // Try to find existing conversation
    let conversation = await this.prisma.conversation.findUnique({
      where: {
        participant1_participant2: {
          participant1,
          participant2,
        },
      },
      include: {
        user1: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
        user2: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
      },
    });

    // Create if doesn't exist
    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: {
          participant1,
          participant2,
        },
        include: {
          user1: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
          user2: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
        },
      });
    }

    return conversation;
  }

  async getConversations(username: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [conversations, total] = await Promise.all([
      this.prisma.conversation.findMany({
        where: {
          OR: [
            { participant1: username },
            { participant2: username },
          ],
        },
        include: {
          user1: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
          user2: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.conversation.count({
        where: {
          OR: [
            { participant1: username },
            { participant2: username },
          ],
        },
      }),
    ]);

    // Get unread count for each conversation
    const conversationsWithUnread = await Promise.all(
      conversations.map(async (conv) => {
        const unreadCount = await this.prisma.message.count({
          where: {
            conversationId: conv.id,
            senderId: { not: username },
            read: false,
          },
        });

        // Determine the other participant
        const otherUser = conv.participant1 === username ? conv.user2 : conv.user1;

        return {
          ...conv,
          otherUser,
          unreadCount,
          lastMessage: conv.messages[0] || null,
        };
      }),
    );

    return {
      conversations: conversationsWithUnread,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getMessages(conversationId: string, username: string, page: number = 1, limit: number = 50) {
    // Verify user is part of the conversation
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    if (conversation.participant1 !== username && conversation.participant2 !== username) {
      throw new BadRequestException('You are not part of this conversation');
    }

    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      this.prisma.message.findMany({
        where: { conversationId },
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
      this.prisma.message.count({
        where: { conversationId },
      }),
    ]);

    // Mark messages as read
    await this.prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: username },
        read: false,
      },
      data: { read: true },
    });

    return {
      messages: messages.reverse(), // Return in chronological order
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async sendMessage(senderUsername: string, recipientUsername: string, content: string) {
    if (senderUsername === recipientUsername) {
      throw new BadRequestException('Cannot send message to yourself');
    }

    // Check recipient exists
    const recipient = await this.prisma.user.findUnique({
      where: { username: recipientUsername },
    });

    if (!recipient) {
      throw new NotFoundException('Recipient not found');
    }

    // Get or create conversation
    const conversation = await this.getOrCreateConversation(senderUsername, recipientUsername);

    // Create message
    const message = await this.prisma.message.create({
      data: {
        content,
        senderId: senderUsername,
        conversationId: conversation.id,
      },
      include: {
        sender: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
      },
    });

    // Update conversation timestamp
    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });

    // Create notification for recipient
    await this.notificationsService.createNotification(
      'message',
      recipientUsername,
      senderUsername,
      undefined,
      content.substring(0, 100),
    );

    return message;
  }

  async sendMessageToConversation(senderUsername: string, conversationId: string, content: string) {
    // Verify user is part of the conversation
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    if (conversation.participant1 !== senderUsername && conversation.participant2 !== senderUsername) {
      throw new BadRequestException('You are not part of this conversation');
    }

    // Determine recipient
    const recipientUsername = conversation.participant1 === senderUsername 
      ? conversation.participant2 
      : conversation.participant1;

    // Create message
    const message = await this.prisma.message.create({
      data: {
        content,
        senderId: senderUsername,
        conversationId,
      },
      include: {
        sender: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
      },
    });

    // Update conversation timestamp
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    // Create notification for recipient
    await this.notificationsService.createNotification(
      'message',
      recipientUsername,
      senderUsername,
      undefined,
      content.substring(0, 100),
    );

    return message;
  }

  async getUnreadCount(username: string) {
    const count = await this.prisma.message.count({
      where: {
        conversation: {
          OR: [
            { participant1: username },
            { participant2: username },
          ],
        },
        senderId: { not: username },
        read: false,
      },
    });

    return { unreadCount: count };
  }
}
