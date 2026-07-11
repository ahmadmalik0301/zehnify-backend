import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards, Get, Req, Res } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';
import { SignupDto } from './dto/signup.dto';
import { AuthDto } from './dto/auth.dto';
import { AuthResponse } from './types';
import type { Response } from 'express';
import { AtGuard } from '../common/guards';
import { GetCurrentUserId } from '../common/decorators';

@Controller('auth')
export class AuthController {
    constructor(
        private authService: AuthService,
        private configService: ConfigService,
    ) { }

    @Post('local/signup')
    @HttpCode(HttpStatus.CREATED)
    signupLocal(@Body() dto: SignupDto): Promise<AuthResponse> {
        return this.authService.signupLocal(dto);
    }

    @Post('local/signin')
    @HttpCode(HttpStatus.OK)
    signinLocal(@Body() dto: AuthDto): Promise<AuthResponse> {
        return this.authService.signinLocal(dto);
    }

    @UseGuards(AuthGuard('google'))
    @Get('google')
    @HttpCode(HttpStatus.OK)
    googleAuth() {
        // Initiates the Google OAuth2 login flow
    }

    @UseGuards(AuthGuard('google'))
    @Get('google/callback')
    googleAuthRedirect(@Req() req, @Res() res: Response) {
        const { access_token, user } = req.user as AuthResponse;

        const frontendUrl =
            this.configService.get('FRONTEND_URL') || 'http://localhost:5173';
        const userJson = encodeURIComponent(JSON.stringify(user));
        return res.redirect(
            `${frontendUrl}/auth/google/callback?access_token=${access_token}&user=${userJson}`,
        );
    }

    @UseGuards(AtGuard)
    @Post('logout')
    @HttpCode(HttpStatus.OK)
    logout(@GetCurrentUserId() userId: string): Promise<void> {
        return this.authService.logout(userId);
    }
}
