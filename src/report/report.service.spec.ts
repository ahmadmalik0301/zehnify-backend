import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ReportService } from './report.service';
import { TreatmentService } from '../treatment/treatment.service';
import { AiUsageService } from '../ai/ai-usage.service';

describe('ReportService', () => {
  let service: ReportService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportService,
        {
          provide: TreatmentService,
          useValue: {},
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: AiUsageService,
          useValue: {
            extractUsageFromHeaders: jest.fn(),
            extractUsageFromAnthropicResponse: jest.fn(),
            recordUsage: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ReportService>(ReportService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
