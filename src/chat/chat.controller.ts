import { Controller, Post, Body, Get, UseGuards, Query, Req, BadRequestException } from '@nestjs/common';
import { ChatService } from './chat.service';
import { GetCurrentUserId } from '../common/decorators';
import { AtGuard } from '../common/guards';

@UseGuards(AtGuard)
@Controller('chat')
export class ChatController {
    constructor(private readonly chatService: ChatService) { }

    @Post('message')
    async sendMessage(
        @GetCurrentUserId() userId: string,
        @Body() body: { chatId?: string; type: number; content: string },
    ) {
        if (!body.content) throw new BadRequestException('Content is required');
        if (!body.type && !body.chatId) throw new BadRequestException('Type is required for new chat');

        return this.chatService.sendMessage(userId, body.chatId, body.type, body.content);
    }

    @Get('history')
    async getUserChats(
        @GetCurrentUserId() userId: string,
        @Query('type') type?: string,
        @Query('treatmentPlanId') treatmentPlanId?: string,
        @Query('chatId') chatId?: string,
    ) {
        return this.chatService.getUserChats(
            userId,
            type ? parseInt(type) : undefined,
            treatmentPlanId,
            chatId,
        );
    }
}
