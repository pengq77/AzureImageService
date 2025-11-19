import path from 'path';
import fs from 'fs/promises';
import sharp from 'sharp';
import pdfParse from 'pdf-parse';

// This service uses pdf-parse for text extraction and creates placeholder images
// For production use, consider using cloud services like Azure Document Intelligence

export class PdfService {
  async extractTextFromPdf(pdfPath: string): Promise<string[]> {
    try {
      const dataBuffer = await fs.readFile(pdfPath);
      const pdfData = await pdfParse(dataBuffer);
      
      // Split text by pages - pdf-parse gives us full text
      // For now, return as single page array
      // A more sophisticated approach would parse page breaks
      const pageCount = pdfData.numpages;
      const allText = pdfData.text;
      
      // Simple split by estimated page size
      const avgCharsPerPage = Math.ceil(allText.length / pageCount);
      const pages: string[] = [];
      
      for (let i = 0; i < pageCount; i++) {
        const start = i * avgCharsPerPage;
        const end = Math.min((i + 1) * avgCharsPerPage, allText.length);
        pages.push(allText.substring(start, end));
      }
      
      return pages.length > 0 ? pages : [allText];
    } catch (error) {
      console.error('Error extracting text from PDF:', error);
      throw error;
    }
  }

  async getPageCount(pdfPath: string): Promise<number> {
    try {
      const dataBuffer = await fs.readFile(pdfPath);
      const pdfData = await pdfParse(dataBuffer);
      return pdfData.numpages;
    } catch (error) {
      console.error('Error getting page count:', error);
      throw error;
    }
  }

  async convertPdfToImages(
    pdfPath: string,
    outputDir: string,
    onProgress?: (current: number, total: number) => void
  ): Promise<string[]> {
    try {
      const pageCount = await this.getPageCount(pdfPath);
      const imagePaths: string[] = [];

      await fs.mkdir(outputDir, { recursive: true });

      // Create placeholder images for each page
      // In a production environment, you'd want to use a proper PDF renderer
      // or a cloud service like Azure Document Intelligence
      for (let i = 1; i <= pageCount; i++) {
        const outputPath = path.join(outputDir, `page-${i}.png`);
        
        // Create a white placeholder image
        await sharp({
          create: {
            width: 1200,
            height: 1600,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 }
          }
        })
        .png()
        .toFile(outputPath);

        imagePaths.push(outputPath);

        if (onProgress) {
          onProgress(i, pageCount);
        }
      }

      return imagePaths;
    } catch (error) {
      console.error('Error converting PDF to images:', error);
      throw error;
    }
  }

  async extractImagesFromPage(pdfPath: string, pageNumber: number): Promise<string[]> {
    console.warn(`extractImagesFromPage is not implemented for ${pdfPath} page ${pageNumber}`);
    // In production, consider using a cloud service for image extraction
    return [];
  }
}

export const pdfService = new PdfService();
