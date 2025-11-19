import { Worker, Job } from 'bullmq';
import { config } from '../config';
import { pdfService } from '../services/pdf.service';
import { azureOcrService } from '../services/azure-ocr.service';
import { ocrService } from '../services/ocr.service';
import { htmlConverterService } from '../services/html-converter.service';
import { storageService } from '../services/storage.service';
import { FigureImageMap } from '../types';
import { Server } from 'socket.io';

interface OcrJobData {
  jobId: string;
  filename: string;
  filePath: string;
}

export class OcrProcessor {
  private worker: Worker;
  private io: Server;

  constructor(io: Server) {
    this.io = io;
    this.worker = new Worker(
      'pdf-ocr',
      async (job: Job<OcrJobData>) => {
        return await this.processOcrJob(job);
      },
      {
        connection: {
          host: config.redis.host,
          port: config.redis.port,
        },
        concurrency: 2, // Process 2 jobs at a time
      }
    );

    this.worker.on('completed', (job) => {
      console.log(`Job ${job.id} completed successfully`);
    });

    this.worker.on('failed', (job, err) => {
      console.error(`Job ${job?.id} failed:`, err);
    });
  }

  private emitProgress(jobId: string, progress: number, message: string, currentPage?: number, totalPages?: number) {
    this.io.to(jobId).emit('progress', {
      jobId,
      progress,
      message,
      currentPage,
      totalPages,
    });
  }

  private async processOcrJob(job: Job<OcrJobData>) {
    const { jobId, filename, filePath } = job.data;

    try {
      this.emitProgress(jobId, 5, 'Starting PDF processing...');

      // Get page count
      this.emitProgress(jobId, 10, 'Analyzing PDF...');
      const pageCount = await pdfService.getPageCount(filePath);
      console.log(`PDF has ${pageCount} pages`);

      // Check if Azure OCR is configured
      const useAzureOcr = await azureOcrService.isConfigured();
      console.log(`Using Azure OCR: ${useAzureOcr}`);

      let ocrResults;
      let imagePaths: string[] = [];
      let figureImageMap: FigureImageMap = {};
      
      if (useAzureOcr) {
        // Use Azure Document Intelligence Layout model for OCR and images (first 5 pages)
        console.log('Starting Azure Document Intelligence Layout analysis...');
        this.emitProgress(jobId, 20, 'Processing with Azure Document Intelligence Layout...');
        const tempDir = await storageService.createTempDir(jobId);
        const result = await azureOcrService.analyzePdfWithLayout(filePath, tempDir, 5);
        ocrResults = result.ocrResults;
        imagePaths = result.imagePaths;
        figureImageMap = result.figureImageMap;
        console.log(`Azure Layout returned ${ocrResults.length} results and ${imagePaths.length} images`);
        
        // Pad with empty results if less than total pages
        while (ocrResults.length < pageCount) {
          ocrResults.push({ text: '', confidence: 0 });
        }
      } else {
        // Fall back to pdf-parse for text extraction
        console.log('Using PDF text extraction fallback...');
        this.emitProgress(jobId, 20, 'Extracting text from PDF...');
        const pageTexts = await pdfService.extractTextFromPdf(filePath);
        console.log(`PDF text extraction returned ${pageTexts.length} pages`);
        
        // Convert to OCR result format
        ocrResults = pageTexts.map(text => ({
          text,
          confidence: text.length > 0 ? 95 : 0,
        }));
      }

      console.log(`Total OCR results: ${ocrResults.length}, First result length: ${ocrResults[0]?.text?.length || 0}`);
      
      // Log each result for debugging
      ocrResults.forEach((result, index) => {
        console.log(`OCR Result ${index + 1}: ${result.text.length} chars, confidence: ${result.confidence?.toFixed(2) || 0}%`);
        if (result.text.length > 0) {
          console.log(`First 100 chars: ${result.text.substring(0, 100)}`);
        }
      });

      // Convert to HTML
      this.emitProgress(jobId, 85, 'Converting to HTML...');
      const html = await htmlConverterService.convertToHtml(
        [], // Empty pageTexts - we're using OCR results
        ocrResults,
        imagePaths, // Pass the extracted image paths
        figureImageMap,
        filename
      );
      
      console.log(`Generated HTML length: ${html.length} bytes`);

      // Save HTML
      this.emitProgress(jobId, 95, 'Saving HTML file...');
      const htmlPath = await storageService.saveHtml(html, jobId);

      // Complete
      this.emitProgress(jobId, 100, 'Completed!');

      return {
        success: true,
        htmlPath,
        pageCount,
        method: useAzureOcr ? 'Azure Document Intelligence' : 'PDF Text Extraction',
      };
    } catch (error) {
      console.error(`Error processing job ${jobId}:`, error);
      this.emitProgress(jobId, 0, `Error: ${(error as Error).message}`);
      throw error;
    }
  }

  async close() {
    await this.worker.close();
    await ocrService.terminate();
  }
}
