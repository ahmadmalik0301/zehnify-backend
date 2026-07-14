import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { TreatmentService } from '../treatment/treatment.service';
import { ClinicalReportType } from '../treatment/constants/clinical-report-type.enum';
import { AiUsageService } from '../ai/ai-usage.service';
import { renderMarkdownToPdf } from './markdown-pdf.renderer';

const AI_MODEL = 'claude-haiku-4-5';

@Injectable()
export class ReportService {
  private anthropic: Anthropic;

  constructor(
    private treatmentService: TreatmentService,
    private configService: ConfigService,
    private aiUsageService: AiUsageService,
  ) {
    const apiKey = this.configService.get<string>('AI_KEY');
    if (apiKey) {
      this.anthropic = new Anthropic({ apiKey });
    }
  }

  async generateInitialReport(
    patientId: string,
    doctorId: string,
  ): Promise<{ report: string; reportId: string }> {
    const plan = await this.treatmentService.validateInitialReportEligible(patientId);
    const fullTranscript = await this.treatmentService.getIntakeTranscript(patientId);

    if (!this.anthropic) {
      throw new InternalServerErrorException('AI Service not configured');
    }

    try {
      await this.aiUsageService.assertAiBudgetAllowed(patientId);

      const prompt = `
You are a professional senior clinical psychiatrist. Review the following intake conversation transcript between a patient and an AI therapist.

Based on the text, generate a comprehensive, professional clinical summary report.
The report should include:
1. Patient's primary concerns and symptoms.
2. Emotional state and behavioral observations.
3. Potential risk factors (if any).
4. Provisional assessment or insights.
5. Recommended next steps or therapeutic focus.

Format the output as professional markdown suitable for PDF rendering. Use:
- ## for main sections and ### for subsections
- Bullet lists with - for observations
- Numbered lists for recommended steps
- **bold** for key clinical terms
- Short paragraphs (avoid walls of text)

TRANSCRIPT:
${fullTranscript}
`;

      const report = await this.callAI(prompt, patientId);
      const saved = await this.treatmentService.saveReport(
        plan.id,
        patientId,
        doctorId,
        ClinicalReportType.INITIAL_INTAKE,
        report,
      );

      return { report, reportId: saved.id };
    } catch (error) {
      console.error('Report Generation Error:', error);
      throw new InternalServerErrorException('Failed to generate report');
    }
  }

  async generateFinalReport(
    patientId: string,
    doctorId: string,
  ): Promise<{ report: string; reportId: string }> {
    const plan = await this.treatmentService.validateFinalReportEligible(patientId);
    const fullTranscript =
      await this.treatmentService.getFullTreatmentTranscript(patientId);

    if (!this.anthropic) {
      throw new InternalServerErrorException('AI Service not configured');
    }

    try {
      await this.aiUsageService.assertAiBudgetAllowed(patientId);

      const prompt = `
You are a professional senior clinical psychiatrist. Review the following complete treatment transcript for a patient, including their intake assessment and all completed therapeutic section sessions.

Generate a comprehensive final treatment report with:
1. Executive Summary
2. Intake Assessment Findings
3. Section-by-Section Breakdown (one section per therapeutic module in the transcript)
4. Overall Progress and Changes Observed
5. Remaining Risk Factors (if any)
6. Recommended Follow-up and Maintenance Plan

Format the output as professional markdown suitable for PDF rendering. Use:
- ## for main sections and ### for subsections
- Bullet lists with - for findings
- Numbered lists for follow-up steps
- **bold** for key clinical terms
- Short paragraphs (avoid walls of text)

FULL TREATMENT TRANSCRIPT:
${fullTranscript}
`;

      const report = await this.callAI(prompt, patientId);
      const saved = await this.treatmentService.saveReport(
        plan.id,
        patientId,
        doctorId,
        ClinicalReportType.FINAL_COMPREHENSIVE,
        report,
      );

      return { report, reportId: saved.id };
    } catch (error) {
      console.error('Final Report Generation Error:', error);
      throw new InternalServerErrorException('Failed to generate final report');
    }
  }

  private async callAI(prompt: string, patientId: string): Promise<string> {
    const result = await this.anthropic.messages.create({
      model: AI_MODEL,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }).withResponse();

    const response = result.data;
    const headerUsage = this.aiUsageService.extractUsageFromHeaders(
      result.response.headers,
    );
    const bodyUsage = this.aiUsageService.extractUsageFromAnthropicResponse(response);

    await this.aiUsageService.recordUsage(
      patientId,
      bodyUsage.inputTokens || headerUsage.inputTokens,
      bodyUsage.outputTokens || headerUsage.outputTokens,
    );

    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock?.type === 'text' ? textBlock.text : '';
  }

  async generateInitialReportPDF(patientId: string, doctorId: string): Promise<Buffer> {
    const reports = await this.treatmentService.getPatientReports(patientId);
    const latest = reports.find(
      (r) => r.reportType === ClinicalReportType.INITIAL_INTAKE,
    );

    const report = latest
      ? latest.content
      : (await this.generateInitialReport(patientId, doctorId)).report;

    return renderMarkdownToPdf(report, {
      title: 'ZEHNIFY INTAKE CLINICAL SUMMARY',
      reportId: latest?.id,
    });
  }

  async generateFinalReportPDF(patientId: string, doctorId: string): Promise<Buffer> {
    const reports = await this.treatmentService.getPatientReports(patientId);
    const latest = reports.find(
      (r) => r.reportType === ClinicalReportType.FINAL_COMPREHENSIVE,
    );

    const report = latest
      ? latest.content
      : (await this.generateFinalReport(patientId, doctorId)).report;

    return renderMarkdownToPdf(report, {
      title: 'ZEHNIFY COMPREHENSIVE TREATMENT REPORT',
      reportId: latest?.id,
    });
  }
}
