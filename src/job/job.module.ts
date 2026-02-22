import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { JobController } from './job.controller';
import { JobService } from './job.producer';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmailProcessor } from './job.processor';

@Module({
    imports: [
        ConfigModule,
        BullModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => ({
                connection: {
                    host: configService.get<string>('REDIS_HOST'),
                    port: configService.get<number>('REDIS_PORT'),
                },
            }),
            inject: [ConfigService],
        }),
        BullModule.registerQueue({
            name: 'email-queue',
        }),
    ],
    controllers: [JobController],
    providers: [JobService, EmailProcessor],
    exports: [JobService],
})
export class JobModule { }
