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
          reactions: {
            include: {
              user: {
                select: {
                  username: true,
                  displayName: true,
                },
              },
            },
          },
          replyTo: {
            include: {
              sender: {
                select: {
                  username: true,
                  displayName: true,
                },
              },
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

    // Mark messages as read and update readAt
    await this.prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: username },
        read: false,
      },
      data: { read: true, readAt: new Date() },
    });

    // Determine the other user
    const otherUser = conversation.participant1 === username ? conversation.user2 : conversation.user1;

    return {
      messages: messages.reverse(), // Return in chronological order
      conversation: {
        id: conversation.id,
        otherUser,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async sendMessage(
    senderUsername: string, 
    recipientUsername: string, 
    content: string,
    attachment?: { path: string; name: string; type: string }
  ) {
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
        attachmentPath: attachment?.path,
        attachmentName: attachment?.name,
        attachmentType: attachment?.type,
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
    const notificationContent = attachment 
      ? (content ? content.substring(0, 100) : `📎 ${attachment.name}`)
      : content.substring(0, 100);
    
    await this.notificationsService.createNotification(
      'message',
      recipientUsername,
      senderUsername,
      undefined,
      notificationContent,
    );

    return { ...message, conversationId: conversation.id };
  }

  async sendMessageToConversation(
    senderUsername: string, 
    conversationId: string, 
    content: string,
    attachment?: { path: string; name: string; type: string }
  ) {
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
        attachmentPath: attachment?.path,
        attachmentName: attachment?.name,
        attachmentType: attachment?.type,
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
    const notificationContent = attachment 
      ? (content ? content.substring(0, 100) : `📎 ${attachment.name}`)
      : content.substring(0, 100);
    
    await this.notificationsService.createNotification(
      'message',
      recipientUsername,
      senderUsername,
      undefined,
      notificationContent,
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

  async editMessage(messageId: string, username: string, newContent: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: { conversation: true },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    if (message.senderId !== username) {
      throw new BadRequestException('You can only edit your own messages');
    }

    if (message.isDeleted) {
      throw new BadRequestException('Cannot edit a deleted message');
    }

    return this.prisma.message.update({
      where: { id: messageId },
      data: {
        content: newContent,
        isEdited: true,
        editedAt: new Date(),
      },
      include: {
        sender: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
        reactions: {
          include: {
            user: {
              select: {
                username: true,
                displayName: true,
              },
            },
          },
        },
      },
    });
  }

  async deleteMessage(messageId: string, username: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: { conversation: true },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    // Check if user is part of the conversation
    const conversation = message.conversation;
    if (conversation.participant1 !== username && conversation.participant2 !== username) {
      throw new BadRequestException('You are not part of this conversation');
    }

    // Sender can soft delete (show "message was deleted")
    // Recipient can only delete for themselves (hard delete the reactions)
    if (message.senderId === username) {
      // Soft delete - show "message was deleted"
      return this.prisma.message.update({
        where: { id: messageId },
        data: {
          isDeleted: true,
          content: '',
          attachmentPath: null,
          attachmentName: null,
          attachmentType: null,
        },
      });
    } else {
      // For recipient, we don't actually delete but could mark as hidden
      // For simplicity, let's allow soft delete for both
      return this.prisma.message.update({
        where: { id: messageId },
        data: {
          isDeleted: true,
          content: '',
          attachmentPath: null,
          attachmentName: null,
          attachmentType: null,
        },
      });
    }
  }

  async deleteAttachment(messageId: string, username: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    if (message.senderId !== username) {
      throw new BadRequestException('You can only delete attachments from your own messages');
    }

    if (!message.attachmentPath) {
      throw new BadRequestException('This message has no attachment');
    }

    // Delete the file from disk
    const fs = await import('fs/promises');
    const path = await import('path');
    try {
      await fs.unlink(path.join('./uploads', message.attachmentPath));
    } catch (e) {
      console.error('Failed to delete attachment file:', e);
    }

    return this.prisma.message.update({
      where: { id: messageId },
      data: {
        attachmentPath: null,
        attachmentName: null,
        attachmentType: null,
        isEdited: true,
        editedAt: new Date(),
      },
    });
  }

  async addReaction(messageId: string, username: string, emoji: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: { conversation: true },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    // Check if user is part of the conversation
    const conversation = message.conversation;
    if (conversation.participant1 !== username && conversation.participant2 !== username) {
      throw new BadRequestException('You are not part of this conversation');
    }

    // Check if reaction already exists
    const existingReaction = await this.prisma.messageReaction.findUnique({
      where: {
        userId_messageId_emoji: {
          userId: username,
          messageId,
          emoji,
        },
      },
    });

    if (existingReaction) {
      return existingReaction;
    }

    return this.prisma.messageReaction.create({
      data: {
        emoji,
        userId: username,
        messageId,
      },
      include: {
        user: {
          select: {
            username: true,
            displayName: true,
          },
        },
      },
    });
  }

  async removeReaction(messageId: string, username: string, emoji: string) {
    const reaction = await this.prisma.messageReaction.findUnique({
      where: {
        userId_messageId_emoji: {
          userId: username,
          messageId,
          emoji,
        },
      },
    });

    if (!reaction) {
      throw new NotFoundException('Reaction not found');
    }

    await this.prisma.messageReaction.delete({
      where: { id: reaction.id },
    });

    return { success: true };
  }

  async getMessageInfo(messageId: string, username: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: true,
        sender: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
        reactions: {
          include: {
            user: {
              select: {
                username: true,
                displayName: true,
              },
            },
          },
        },
      },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    const conversation = message.conversation;
    if (conversation.participant1 !== username && conversation.participant2 !== username) {
      throw new BadRequestException('You are not part of this conversation');
    }

    return {
      id: message.id,
      content: message.content,
      senderId: message.senderId,
      sender: message.sender,
      createdAt: message.createdAt,
      read: message.read,
      readAt: message.readAt,
      isEdited: message.isEdited,
      editedAt: message.editedAt,
      isDeleted: message.isDeleted,
      reactions: message.reactions,
      attachmentPath: message.attachmentPath,
      attachmentName: message.attachmentName,
      attachmentType: message.attachmentType,
    };
  }

  async replyToMessage(
    senderUsername: string,
    conversationId: string,
    content: string,
    replyToId: string,
    attachment?: { path: string; name: string; type: string }
  ) {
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

    // Verify the reply-to message exists and is in the same conversation
    const replyToMessage = await this.prisma.message.findUnique({
      where: { id: replyToId },
    });

    if (!replyToMessage || replyToMessage.conversationId !== conversationId) {
      throw new BadRequestException('Invalid reply-to message');
    }

    // Determine recipient
    const recipientUsername = conversation.participant1 === senderUsername 
      ? conversation.participant2 
      : conversation.participant1;

    // Create message with reply reference
    const message = await this.prisma.message.create({
      data: {
        content,
        senderId: senderUsername,
        conversationId,
        replyToId,
        attachmentPath: attachment?.path,
        attachmentName: attachment?.name,
        attachmentType: attachment?.type,
      },
      include: {
        sender: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
        replyTo: {
          include: {
            sender: {
              select: {
                username: true,
                displayName: true,
              },
            },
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
    const notificationContent = attachment 
      ? (content ? content.substring(0, 100) : `📎 ${attachment.name}`)
      : content.substring(0, 100);
    
    await this.notificationsService.createNotification(
      'message',
      recipientUsername,
      senderUsername,
      undefined,
      notificationContent,
    );

    return message;
  }
}
