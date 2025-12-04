import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateMessageDto, SendMessageDto } from './dto/message.dto';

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
  async sendMessage(
    @Body() createMessageDto: CreateMessageDto,
    @Request() req,
  ) {
    return this.messagesService.sendMessage(
      req.user.username,
      createMessageDto.recipientUsername,
      createMessageDto.content,
    );
  }

  @Post('conversations/:id')
  async sendMessageToConversation(
    @Param('id') conversationId: string,
    @Body() sendMessageDto: SendMessageDto,
    @Request() req,
  ) {
    return this.messagesService.sendMessageToConversation(
      req.user.username,
      conversationId,
      sendMessageDto.content,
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
}
