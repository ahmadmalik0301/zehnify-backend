import { Injectable, ForbiddenException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { UserService } from '../user/user.service';
import { SignupDto } from './dto/signup.dto';
import { AuthDto } from './dto/auth.dto';
import { Tokens, AuthResponse, AuthResponseOmitRT, AuthResponseFull } from './types';
import { JobService } from '../job/job.producer';
import { UserRole } from '../user/user.entity';

@Injectable()
export class AuthService {
    constructor(
        private userService: UserService,
        private jwtService: JwtService,
        private configService: ConfigService,
        private jobService: JobService,
    ) { }

    async signupLocal(dto: SignupDto): Promise<AuthResponseFull> {
        const existingUser = await this.userService.findByEmail(dto.email);
        if (existingUser) throw new BadRequestException('User already exists');

        const hash = await this.hashData(dto.password);
        const newUser = await this.userService.create({
            email: dto.email,
            passwordHash: hash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            role: dto.role, // This is now UserRole
            dateOfBirth: dto.dateOfBirth,
        });

        // // Send Welcome Email
        // await this.jobService.sendEmail(
        //     newUser.email,
        //     'Welcome to Zehnify!',
        //     `Hi ${newUser.firstName}, welcome to Zehnify! We are excited to have you on board.`
        // );

        const tokens = await this.getTokens(newUser.id, newUser.email, newUser.role);
        await this.updateRtHash(newUser.id, tokens.refresh_token);
        return {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            user: {
                id: newUser.id,
                email: newUser.email,
                firstName: newUser.firstName,
                lastName: newUser.lastName,
                role: newUser.role,
            },
        };
    }

    async signinLocal(dto: AuthDto): Promise<AuthResponseFull> {
        const user = await this.userService.findByEmail(dto.email);
        if (!user) throw new ForbiddenException('Access Denied');

        const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
        if (!passwordMatches) throw new ForbiddenException('Access Denied');

        const tokens = await this.getTokens(user.id, user.email, user.role);
        await this.updateRtHash(user.id, tokens.refresh_token);
        return {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
            },
        };
    }

    async logout(userId: string): Promise<void> {
        await this.userService.update(userId, { hashedRefreshToken: null });
    }

    async refreshTokens(userId: string, rt: string): Promise<Tokens> {
        const user = await this.userService.findOne(userId);
        if (!user || !user.hashedRefreshToken) throw new ForbiddenException('Access Denied');

        const rtMatches = await bcrypt.compare(rt, user.hashedRefreshToken);
        if (!rtMatches) throw new ForbiddenException('Access Denied');

        const tokens = await this.getTokens(user.id, user.email, user.role);
        await this.updateRtHash(user.id, tokens.refresh_token);
        return tokens;
    }

    async updateRtHash(userId: string, rt: string): Promise<void> {
        const hash = await this.hashData(rt);
        await this.userService.update(userId, { hashedRefreshToken: hash });
    }

    async validateGoogleUser(details: { email: string; firstName: string; lastName: string; googleId: string; picture: string }): Promise<AuthResponseFull> {
        let user = await this.userService.findByEmail(details.email);

        if (user) {
            await this.userService.update(user.id, { googleId: details.googleId });
        } else {
            console.log('User not found. Creating new user...');

            user = await this.userService.create({
                email: details.email,
                firstName: details.firstName,
                lastName: details.lastName,
                googleId: details.googleId,
                role: UserRole.USER, // Default role
            });

            // // Send Welcome Email
            // await this.jobService.sendEmail(
            //     user.email,
            //     'Welcome to Zehnify!',
            //     `Hi ${user.firstName}, welcome to Zehnify! We are excited to have you on board.`
            // );
        }

        const tokens = await this.getTokens(user.id, user.email, user.role);
        await this.updateRtHash(user.id, tokens.refresh_token);
        return {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
            },
        };
    }

    hashData(data: string) {
        return bcrypt.hash(data, 10);
    }

    async getTokens(userId: string, email: string, role: string): Promise<Tokens> {
        const [at, rt] = await Promise.all([
            this.jwtService.signAsync(
                {
                    sub: userId,
                    email,
                    role,
                },
                {
                    secret: this.configService.get<string>('AT_SECRET'),
                    expiresIn: '15m',
                },
            ),
            this.jwtService.signAsync(
                {
                    sub: userId,
                    email,
                    role,
                },
                {
                    secret: this.configService.get<string>('RT_SECRET'),
                    expiresIn: '7d',
                },
            ),
        ]);

        return {
            access_token: at,
            refresh_token: rt,
        };
    }
}
