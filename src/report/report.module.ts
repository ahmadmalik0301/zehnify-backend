import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { ChatModule } from '../chat/chat.module';
import { ConfigModule } from '@nestjs/config';

@Module({
    imports: [ChatModule, ConfigModule],
    controllers: [ReportController],
    providers: [ReportService],
})
export class ReportModule { }
