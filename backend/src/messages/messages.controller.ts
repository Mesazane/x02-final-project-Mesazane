import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateMessageDto, SendMessageDto } from './dto/message.dto';

const storage = diskStorage({
  destination: './uploads',
  filename: (req, file, callback) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    callback(null, `message-${uniqueSuffix}${extname(file.originalname)}`);
  },
});

@Controller('messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get('conversations')
  async getConversations(
    @Request() req,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.messagesService.getConversations(
      req.user.username,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }

  @Get('conversations/:id')
  async getMessages(
    @Param('id') conversationId: string,
    @Request() req,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '50',
  ) {
    return this.messagesService.getMessages(
      conversationId,
      req.user.username,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }

  @Post('send')
  @UseInterceptors(FileInterceptor('attachment', { storage, limits: { fileSize: 50 * 1024 * 1024 } }))
  async sendMessage(
    @Body() createMessageDto: CreateMessageDto,
    @UploadedFile() file: Express.Multer.File,
    @Request() req,
  ) {
    const content = createMessageDto.content || '';
    if (!content && !file) {
      throw new BadRequestException('Message must have content or an attachment');
    }
    return this.messagesService.sendMessage(
      req.user.username,
      createMessageDto.recipientUsername,
      content,
      file ? {
        path: file.filename,
        name: file.originalname,
        type: file.mimetype,
      } : undefined,
    );
  }

  @Post('conversations/:id')
  @UseInterceptors(FileInterceptor('attachment', { storage, limits: { fileSize: 50 * 1024 * 1024 } }))
  async sendMessageToConversation(
    @Param('id') conversationId: string,
    @Body() sendMessageDto: SendMessageDto,
    @UploadedFile() file: Express.Multer.File,
    @Request() req,
  ) {
    const content = sendMessageDto.content || '';
    if (!content && !file) {
      throw new BadRequestException('Message must have content or an attachment');
    }
    return this.messagesService.sendMessageToConversation(
      req.user.username,
      conversationId,
      content,
      file ? {
        path: file.filename,
        name: file.originalname,
        type: file.mimetype,
      } : undefined,
    );
  }

  @Get('unread')
  async getUnreadCount(@Request() req) {
    return this.messagesService.getUnreadCount(req.user.username);
  }

  @Post('start/:username')
  async startConversation(
    @Param('username') recipientUsername: string,
    @Request() req,
  ) {
    return this.messagesService.getOrCreateConversation(
      req.user.username,
      recipientUsername,
    );
  }

  // Edit a message
  @Patch(':messageId')
  async editMessage(
    @Param('messageId') messageId: string,
    @Body('content') content: string,
    @Request() req,
  ) {
    if (!content?.trim()) {
      throw new BadRequestException('Content is required');
    }
    return this.messagesService.editMessage(messageId, req.user.username, content.trim());
  }

  // Delete a message (soft delete)
  @Delete(':messageId')
  async deleteMessage(
    @Param('messageId') messageId: string,
    @Request() req,
  ) {
    return this.messagesService.deleteMessage(messageId, req.user.username);
  }

  // Delete attachment from a message
  @Delete(':messageId/attachment')
  async deleteAttachment(
    @Param('messageId') messageId: string,
    @Request() req,
  ) {
    return this.messagesService.deleteAttachment(messageId, req.user.username);
  }

  // Get message info (for info modal)
  @Get(':messageId/info')
  async getMessageInfo(
    @Param('messageId') messageId: string,
    @Request() req,
  ) {
    return this.messagesService.getMessageInfo(messageId, req.user.username);
  }

  // Add reaction to a message
  @Post(':messageId/reactions')
  async addReaction(
    @Param('messageId') messageId: string,
    @Body('emoji') emoji: string,
    @Request() req,
  ) {
    if (!emoji) {
      throw new BadRequestException('Emoji is required');
    }
    return this.messagesService.addReaction(messageId, req.user.username, emoji);
  }

  // Remove reaction from a message
  @Delete(':messageId/reactions/:emoji')
  async removeReaction(
    @Param('messageId') messageId: string,
    @Param('emoji') emoji: string,
    @Request() req,
  ) {
    return this.messagesService.removeReaction(messageId, req.user.username, emoji);
  }

  // Reply to a message
  @Post('conversations/:id/reply')
  @UseInterceptors(FileInterceptor('attachment', { storage, limits: { fileSize: 50 * 1024 * 1024 } }))
  async replyToMessage(
    @Param('id') conversationId: string,
    @Body() body: { content?: string; replyToId: string },
    @UploadedFile() file: Express.Multer.File,
    @Request() req,
  ) {
    const content = body.content || '';
    if (!content && !file) {
      throw new BadRequestException('Message must have content or an attachment');
    }
    if (!body.replyToId) {
      throw new BadRequestException('replyToId is required');
    }
    return this.messagesService.replyToMessage(
      req.user.username,
      conversationId,
      content,
      body.replyToId,
      file ? {
        path: file.filename,
        name: file.originalname,
        type: file.mimetype,
      } : undefined,
    );
  }
}
