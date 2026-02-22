import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, OneToMany } from 'typeorm';
import { User } from '../../user/user.entity';
import { Message } from './message.entity';

@Entity()
export class Chat {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => User, (user) => user.chats, { onDelete: 'CASCADE' })
    user: User;

    @Column()
    userId: string; // Keep userId for easier querying without join if needed

    @Column()
    type: number; // 1 to 5

    @Column({ default: 'New Chat' })
    title: string;

    @OneToMany(() => Message, (message) => message.chat)
    messages: Message[];

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
