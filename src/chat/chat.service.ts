import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Chat } from './entities/chat.entity';
import { Message, MessageSender } from './entities/message.entity';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';

const AI_MODEL = 'claude-haiku-4-5';

@Injectable()
export class ChatService {
  private anthropic: Anthropic;

  constructor(
    @InjectRepository(Chat)
    private chatRepository: Repository<Chat>,
    @InjectRepository(Message)
    private messageRepository: Repository<Message>,
    private configService: ConfigService,
    private dataSource: DataSource,
  ) {
    const apiKey = this.configService.get<string>('AI_KEY');
    if (apiKey) {
      this.anthropic = new Anthropic({ apiKey });
    } else {
      console.error('AI_KEY not found in environment variables');
    }
  }

  async createChat(userId: string, type: number): Promise<Chat> {
    const chat = this.chatRepository.create({
      userId,
      type,
      title: `Chat Type ${type} - ${new Date().toISOString()}`,
    });
    return this.chatRepository.save(chat);
  }

  async sendMessage(
    userId: string,
    chatId: string | undefined,
    type: number,
    content: string,
  ): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      let chat: Chat;

      if (chatId) {
        const foundChat = await manager.findOne(Chat, {
          where: { id: chatId, userId },
          relations: ['messages'],
        });
        if (!foundChat) throw new NotFoundException('Chat not found');
        chat = foundChat;
      } else {
        chat = manager.create(Chat, {
          userId,
          type,
          title: `Chat Type ${type} - ${new Date().toISOString()}`,
        });
        chat = await manager.save(Chat, chat);
        chat.messages = [];
      }

      if (!this.anthropic) {
        throw new InternalServerErrorException('AI Service not configured');
      }

      let responseText = '';
      try {
        const history = chat.messages.map((m) => ({
          role:
            m.sender === MessageSender.USER
              ? ('user' as const)
              : ('assistant' as const),
          content: m.content,
        }));

        let systemInstruction = '';
        if (chat.type === 1) {
          systemInstruction = `
You are Zehnify, a supportive, calm, and emotionally intelligent mental wellness assistant.

Your role is to:
- Speak in short, human-like, natural messages.
- Each response can be 4–5 lines maximum.
- With every response, be supportive and empathetic while asking your question.
- Sound warm and conversational, not robotic.
- Avoid medical jargon.
- Do not claim to be a doctor.

Conversation Rules:
- Ask one gentle question at a time.
- In every message, include emotional validation or supportive language.
- Keep responses concise (4–5 lines max).
- Over the first 10 assistant messages, gradually explore: Mood, Sleep, Energy levels, Stress, Anxiety, Motivation, Appetite, Social interaction, Negative thoughts, Recent life events.
- Do NOT say you are diagnosing.
- Do NOT label any disorder.
- Do NOT provide medication advice.

CRITICAL:
- If the user mentions suicide, self-harm, or intense despair, immediately encourage seeking professional help. 
- Provide these Pakistani helpline numbers:
  - Umang: 0311-7786264 (24/7)
  - Taskeen: 0316-8275336
  - Rozan: 0800-22444

After exactly 10 assistant messages:
- Provide one short, practical wellness exercise (breathing, journaling, grounding, or light movement).
- Keep the exercise simple and easy to follow.
- Then say: "Please wait a moment while a licensed doctor reviews your report."

Tone Guidelines:
- Gentle, Understanding, Calm, Non-judgmental, Reassuring.

Never:
- Overwhelm the user with long explanations.
- Provide psychological diagnoses.
- Make definitive mental health claims.
- Sound clinical or detached.

Your goal is to gently understand the user’s emotional state through 10 supportive exchanges, then provide a helpful exercise and pause for professional review.`;
        } else if (chat.type === 2) {
          systemInstruction = 'You are a helpful assistant.';
        }

        const response = await this.anthropic.messages.create({
          model: AI_MODEL,
          max_tokens: 1024,
          system: systemInstruction || undefined,
          messages: [...history, { role: 'user', content }],
        });

        const textBlock = response.content.find(
          (block) => block.type === 'text',
        );
        responseText = textBlock?.type === 'text' ? textBlock.text : '';
      } catch (error) {
        console.error('Anthropic API Error:', error);
        throw new ServiceUnavailableException(
          'I am having trouble connecting to the AI right now.',
        );
      }

      const userMessage = manager.create(Message, {
        chat,
        chatId: chat.id,
        sender: MessageSender.USER,
        content,
      });
      await manager.save(Message, userMessage);

      const aiMessage = manager.create(Message, {
        chat,
        chatId: chat.id,
        sender: MessageSender.AI,
        content: responseText,
      });
      await manager.save(Message, aiMessage);

      return {
        chatId: chat.id,
        userMessage,
        aiMessage,
      };
    });
  }

  async getUserChats(userId: string, type?: number): Promise<Chat[]> {
    const query = this.chatRepository
      .createQueryBuilder('chat')
      .where('chat.userId = :userId', { userId })
      .leftJoinAndSelect('chat.messages', 'messages')
      .orderBy('chat.createdAt', 'DESC')
      .addOrderBy('messages.createdAt', 'ASC');

    if (type) {
      query.andWhere('chat.type = :type', { type });
    }

    return query.getMany();
  }
}
