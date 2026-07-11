import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { User } from '../user/user.entity';
import { AiUsageService } from './ai-usage.service';

@Module({
  imports: [TypeOrmModule.forFeature([User]), ConfigModule],
  providers: [AiUsageService],
  exports: [AiUsageService],
})
export class AiModule {}
