import { OcrResult, FigureImageMap } from '../types';
import fs from 'fs/promises';

export class HtmlConverterService {
  async convertToHtml(
    pageTexts: string[],
    ocrResults: OcrResult[],
    imagePaths: string[],
    figureImageMap: FigureImageMap = {},
    title: string = 'PDF Document'
  ): Promise<string> {
    console.log('=== HTML Converter ===');
    console.log(`pageTexts length: ${pageTexts.length}`);
    console.log(`ocrResults length: ${ocrResults.length}`);
    console.log(`imagePaths length: ${imagePaths.length}`);
    console.log(`figureImageMap pages: ${Object.keys(figureImageMap).length}`);
    
    const htmlParts: string[] = [];

    // HTML header
    htmlParts.push(`<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${this.escapeHtml(title)}</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            max-width: 900px;
            margin: 0 auto;
            padding: 20px;
            line-height: 1.6;
            color: #333;
        }
        .page {
            margin-bottom: 40px;
            padding: 20px;
            border: 1px solid #ddd;
            border-radius: 5px;
            background-color: #fff;
        }
        .page-number {
            font-size: 0.9em;
            color: #666;
            margin-bottom: 10px;
            font-weight: bold;
        }
        .page-content {
            margin-bottom: 20px;
        }
        .extracted-text {
            white-space: pre-wrap;
            word-wrap: break-word;
        }
        .ocr-text {
            margin-top: 20px;
            padding: 15px;
            background-color: #f5f5f5;
            border-left: 4px solid #4CAF50;
        }
        .ocr-label {
            font-weight: bold;
            color: #4CAF50;
            margin-bottom: 10px;
        }
        .page-image {
            max-width: 100%;
            height: auto;
            margin: 20px 0;
            border: 1px solid #ddd;
            border-radius: 3px;
        }
        .figure-gallery {
          margin-top: 20px;
          padding: 15px;
          border: 1px dashed #b5b5b5;
          border-radius: 4px;
          background-color: #fafafa;
        }
        .figure-item {
          margin-bottom: 20px;
        }
        .figure-image {
          max-width: 100%;
          height: auto;
          border: 1px solid #ccc;
          border-radius: 3px;
          display: block;
          margin-bottom: 8px;
        }
        .figure-caption {
          font-size: 0.9em;
          color: #555;
          font-style: italic;
        }
        h1 {
            color: #2c3e50;
            border-bottom: 2px solid #3498db;
            padding-bottom: 10px;
        }
    </style>
</head>
<body>
    <h1>${this.escapeHtml(title)}</h1>
`);

    // Process each page
    const figurePageCount = Object.keys(figureImageMap).reduce((max, key) => {
      const pageNum = Number(key);
      return Number.isFinite(pageNum) ? Math.max(max, pageNum) : max;
    }, 0);

    const maxPages = Math.max(
      pageTexts.length,
      ocrResults.length,
      imagePaths.length,
      figurePageCount
    );
    console.log(`Processing ${maxPages} pages for HTML generation`);
    
    for (let i = 0; i < maxPages; i++) {
      const pageNumber = i + 1;
      const extractedText = pageTexts[i];
      const ocrResult = ocrResults[i];
      const imagePath = imagePaths[i];
      const figures = figureImageMap[pageNumber] || [];
      
      // Only log pages that have actual content
      if (extractedText || (ocrResult && ocrResult.text) || imagePath || figures.length) {
        console.log(`Page ${pageNumber}: extractedText=${extractedText?.length || 0} chars, ocrResult=${ocrResult?.text?.length || 0} chars, figures=${figures.length}`);
      }

      htmlParts.push(`    <div class="page">
        <div class="page-number">Page ${pageNumber}</div>
`);

      // Add extracted text if available
      if (extractedText && extractedText.trim()) {
        htmlParts.push(`        <div class="page-content">
            <div class="extracted-text">${this.formatText(extractedText)}</div>
        </div>
`);
      }

      // Add page image as base64
      if (imagePath) {
        try {
          const imageBuffer = await fs.readFile(imagePath);
          const base64Image = imageBuffer.toString('base64');
          htmlParts.push(`        <img class="page-image" src="data:image/png;base64,${base64Image}" alt="Page ${pageNumber}" />
`);
        } catch (error) {
          console.error(`Failed to embed image for page ${pageNumber}:`, error);
        }
      }

      if (figures.length) {
        htmlParts.push(`        <div class="figure-gallery">
            <div class="ocr-label">Figures detected on this page</div>
`);

        for (const [figureIndex, figure] of figures.entries()) {
          try {
            const imageBuffer = await fs.readFile(figure.imagePath);
            const base64Image = imageBuffer.toString('base64');
            const captionText = figure.caption ? this.escapeHtml(figure.caption) : `Figure ${figureIndex + 1}`;
            htmlParts.push(`            <div class="figure-item">
                <img class="figure-image" src="data:image/png;base64,${base64Image}" alt="Figure ${figureIndex + 1} on page ${pageNumber}" />
                <div class="figure-caption">${captionText}</div>
            </div>
`);
          } catch (error) {
            console.error(`Failed to embed figure ${figureIndex + 1} for page ${pageNumber}:`, error);
          }
        }

        htmlParts.push(`        </div>
`);
      }

      // Add OCR text if available and different from extracted text
      if (ocrResult && ocrResult.text && ocrResult.text.trim()) {
        htmlParts.push(`        <div class="ocr-text">
            <div class="ocr-label">OCR Extracted Text${ocrResult.confidence ? ` (Confidence: ${Math.round(ocrResult.confidence)}%)` : ''}</div>
            <div class="extracted-text">${this.formatText(ocrResult.text)}</div>
        </div>
`);
      }

      htmlParts.push(`    </div>
`);
    }

    // HTML footer
    htmlParts.push(`</body>
</html>`);

    return htmlParts.join('');
  }

  private escapeHtml(text: string): string {
    const map: { [key: string]: string } = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, (char) => map[char]);
  }

  private formatText(text: string): string {
    // Escape HTML and preserve whitespace
    let formatted = this.escapeHtml(text);

    // Convert multiple spaces to preserve formatting
    formatted = formatted.replace(/  +/g, (match) => '&nbsp;'.repeat(match.length));

    // Add paragraph breaks for double newlines
    formatted = formatted.replace(/\n\n+/g, '</p><p>');

    // Wrap in paragraph tags
    if (formatted.trim()) {
      formatted = `<p>${formatted}</p>`;
    }

    return formatted;
  }
}

export const htmlConverterService = new HtmlConverterService();
