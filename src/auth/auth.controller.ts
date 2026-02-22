import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards, Get, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';
import { SignupDto } from './dto/signup.dto';
import { AuthDto } from './dto/auth.dto';
import { Tokens, AuthResponse, AuthResponseFull } from './types';
import type { Response } from 'express';
import { AtGuard, RtGuard } from '../common/guards';
import { GetCurrentUser, GetCurrentUserId } from '../common/decorators';

@Controller('auth')
export class AuthController {
    constructor(
        private authService: AuthService,
        private configService: ConfigService,
    ) { }

    @Post('local/signup')
    @HttpCode(HttpStatus.CREATED)
    async signupLocal(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response): Promise<AuthResponse> {
        const { refresh_token, ...response } = await this.authService.signupLocal(dto);
        this.setRefreshTokenCookie(res, refresh_token);
        return response;
    }

    @Post('local/signin')
    @HttpCode(HttpStatus.OK)
    async signinLocal(@Body() dto: AuthDto, @Res({ passthrough: true }) res: Response): Promise<AuthResponse> {
        const { refresh_token, ...response } = await this.authService.signinLocal(dto);
        this.setRefreshTokenCookie(res, refresh_token);
        return response;
    }

    @UseGuards(AuthGuard('google'))
    @Get('google')
    @HttpCode(HttpStatus.OK)
    async googleAuth() {
        // Initiates the Google OAuth2 login flow
    }

    @UseGuards(AuthGuard('google'))
    @Get('google/callback')
    async googleAuthRedirect(@Req() req, @Res() res: Response) {
        const { refresh_token, access_token, user } = req.user as AuthResponseFull;
        this.setRefreshTokenCookie(res, refresh_token);

        const frontendUrl = this.configService.get('FRONTEND_URL') || 'http://localhost:5173';
        const userJson = encodeURIComponent(JSON.stringify(user));
        return res.redirect(`${frontendUrl}/auth/google/callback?access_token=${access_token}&user=${userJson}`);
    }

    @UseGuards(AtGuard)
    @Post('logout')
    @HttpCode(HttpStatus.OK)
    async logout(@GetCurrentUserId() userId: string, @Res({ passthrough: true }) res: Response): Promise<void> {
        await this.authService.logout(userId);
        res.clearCookie('refresh_token');
    }

    @UseGuards(RtGuard)
    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    async refreshTokens(
        @GetCurrentUserId() userId: string,
        @GetCurrentUser('refreshToken') refreshToken: string,
        @Res({ passthrough: true }) res: Response,
    ): Promise<AuthResponse> {
        const tokens = await this.authService.refreshTokens(userId, refreshToken);
        this.setRefreshTokenCookie(res, tokens.refresh_token);
        const { refresh_token, ...response } = tokens;
        return {
            access_token: response.access_token,
        } as any; // Or adjust AuthResponse to allow only access_token
    }

    private setRefreshTokenCookie(res: Response, refreshToken: string) {
        res.cookie('refresh_token', refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production', // Use secure cookies in production
            sameSite: 'lax', // Adjust based on frontend location
            path: '/', // Allow usage across the app or through proxy
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        });
    }
}
