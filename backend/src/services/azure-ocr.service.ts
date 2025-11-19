import createDocumentIntelligenceClient, {
  type AnalyzeDocumentFromStreamQueryParamProperties,
  type AnalyzeDocumentFromStreamLogicalResponse,
  type AnalyzeResultOutput,
  type DocumentIntelligenceClient,
  type AnalyzeOperationOutput,
  getLongRunningPoller,
  isUnexpected,
} from '@azure-rest/ai-document-intelligence';
import { AzureKeyCredential } from '@azure/core-auth';
import fs from 'fs/promises';
import { OcrResult, FigureImageMap } from '../types';
import { PDFDocument } from 'pdf-lib';
import path from 'path';

type AnalyzeQueryParams = AnalyzeDocumentFromStreamQueryParamProperties & Record<string, unknown>;

export class AzureOcrService {
  private client: DocumentIntelligenceClient | null = null;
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

  private getClient(): DocumentIntelligenceClient {
    this.initialize();
    
    if (!this.client) {
      if (!this.endpoint || !this.apiKey) {
        throw new Error(
          'Azure Document Intelligence credentials not configured. ' +
          'Please set AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT and AZURE_DOCUMENT_INTELLIGENCE_KEY environment variables.'
        );
      }
      this.client = createDocumentIntelligenceClient(
        this.endpoint,
        new AzureKeyCredential(this.apiKey)
      );
    }
    return this.client;
  }

  private async analyzeDocument(
    modelId: string,
    documentBytes: Uint8Array,
    queryParameters?: AnalyzeQueryParams
  ): Promise<AnalyzeResultOutput | undefined> {
    const client = this.getClient();
    const initialResponse = await client
      .path('/documentModels/{modelId}:analyze', modelId)
      .post({
        contentType: 'application/pdf',
        body: documentBytes,
        queryParameters,
      });

    if (isUnexpected(initialResponse)) {
      const message = initialResponse.body?.error?.message ?? 'Unknown error';
      throw new Error(`Azure analysis request failed: ${message}`);
    }

    const poller = getLongRunningPoller<AnalyzeDocumentFromStreamLogicalResponse>(
      client,
      initialResponse
    );
    const finalResponse = await poller.pollUntilDone();

    if (isUnexpected(finalResponse)) {
      const message = finalResponse.body?.error?.message ?? 'Unknown error';
      throw new Error(`Azure analysis failed while polling: ${message}`);
    }

    const analyzeResponse = finalResponse as AnalyzeDocumentFromStreamLogicalResponse & {
      body?: AnalyzeOperationOutput;
    };

    const analyzeResult = analyzeResponse.body?.analyzeResult;

    if (!analyzeResult) {
      console.warn('Azure analysis completed without an analyzeResult payload.');
    }

    return analyzeResult;
  }

