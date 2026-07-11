import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { TreatmentModule } from '../treatment/treatment.module';
import { ConfigModule } from '@nestjs/config';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [TreatmentModule, ConfigModule, AiModule],
  controllers: [ReportController],
  providers: [ReportService],
})
export class ReportModule {}
