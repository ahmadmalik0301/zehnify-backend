import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { TreatmentService } from './treatment.service';
import { AtGuard, RolesGuard } from '../common/guards';
import { GetCurrentUserId } from '../common/decorators';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../user/user.entity';
import { AssignSectionsDto } from './dto/assign-sections.dto';

@UseGuards(AtGuard, RolesGuard)
@Controller('doctor')
export class DoctorController {
  constructor(private readonly treatmentService: TreatmentService) {}

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Get('patients')
  async getPatients() {
    return this.treatmentService.getDoctorPatients();
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Get('patients/:userId/treatment')
  async getPatientTreatment(@Param('userId') userId: string) {
    return this.treatmentService.getPatientTreatmentDetail(userId);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Post('patients/:userId/assign-sections')
  async assignSections(
    @GetCurrentUserId() doctorId: string,
    @Param('userId') userId: string,
    @Body() dto: AssignSectionsDto,
  ) {
    return this.treatmentService.assignSections(doctorId, userId, dto.sections);
  }

  @Roles(UserRole.DOCTOR, UserRole.ADMIN)
  @Get('patients/:userId/reports')
  async getPatientReports(@Param('userId') userId: string) {
    return this.treatmentService.getPatientReports(userId);
  }
}
