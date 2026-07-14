import PDFDocument from 'pdfkit';
import { marked, type Token, type Tokens } from 'marked';

export interface MarkdownPdfOptions {
  title: string;
  reportId?: string;
  author?: string;
}

const COLORS = {
  primary: '#2c3e50',
  secondary: '#2980b9',
  muted: '#95a5a6',
  rule: '#ecf0f1',
  text: '#1a1a1a',
};

const PAGE_BOTTOM = 740;
const FOOTER_Y = 750;
const MARGIN = 50;
const CONTENT_WIDTH = 500;

export function renderMarkdownToPdf(
  markdown: string,
  options: MarkdownPdfOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: MARGIN,
      size: 'A4',
      info: {
        Title: options.title,
        Author: options.author ?? 'Zehnify AI System',
      },
    });

    const buffers: Buffer[] = [];
    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const renderer = new MarkdownPdfRenderer(doc);
    renderer.renderHeader(options);
    renderer.renderMarkdown(markdown);
    renderer.renderFooters();

    doc.end();
  });
}

class MarkdownPdfRenderer {
  private listDepth = 0;

  constructor(private readonly doc: InstanceType<typeof PDFDocument>) {}

  renderHeader(options: MarkdownPdfOptions) {
    this.doc
      .fillColor(COLORS.primary)
      .font('Helvetica-Bold')
      .fontSize(22)
      .text(options.title, { align: 'center', width: CONTENT_WIDTH });

    this.doc.moveDown(0.2);
    this.doc
      .strokeColor('#bdc3c7')
      .lineWidth(1)
      .moveTo(MARGIN, this.doc.y)
      .lineTo(MARGIN + CONTENT_WIDTH, this.doc.y)
      .stroke();

    this.doc.moveDown(0.5);

    const reportId =
      options.reportId ?? Math.random().toString(36).slice(2, 11).toUpperCase();

    this.doc
      .fillColor(COLORS.text)
      .font('Helvetica')
      .fontSize(9)
      .text(`Report ID: ${reportId}`, { align: 'right', width: CONTENT_WIDTH })
      .text(
        `Generation Date: ${new Date().toLocaleString()}`,
        { align: 'right', width: CONTENT_WIDTH },
      );

    this.doc.moveDown(1.2);
  }

  renderMarkdown(markdown: string) {
    const tokens = marked.lexer(markdown);
    for (const token of tokens) {
      this.renderBlock(token);
    }
  }

