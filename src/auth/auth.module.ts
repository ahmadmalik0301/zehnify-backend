import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UserModule } from '../user/user.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JobModule } from '../job/job.module';
import { AtStrategy, RtStrategy, GoogleStrategy } from './strategies';

@Module({
    imports: [
        UserModule,
        PassportModule,
        JwtModule.register({}),
        JobModule,
    ],
    providers: [AuthService, AtStrategy, RtStrategy, GoogleStrategy],
    controllers: [AuthController],
})
export class AuthModule { }
