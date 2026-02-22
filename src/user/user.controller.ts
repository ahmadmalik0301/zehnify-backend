import { Controller, Get, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { UserService } from './user.service';
import { User, UserRole } from './user.entity';
import { AtGuard, RolesGuard } from '../common/guards';
import { Roles } from '../common/decorators';

@UseGuards(AtGuard, RolesGuard)
@Controller('users')
export class UserController {
    constructor(private readonly userService: UserService) { }

    @Get()
    @Roles(UserRole.ADMIN)
    async findAll(): Promise<User[]> {
        return this.userService.findAll();
    }

    @Patch(':id')
    @Roles(UserRole.ADMIN)
    async update(
        @Param('id') id: string,
        @Body() updateData: Partial<User>
    ): Promise<void> {
        return this.userService.update(id, updateData);
    }

    @Delete(':id')
    @Roles(UserRole.ADMIN)
    async remove(@Param('id') id: string): Promise<void> {
        return this.userService.remove(id);
    }
}
