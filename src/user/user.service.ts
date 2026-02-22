import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

@Injectable()
export class UserService {
    constructor(
        @InjectRepository(User)
        private userRepository: Repository<User>,
    ) { }

    async findAll(): Promise<any[]> {
        const usersWithCounts = await this.userRepository.createQueryBuilder('user')
            .leftJoin('user.chats', 'chat', 'chat.type = :type', { type: 1 })
            .leftJoin('chat.messages', 'message', 'message.sender = :sender', { sender: 'user' })
            .select([
                'user.id',
                'user.firstName',
                'user.lastName',
                'user.email',
                'user.role',
                'user.dateOfBirth',
                'user.createdAt',
                'user.updatedAt'
            ])
            .addSelect('COUNT(message.id)', 'messageCount')
            .groupBy('user.id')
            .getRawAndEntities();

        return usersWithCounts.entities.map((user, index) => ({
            ...user,
            reportGeneratable: parseInt(usersWithCounts.raw[index].messageCount) >= 10,
        }));
    }

    async create(userData: Partial<User>): Promise<User> {
        const user = this.userRepository.create(userData);
        return this.userRepository.save(user);
    }

    async findByEmail(email: string): Promise<User | null> {
        return this.userRepository.findOne({ where: { email } });
    }

    async findByGoogleId(googleId: string): Promise<User | null> {
        return this.userRepository.findOne({ where: { googleId } });
    }

    async findOne(id: string): Promise<User | null> {
        return this.userRepository.findOne({ where: { id } });
    }

    async update(id: string, updateData: Partial<User>): Promise<void> {
        // Strip virtual fields that don't exist in the DB
        const { reportGeneratable, ...data } = updateData as any;
        await this.userRepository.update(id, data);
    }

    async remove(id: string): Promise<void> {
        await this.userRepository.delete(id);
    }
}
