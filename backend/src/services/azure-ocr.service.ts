import { DocumentAnalysisClient, AzureKeyCredential } from '@azure/ai-form-recognizer';
import fs from 'fs/promises';
import { OcrResult } from '../types';
import { PDFDocument } from 'pdf-lib';
import path from 'path';

export class AzureOcrService {
  private client: DocumentAnalysisClient | null = null;
  private endpoint: string = '';
  private apiKey: string = '';
  private initialized: boolean = false;

  private initialize() {
    if (this.initialized) return;
    
    this.endpoint = (process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT || '').trim();
    this.apiKey = (process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY || '').trim();
    this.initialized = true;
    
    console.log('=== Azure OCR Service Initialized ===');
    console.log('Endpoint:', this.endpoint ? this.endpoint.substring(0, 30) + '...' : 'NOT SET');
    console.log('API Key:', this.apiKey ? '***' + this.apiKey.substring(this.apiKey.length - 4) : 'NOT SET');
    console.log('Is Configured:', !!(this.endpoint && this.apiKey));
  }

  private getClient(): DocumentAnalysisClient {
    this.initialize();
    
    if (!this.client) {
      if (!this.endpoint || !this.apiKey) {
        throw new Error(
          'Azure Document Intelligence credentials not configured. ' +
          'Please set AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT and AZURE_DOCUMENT_INTELLIGENCE_KEY environment variables.'
        );
      }
      this.client = new DocumentAnalysisClient(
        this.endpoint,
        new AzureKeyCredential(this.apiKey)
      );
    }
    return this.client;
  }

  async analyzePdf(pdfPath: string, maxPages: number = 5): Promise<OcrResult[]> {
    this.initialize();
    
    try {
      console.log(`Analyzing PDF with Azure Document Intelligence (max ${maxPages} pages)...`);
      
      const client = this.getClient();
      
      // Load the PDF and extract only the first N pages
      console.log('Loading PDF file...');
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const totalPages = pdfDoc.getPageCount();
      
      console.log(`PDF has ${totalPages} pages total`);
      console.log(`Will extract first ${Math.min(maxPages, totalPages)} pages for Azure processing`);
      
      // Create a new PDF with only the first N pages
      const newPdfDoc = await PDFDocument.create();
      const pagesToExtract = Math.min(maxPages, totalPages);
      
      for (let i = 0; i < pagesToExtract; i++) {
        const [copiedPage] = await newPdfDoc.copyPages(pdfDoc, [i]);
        newPdfDoc.addPage(copiedPage);
        console.log(`Copied page ${i + 1}`);
      }
      
      // Save the extracted pages to a buffer
      const extractedPdfBytes = await newPdfDoc.save();
      console.log(`Created new PDF with ${newPdfDoc.getPageCount()} pages`);
      console.log(`Extracted PDF size: ${(extractedPdfBytes.length / 1024 / 1024).toFixed(2)} MB`);

      // Use the prebuilt-read model for OCR
      console.log('Sending to Azure Document Intelligence...');
      const poller = await client.beginAnalyzeDocument('prebuilt-read', extractedPdfBytes);
      const result = await poller.pollUntilDone();
      console.log('Azure analysis completed');

      if (!result.pages) {
        console.log('No pages returned from Azure');
        return [];
      }

      console.log(`Azure returned ${result.pages.length} pages`);

      // Process only the first N pages
      const pagesToProcess = Math.min(result.pages.length, maxPages);
      const ocrResults: OcrResult[] = [];

      for (let i = 0; i < pagesToProcess; i++) {
        const page = result.pages[i];
        
        console.log(`Processing page ${i + 1}, lines count:`, page.lines?.length || 0);
        
        // Extract all text from the page
        let pageText = '';
        let totalConfidence = 0;
        let wordCount = 0;

        if (page.lines) {
          console.log(`Page ${i + 1} has ${page.lines.length} lines`);
          for (const line of page.lines) {
            console.log(`Line: "${line.content}"`);
            pageText += line.content + '\n';
            
            // Calculate average confidence from words
            if (line.words && Array.isArray(line.words)) {
              for (const word of line.words) {
                if (word.confidence !== undefined) {
                  totalConfidence += word.confidence;
                  wordCount++;
                }
              }
            }
          }
        }

        const averageConfidence = wordCount > 0 ? (totalConfidence / wordCount) * 100 : 0;

        console.log(`Page ${i + 1}: text length = ${pageText.length}, confidence = ${averageConfidence.toFixed(2)}%`);

        ocrResults.push({
          text: pageText.trim(),
          confidence: averageConfidence,
        });

        console.log(`Page ${i + 1}/${pagesToProcess}: Extracted ${pageText.length} characters, confidence: ${averageConfidence.toFixed(2)}%`);
      }

      if (result.pages.length > maxPages) {
        console.log(`Note: PDF has ${result.pages.length} pages, but only processed first ${maxPages} pages`);
      }

      return ocrResults;
    } catch (error) {
      console.error('Error analyzing PDF with Azure:', error);
      throw error;
    }
  }

