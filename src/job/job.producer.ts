import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class JobService {
    constructor(@InjectQueue('email-queue') private emailQueue: Queue) { }

    async sendEmail(to: string, subject: string, body: string) {
        // Add job to the queue
        await this.emailQueue.add('send-email', {
            to,
            subject,
            body,
        });
        return { message: 'Email job added to queue', to };
    }
}