  async analyzePdf(pdfPath: string, maxPages: number = 5): Promise<OcrResult[]> {
    this.initialize();
    
    try {
      console.log(`Analyzing PDF with Azure Document Intelligence (max ${maxPages} pages)...`);
      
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
      const analyzeResult = await this.analyzeDocument('prebuilt-read', extractedPdfBytes);
      console.log('Azure analysis completed');

      if (!analyzeResult?.pages) {
        console.log('No pages returned from Azure');
        return [];
      }

      console.log(`Azure returned ${analyzeResult.pages.length} pages`);

      // Process only the first N pages
      const pagesToProcess = Math.min(analyzeResult.pages.length, maxPages);
      const ocrResults: OcrResult[] = [];

      for (let i = 0; i < pagesToProcess; i++) {
        const page = analyzeResult.pages[i];
        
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
          }
        }

        if (page.words) {
          for (const word of page.words) {
            totalConfidence += word.confidence ?? 0;
            wordCount++;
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

      if (analyzeResult.pages.length > maxPages) {
        console.log(
          `Note: PDF has ${analyzeResult.pages.length} pages, but only processed first ${maxPages} pages`
        );
      }

      return ocrResults;
    } catch (error) {
      console.error('Error analyzing PDF with Azure:', error);
      throw error;
    }
  }

  async analyzePdfWithLayout(
    pdfPath: string,
    outputDir: string,
    maxPages: number = 5
  ): Promise<{ ocrResults: OcrResult[]; imagePaths: string[]; figureImageMap: FigureImageMap }> {
    this.initialize();
    
    try {
      console.log(`Analyzing PDF with Azure Document Intelligence Layout model (max ${maxPages} pages)...`);
      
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
      const analyzeResult = await this.analyzeDocument('prebuilt-layout', extractedPdfBytes, {
        output: ['figures'],
      });
      console.log('Azure analysis completed');

      if (!analyzeResult?.pages) {
        console.log('No pages returned from Azure');
        return { ocrResults: [], imagePaths: [], figureImageMap: {} };
      }

      console.log(`Azure returned ${analyzeResult.pages.length} pages`);

      // Ensure output directory exists
      await fs.mkdir(outputDir, { recursive: true });

      // Process pages and extract text
      const pagesToProcess = Math.min(analyzeResult.pages.length, maxPages);
      const ocrResults: OcrResult[] = [];
      const imagePaths: string[] = [];

      for (let i = 0; i < pagesToProcess; i++) {
        const page = analyzeResult.pages[i];
        
        console.log(`Processing page ${i + 1}, lines count:`, page.lines?.length || 0);
        
        // Extract all text from the page
        let pageText = '';
        let totalConfidence = 0;
        let wordCount = 0;

        if (page.lines) {
          console.log(`Page ${i + 1} has ${page.lines.length} lines`);
          for (const line of page.lines) {
            pageText += line.content + '\n';
          }
        }

        if (page.words) {
          for (const word of page.words) {
            totalConfidence += word.confidence ?? 0;
            wordCount++;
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
            const page = analyzeResult.pages[i];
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

      const figureImageMap = await this.extractFigureImages(analyzeResult, imagePaths, outputDir);

      if (analyzeResult.pages.length > maxPages) {
        console.log(
          `Note: PDF has ${analyzeResult.pages.length} pages, but only processed first ${maxPages} pages`
        );
      }

      return { ocrResults, imagePaths, figureImageMap };
    } catch (error) {
      console.error('Error analyzing PDF with Azure:', error);
      throw error;
    }
  }

  private async extractFigureImages(
    result: AnalyzeResultOutput,
    pageImagePaths: string[],
    outputDir: string
  ): Promise<FigureImageMap> {
    const figures = Array.isArray(result?.figures) ? result.figures : [];

    if (!figures.length) {
      console.log('Azure layout result did not include any figures.');
      return {};
    }

    console.log(`Extracting ${figures.length} figures reported by Azure...`);
    const figureImageMap: FigureImageMap = {};
    const sharp = (await import('sharp')).default;

    for (let i = 0; i < figures.length; i++) {
      const figure = figures[i];
      const boundingRegions = Array.isArray(figure?.boundingRegions) ? figure.boundingRegions : [];

      if (!boundingRegions.length) {
        continue;
      }

      for (let regionIndex = 0; regionIndex < boundingRegions.length; regionIndex++) {
        const region = boundingRegions[regionIndex];
        const pageNumber = region?.pageNumber ?? 1;
        const pageImagePath = pageImagePaths[pageNumber - 1];
        const polygon: number[] = Array.isArray(region?.polygon) ? region.polygon : [];

        if (!pageImagePath) {
          console.warn(`No rendered image found for page ${pageNumber}, skipping figure extraction.`);
          continue;
        }

        if (polygon.length < 8) {
          console.warn(`Figure bounding region missing polygon coordinates for page ${pageNumber}.`);
          continue;
        }

        const page = result.pages.find((p) => p.pageNumber === pageNumber);
        const pageWidth = page?.width || 8.5; // inches
        const pageHeight = page?.height || 11; // inches

        try {
          const metadata = await sharp(pageImagePath).metadata();
          if (!metadata.width || !metadata.height) {
            console.warn(`Unable to read metadata for page image ${pageImagePath}`);
            continue;
          }

          const xs: number[] = [];
          const ys: number[] = [];
          for (let p = 0; p < polygon.length; p += 2) {
            xs.push(polygon[p]);
            ys.push(polygon[p + 1]);
          }

          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);

          const widthRatio = metadata.width / pageWidth;
          const heightRatio = metadata.height / pageHeight;

          const left = Math.max(0, Math.floor(minX * widthRatio));
          const top = Math.max(0, Math.floor(minY * heightRatio));
          const width = Math.min(
            metadata.width - left,
            Math.max(1, Math.ceil((maxX - minX) * widthRatio))
          );
          const height = Math.min(
            metadata.height - top,
            Math.max(1, Math.ceil((maxY - minY) * heightRatio))
          );

          const figurePath = path.join(
            outputDir,
            `page-${pageNumber}-figure-${i + 1}-${regionIndex + 1}.png`
          );

          await sharp(pageImagePath)
            .extract({ left, top, width, height })
            .png()
            .toFile(figurePath);

          if (!figureImageMap[pageNumber]) {
            figureImageMap[pageNumber] = [];
          }

          figureImageMap[pageNumber].push({
            pageNumber,
            imagePath: figurePath,
            caption: figure?.caption?.content,
          });

          console.log(`Saved figure image for page ${pageNumber}: ${figurePath}`);
        } catch (error) {
          console.error(`Failed to extract figure image for page ${pageNumber}:`, error);
        }
      }
    }

    return figureImageMap;
  }

  async isConfigured(): Promise<boolean> {
    this.initialize();
    return !!(this.endpoint && this.apiKey);
  }
}

export const azureOcrService = new AzureOcrService();
