import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ChatService } from '../chat/chat.service';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
const PDFDocument = require('pdfkit');

@Injectable()
export class ReportService {
    private genAI: GoogleGenerativeAI;

    constructor(
        private chatService: ChatService,
        private configService: ConfigService
    ) {
        const apiKey = this.configService.get<string>('GEMINI_API_KEY');
        if (apiKey) {
            this.genAI = new GoogleGenerativeAI(apiKey);
        }
    }

    async generateReport(userId: string): Promise<{ report: string }> {
        // Fetch all chats of type 1 (Therapist/Analysis chats)
        const chats = await this.chatService.getUserChats(userId, 1);

        if (!chats || chats.length === 0) {
            throw new InternalServerErrorException('No relevant chat history found to generate a report.');
        }

        // Aggregate all messages into a single text block
        let fullTranscript = '';
        chats.forEach(chat => {
            chat.messages.forEach(msg => {
                const role = msg.sender === 'user' ? 'Patient' : 'AI Therapist';
                fullTranscript += `${role}: ${msg.content}\n`;
            });
            fullTranscript += '\n---\n';
        });

        if (!fullTranscript.trim()) {
            throw new InternalServerErrorException('Chat history is empty.');
        }

        // Generate Report using Gemini
        if (!this.genAI) {
            throw new InternalServerErrorException('AI Service not configured');
        }

        try {
            const model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });

            const prompt = `
            You are a professional senior clinical psychiatrist. Review the following conversation transcript between a patient and an AI therapist.
            
            Based on the text, generate a comprehensive, professional clinical summary report.
            The report should include:
            1. Patient's primary concerns and symptoms.
            2. Emotional state and behavioral observations.
            3. Potential risk factors (if any).
            4. Provisional assessment or insights.
            5. Recommended next steps or therapeutic focus.
            
            Format the output as a professional medical report with clear headings using markdown style (## Headings).
            
            TRANSCRIPT:
            ${fullTranscript}
            `;

            const result = await model.generateContent(prompt);
            const report = result.response.text();

            return { report };
        } catch (error) {
            console.error('Report Generation Error:', error);
            throw new InternalServerErrorException('Failed to generate report');
        }
    }

    private renderStyledText(doc: any, text: string, options: any = {}) {
        const parts = text.split('**');
        const fontSize = options.fontSize || 11;
        const align = options.align || 'left';
        const lineGap = options.lineGap || 2;

        parts.forEach((part, index) => {
            if (index % 2 === 1) {
                // Bold part
                doc.font('Helvetica-Bold').fontSize(fontSize).text(part, {
                    continued: index !== parts.length - 1,
                    align,
                    lineGap
                });
            } else {
                // Regular part
                doc.font('Helvetica').fontSize(fontSize).text(part, {
                    continued: index !== parts.length - 1,
                    align,
                    lineGap
                });
            }
        });

        // Finalize the line if not continued elsewhere
        if (!options.continued) {
            doc.text('', { continued: false });
        }
    }

    async generateReportPDF(userId: string): Promise<Buffer> {
        const { report } = await this.generateReport(userId);

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({
                margin: 50,
                info: {
                    Title: 'Zehnify Clinical Summary',
                    Author: 'Zehnify AI System',
                }
            });
            const buffers: Buffer[] = [];

            doc.on('data', buffers.push.bind(buffers));
            doc.on('end', () => resolve(Buffer.concat(buffers)));
            doc.on('error', reject);

            const primaryColor = '#2c3e50';
            const secondaryColor = '#2980b9';

            // --- Header Section ---
            doc.fillColor(primaryColor)
                .font('Helvetica-Bold')
                .fontSize(22)
                .text('ZEHNIFY CLINICAL SUMMARY', { align: 'center' });

            doc.moveDown(0.2);
            doc.strokeColor('#bdc3c7')
                .lineWidth(1)
                .moveTo(50, doc.y)
                .lineTo(550, doc.y)
                .stroke();

            doc.moveDown(0.5);

            doc.fillColor('black')
                .font('Helvetica')
                .fontSize(9)
                .text(`Report ID: ${Math.random().toString(36).substr(2, 9).toUpperCase()}`, { align: 'right' })
                .text(`Generation Date: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, { align: 'right' });

            doc.moveDown(1.5);

            // --- Report body parsing ---
            const lines = report.split('\n');

            lines.forEach(line => {
                const cleanLine = line.trim();
                if (!cleanLine) {
                    doc.moveDown(0.5);
                    return;
                }

                // Check for Headings
                if (cleanLine.startsWith('## ') || cleanLine.startsWith('### ')) {
                    const heading = cleanLine.replace(/#+\s*/, '').toUpperCase();
                    doc.moveDown(0.8);
                    doc.fillColor(secondaryColor)
                        .font('Helvetica-Bold')
                        .fontSize(14)
                        .text(heading);

                    // Add a small underline for main sections
                    if (cleanLine.startsWith('## ')) {
                        doc.moveDown(0.2);
                        doc.strokeColor('#ecf0f1')
                            .moveTo(50, doc.y)
                            .lineTo(200, doc.y)
                            .stroke();
                        doc.moveDown(0.4);
                    }
                    doc.fillColor('black').font('Helvetica').fontSize(11);
                }
                // Check for List Items
                else if (cleanLine.startsWith('* ') || cleanLine.startsWith('- ') || /^\d+\.\s/.test(cleanLine)) {
                    const content = cleanLine.replace(/^[*-\d.]\s+/, '');

                    doc.font('Helvetica').fontSize(11);
                    doc.fillColor('black');

                    // Manual list rendering to support bolding
                    const startY = doc.y;
                    doc.text('•', 60, startY); // Bullet point

                    doc.x = 75; // Indent content
                    this.renderStyledText(doc, content, { fontSize: 11, lineGap: 2 });
                    doc.x = 50; // Reset X
                    doc.moveDown(0.2);
                }
                // Regular Text / Paragraphs
                else {
                    doc.fillColor('black');
                    this.renderStyledText(doc, cleanLine, { align: 'justify', lineGap: 2 });
                    doc.moveDown(0.2);
                }
            });

            // --- Footer Area (Page Numbers) ---
            const range = doc.bufferedPageRange();
            for (let i = range.start; i < range.start + range.count; i++) {
                doc.switchToPage(i);

                // Draw footer line
                doc.strokeColor('#ecf0f1')
                    .lineWidth(0.5)
                    .moveTo(50, 740)
                    .lineTo(550, 740)
                    .stroke();

                doc.fontSize(8)
                    .fillColor('#95a5a6')
                    .text(
                        'This document is an AI-assisted clinical summary and should be reviewed by a licensed professional. Page ' + (i + 1) + ' of ' + range.count,
                        50,
                        750,
                        { align: 'center', width: 500 }
                    );
            }

            doc.end();
        });
    }
}
