import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from './user.entity';
import { TreatmentService } from '../treatment/treatment.service';
import { SectionAssignmentStatus } from '../treatment/constants/section-assignment-status.enum';
import { AiUsageService } from '../ai/ai-usage.service';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private treatmentService: TreatmentService,
    private aiUsageService: AiUsageService,
  ) {}

  async findAll(): Promise<any[]> {
    const users = await this.userRepository.find({
      where: { role: UserRole.USER },
      order: { createdAt: 'DESC' },
    });

    return Promise.all(
      users.map(async (user) => {
        const status = await this.treatmentService.getPatientStatus(user.id);
        return {
          ...user,
          aiUsage: this.aiUsageService.toSummary(user.aiUsage),
          treatmentStatus: status.status,
          intakeComplete: status.intakeProgress?.complete ?? false,
          reportGeneratable: status.reportGeneratable,
          hasInitialReport: status.hasInitialReport,
          sectionsAssigned: status.assignments.length,
          sectionsComplete: status.assignments.filter(
            (a) => a.status === SectionAssignmentStatus.COMPLETED,
          ).length,
          finalReportGeneratable: status.finalReportGeneratable,
          completionPercentage: status.completionPercentage,
        };
      }),
    );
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
    const {
      reportGeneratable,
      treatmentStatus,
      intakeComplete,
      hasInitialReport,
      sectionsAssigned,
      sectionsComplete,
      finalReportGeneratable,
      completionPercentage,
      aiUsage,
      ...data
    } = updateData as any;
    await this.userRepository.update(id, data);
  }

  async remove(id: string): Promise<void> {
    await this.userRepository.delete(id);
  }
}