  async analyzePdfWithLayout(pdfPath: string, outputDir: string, maxPages: number = 5): Promise<{ ocrResults: OcrResult[], imagePaths: string[] }> {
    this.initialize();
    
    try {
      console.log(`Analyzing PDF with Azure Document Intelligence Layout model (max ${maxPages} pages)...`);
      
      const client = this.getClient();
      
      // Load the PDF and extract only the first N pages
      console.log('Loading PDF file...');
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const totalPages = pdfDoc.getPageCount();
      
      console.log(`PDF has ${totalPages} pages total`);
      console.log(`Will extract first ${Math.min(maxPages, totalPages)} pages for Azure processing`);
      
      // Create a new PDF with only the first N pages
      const newPdfDoc = await PDFDocument.create();
      const pagesToExtract = Math.min(maxPages, totalPages);
      
      for (let i = 0; i < pagesToExtract; i++) {
        const [copiedPage] = await newPdfDoc.copyPages(pdfDoc, [i]);
        newPdfDoc.addPage(copiedPage);
        console.log(`Copied page ${i + 1}`);
      }
      
      // Save the extracted pages to a buffer
      const extractedPdfBytes = await newPdfDoc.save();
      console.log(`Created new PDF with ${newPdfDoc.getPageCount()} pages`);
      console.log(`Extracted PDF size: ${(extractedPdfBytes.length / 1024 / 1024).toFixed(2)} MB`);

      // Use the prebuilt-layout model to get both text and figures
      console.log('Sending to Azure Document Intelligence (Layout model)...');
      const poller = await client.beginAnalyzeDocument('prebuilt-layout', extractedPdfBytes);
      const result = await poller.pollUntilDone();
      console.log('Azure analysis completed');

      if (!result.pages) {
        console.log('No pages returned from Azure');
        return { ocrResults: [], imagePaths: [] };
      }

      console.log(`Azure returned ${result.pages.length} pages`);

      // Ensure output directory exists
      await fs.mkdir(outputDir, { recursive: true });

      // Process pages and extract text
      const pagesToProcess = Math.min(result.pages.length, maxPages);
      const ocrResults: OcrResult[] = [];
      const imagePaths: string[] = [];

      for (let i = 0; i < pagesToProcess; i++) {
        const page = result.pages[i];
        
        console.log(`Processing page ${i + 1}, lines count:`, page.lines?.length || 0);
        
        // Extract all text from the page
        let pageText = '';
        let totalConfidence = 0;
        let wordCount = 0;

        if (page.lines) {
          console.log(`Page ${i + 1} has ${page.lines.length} lines`);
          for (const line of page.lines) {
            pageText += line.content + '\n';
            
            // Calculate average confidence from words
            if (line.words && Array.isArray(line.words)) {
              for (const word of line.words) {
                if (word.confidence !== undefined) {
                  totalConfidence += word.confidence;
                  wordCount++;
                }
              }
            }
          }
        }

        const averageConfidence = wordCount > 0 ? (totalConfidence / wordCount) * 100 : 0;

        ocrResults.push({
          text: pageText.trim(),
          confidence: averageConfidence,
        });

        console.log(`Page ${i + 1}/${pagesToProcess}: Extracted ${pageText.length} characters, confidence: ${averageConfidence.toFixed(2)}%`);
      }

      // Extract figures (images) from the document
      // Use pdf-to-img to render actual PDF pages
      try {
        console.log('Rendering PDF pages to images using pdf-to-img...');
        const { pdf } = await import('pdf-to-img');
        
        // Convert the extracted PDF pages to images
        const tempPdfPath = path.join(outputDir, 'temp-extracted.pdf');
        await fs.writeFile(tempPdfPath, extractedPdfBytes);
        
        console.log(`Converting PDF pages from: ${tempPdfPath}`);
        const document = await pdf(tempPdfPath, { scale: 2.0 });
        
        let pageNum = 1;
        for await (const image of document) {
          const imagePath = path.join(outputDir, `page-${pageNum}.png`);
          await fs.writeFile(imagePath, image);
          imagePaths.push(imagePath);
          console.log(`Created image for page ${pageNum}: ${imagePath}`);
          pageNum++;
        }
        
        // Clean up temp PDF
        await fs.unlink(tempPdfPath);
        console.log(`Total page images created: ${imagePaths.length}`);
      } catch (error) {
        console.error('Error rendering PDF pages:', error);
        console.log('Falling back to placeholder thumbnails...');
        
        // Fallback: create placeholder thumbnails
        try {
          const sharp = (await import('sharp')).default;
          
          for (let i = 0; i < pagesToProcess; i++) {
            const page = result.pages[i];
            const pageNum = i + 1;
            
            const width = page.width ? Math.floor(page.width * 72) : 612;
            const height = page.height ? Math.floor(page.height * 72) : 792;
            
            const thumbnailPath = path.join(outputDir, `page-${pageNum}.png`);
            
            const svg = `
              <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
                <rect width="100%" height="100%" fill="#ffffff" stroke="#cccccc" stroke-width="2"/>
                <rect x="40" y="40" width="${width - 80}" height="${height - 80}" fill="#f8f9fa" stroke="#dee2e6" stroke-width="1"/>
                <text x="50%" y="45%" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#495057" text-anchor="middle" dominant-baseline="middle">
                  Page ${pageNum}
                </text>
                <text x="50%" y="55%" font-family="Arial, sans-serif" font-size="18" fill="#6c757d" text-anchor="middle" dominant-baseline="middle">
                  ${width} × ${height} pixels
                </text>
                <text x="50%" y="62%" font-family="Arial, sans-serif" font-size="14" fill="#adb5bd" text-anchor="middle" dominant-baseline="middle">
                  Text extracted via Azure OCR
                </text>
              </svg>
            `;
            
            await sharp(Buffer.from(svg))
              .png()
              .toFile(thumbnailPath);
              
            imagePaths.push(thumbnailPath);
          }
          console.log(`Created ${imagePaths.length} placeholder thumbnails`);
        } catch (fallbackError) {
          console.error('Error creating placeholder thumbnails:', fallbackError);
        }
      }

      if (result.pages.length > maxPages) {
        console.log(`Note: PDF has ${result.pages.length} pages, but only processed first ${maxPages} pages`);
      }

      return { ocrResults, imagePaths };
    } catch (error) {
      console.error('Error analyzing PDF with Azure:', error);
      throw error;
    }
  }

  async isConfigured(): Promise<boolean> {
    this.initialize();
    return !!(this.endpoint && this.apiKey);
  }
}

export const azureOcrService = new AzureOcrService();
