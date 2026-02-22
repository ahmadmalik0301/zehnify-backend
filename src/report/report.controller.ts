import { Controller, Post, Get, UseGuards, HttpCode, HttpStatus, Res, Body, Query } from '@nestjs/common';
import * as express from 'express';
import { ReportService } from './report.service';
import { AtGuard, RolesGuard } from '../common/guards';
import { Roles } from '../common/decorators';
import { UserRole } from '../user/user.entity';

@UseGuards(AtGuard, RolesGuard)
@Controller('report')
export class ReportController {
    constructor(private readonly reportService: ReportService) { }

    @Roles(UserRole.ADMIN, UserRole.DOCTOR)
    @Post('generate')
    @HttpCode(HttpStatus.OK)
    async generateReport(@Body('userId') targetUserId: string) {
        return this.reportService.generateReport(targetUserId);
    }

    @Roles(UserRole.ADMIN, UserRole.DOCTOR)
    @Get('download')
    async downloadReport(@Query('userId') targetUserId: string, @Res() res: express.Response) {
        const pdfBuffer = await this.reportService.generateReportPDF(targetUserId);
        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename=clinical_report.pdf',
            'Content-Length': pdfBuffer.length,
        });
        res.end(pdfBuffer);
    }
}