  renderFooters() {
    const range = this.doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      this.doc.switchToPage(i);
      this.doc
        .strokeColor(COLORS.rule)
        .lineWidth(0.5)
        .moveTo(MARGIN, PAGE_BOTTOM)
        .lineTo(MARGIN + CONTENT_WIDTH, PAGE_BOTTOM)
        .stroke();

      this.doc
        .fontSize(8)
        .fillColor(COLORS.muted)
        .font('Helvetica')
        .text(
          'This document is an AI-assisted clinical summary and should be reviewed by a licensed professional. ' +
            `Page ${i + 1} of ${range.count}`,
          MARGIN,
          FOOTER_Y,
          { align: 'center', width: CONTENT_WIDTH },
        );
    }
  }

  private ensureSpace(minHeight = 40) {
    if (this.doc.y + minHeight > PAGE_BOTTOM) {
      this.doc.addPage();
    }
  }

  private renderBlock(token: Token) {
    switch (token.type) {
      case 'heading':
        this.renderHeading(token as Tokens.Heading);
        break;
      case 'paragraph':
        this.renderParagraph(token as Tokens.Paragraph);
        break;
      case 'list':
        this.renderList(token as Tokens.List);
        break;
      case 'blockquote':
        this.renderBlockquote(token as Tokens.Blockquote);
        break;
      case 'hr':
        this.renderHorizontalRule();
        break;
      case 'code':
        this.renderCodeBlock(token as Tokens.Code);
        break;
      case 'space':
        this.doc.moveDown(0.4);
        break;
      case 'table':
        this.renderTable(token as Tokens.Table);
        break;
      default:
        if ('text' in token && typeof token.text === 'string' && token.text.trim()) {
          this.renderParagraph({
            type: 'paragraph',
            raw: token.text,
            text: token.text,
            tokens: [{ type: 'text', raw: token.text, text: token.text }],
          });
        }
        break;
    }
  }

  private renderHeading(token: Tokens.Heading) {
    this.ensureSpace(36);
    const sizes: Record<number, number> = {
      1: 18,
      2: 15,
      3: 13,
      4: 12,
      5: 11,
      6: 11,
    };
    const size = sizes[token.depth] ?? 12;
    const uppercase = token.depth <= 2;

    this.doc.moveDown(token.depth === 1 ? 0.6 : 0.8);
    this.doc
      .fillColor(token.depth === 1 ? COLORS.primary : COLORS.secondary)
      .font('Helvetica-Bold')
      .fontSize(size);

    const headingText = uppercase ? token.text.toUpperCase() : token.text;
    this.doc.text(headingText, { width: CONTENT_WIDTH, lineGap: 2 });

    if (token.depth === 2) {
      this.doc.moveDown(0.15);
      const lineY = this.doc.y;
      this.doc
        .strokeColor(COLORS.rule)
        .lineWidth(0.8)
        .moveTo(MARGIN, lineY)
        .lineTo(MARGIN + 180, lineY)
        .stroke();
      this.doc.moveDown(0.35);
    } else {
      this.doc.moveDown(0.3);
    }
  }

  private renderParagraph(token: Tokens.Paragraph) {
    this.ensureSpace(24);
    this.doc.fillColor(COLORS.text).font('Helvetica').fontSize(11);
    const indent = this.listDepth > 0 ? this.listDepth * 14 : 0;
    const x = MARGIN + indent;
    const width = CONTENT_WIDTH - indent;

    this.doc.x = x;
    this.renderInlineTokens(token.tokens ?? [], { width, align: 'justify', lineGap: 3 });
    this.doc.x = MARGIN;
    this.doc.moveDown(0.35);
  }

  private renderList(token: Tokens.List) {
    this.listDepth += 1;
    const startX = MARGIN + (this.listDepth - 1) * 14;

    token.items.forEach((item, index) => {
      this.ensureSpace(20);
      const startNum = Number(token.start ?? 1);
      const marker = token.ordered ? `${startNum + index}.` : '•';
      const markerWidth = token.ordered ? 18 : 10;

      this.doc
        .fillColor(COLORS.secondary)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(marker, startX, this.doc.y, {
          width: markerWidth,
          continued: false,
          lineBreak: false,
        });

      this.doc.x = startX + markerWidth + 4;
      this.doc.fillColor(COLORS.text).font('Helvetica').fontSize(11);

      if (item.tokens?.length) {
        for (const child of item.tokens) {
          if (child.type === 'paragraph' || child.type === 'text') {
            const paragraph = child as Tokens.Paragraph;
            this.renderInlineTokens(paragraph.tokens ?? [], {
              width: CONTENT_WIDTH - (startX - MARGIN) - markerWidth - 4,
              lineGap: 2,
            });
          } else if (child.type === 'list') {
            this.doc.moveDown(0.15);
            this.renderList(child as Tokens.List);
          } else {
            this.renderBlock(child);
          }
        }
      } else if (item.text) {
        this.doc.text(item.text, {
          width: CONTENT_WIDTH - (startX - MARGIN) - markerWidth - 4,
          lineGap: 2,
        });
      }

      this.doc.x = MARGIN;
      this.doc.moveDown(0.2);
    });

    this.listDepth -= 1;
    this.doc.moveDown(0.15);
  }

  private renderBlockquote(token: Tokens.Blockquote) {
    this.ensureSpace(30);
    const quoteX = MARGIN + 12;

    this.doc.x = quoteX;
    this.doc.fillColor('#475569').font('Helvetica-Oblique').fontSize(11);

    for (const child of token.tokens) {
      if (child.type === 'paragraph') {
        this.renderParagraph(child as Tokens.Paragraph);
      } else {
        this.renderBlock(child);
      }
    }

    this.doc.x = MARGIN;
    this.doc.moveDown(0.3);
  }

  private renderHorizontalRule() {
    this.ensureSpace(16);
    this.doc.moveDown(0.4);
    this.doc
      .strokeColor('#d1d5db')
      .lineWidth(1)
      .moveTo(MARGIN, this.doc.y)
      .lineTo(MARGIN + CONTENT_WIDTH, this.doc.y)
      .stroke();
    this.doc.moveDown(0.5);
  }

  private renderCodeBlock(token: Tokens.Code) {
    this.ensureSpace(40);
    this.doc.moveDown(0.3);
    const startY = this.doc.y;

    this.doc
      .fillColor('#334155')
      .font('Courier')
      .fontSize(9)
      .text(token.text, MARGIN + 10, startY + 8, {
        width: CONTENT_WIDTH - 20,
        lineGap: 1,
      });

    this.doc.moveDown(0.4);
  }

  private renderTable(token: Tokens.Table) {
    this.ensureSpace(40);
    this.doc.moveDown(0.3);
    this.doc.fillColor(COLORS.text).font('Helvetica-Bold').fontSize(10);

    const colWidth = CONTENT_WIDTH / Math.max(token.header.length, 1);

    token.header.forEach((cell, i) => {
      const cellText = this.extractText(cell);
      this.doc.text(cellText, MARGIN + i * colWidth, this.doc.y, {
        width: colWidth - 4,
        continued: i < token.header.length - 1,
        lineBreak: false,
      });
    });
    this.doc.text('', { continued: false });
    this.doc.moveDown(0.2);

    this.doc.font('Helvetica').fontSize(10);
    for (const row of token.rows) {
      row.forEach((cell, i) => {
        const cellText = this.extractText(cell);
        this.doc.text(cellText, MARGIN + i * colWidth, this.doc.y, {
          width: colWidth - 4,
          continued: i < row.length - 1,
          lineBreak: false,
        });
      });
      this.doc.text('', { continued: false });
      this.doc.moveDown(0.15);
    }

    this.doc.moveDown(0.3);
  }

  private extractText(cell: Tokens.TableCell): string {
    if (typeof cell === 'string') return cell;
    if ('text' in cell) return cell.text;
    return '';
  }

  private renderInlineTokens(
    tokens: Token[],
    options: { width: number; align?: 'left' | 'justify' | 'center'; lineGap?: number; continued?: boolean },
  ) {
    if (!tokens.length) return;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const isLast = i === tokens.length - 1;

      switch (token.type) {
        case 'text':
          this.doc.font('Helvetica').fillColor(COLORS.text).text(token.text, {
            ...options,
            continued: !isLast,
          });
          break;
        case 'strong':
          this.doc.font('Helvetica-Bold').fillColor(COLORS.text);
          this.renderInlineTokens(token.tokens ?? [], {
            ...options,
            continued: !isLast,
          });
          this.doc.font('Helvetica');
          break;
        case 'em':
          this.doc.font('Helvetica-Oblique').fillColor(COLORS.text);
          this.renderInlineTokens(token.tokens ?? [], {
            ...options,
            continued: !isLast,
          });
          this.doc.font('Helvetica');
          break;
        case 'del':
          this.doc.font('Helvetica').fillColor(COLORS.muted);
          this.renderInlineTokens(token.tokens ?? [], {
            ...options,
            continued: !isLast,
          });
          break;
        case 'codespan':
          this.doc.font('Courier').fontSize(10).fillColor('#334155').text(token.text, {
            ...options,
            continued: !isLast,
          });
          this.doc.font('Helvetica').fontSize(11).fillColor(COLORS.text);
          break;
        case 'link':
          this.doc.fillColor(COLORS.secondary).text(token.text, {
            ...options,
            continued: !isLast,
            underline: true,
          });
          this.doc.fillColor(COLORS.text);
          break;
        case 'br':
          this.doc.text('', { continued: false });
          break;
        default:
          if ('text' in token && typeof token.text === 'string') {
            this.doc.font('Helvetica').text(token.text, {
              ...options,
              continued: !isLast,
            });
          }
          break;
      }
    }

    this.doc.text('', { continued: false });
  }
}
