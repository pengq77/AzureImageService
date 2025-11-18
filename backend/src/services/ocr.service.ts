import Tesseract, { createWorker } from 'tesseract.js';
import { OcrResult } from '../types';

export class OcrService {
  private worker: Tesseract.Worker | null = null;

  async initialize(): Promise<void> {
    if (this.worker) return;

    this.worker = await createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') {
          console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
        }
      },
    });
  }

  async recognizeImage(imagePath: string): Promise<OcrResult> {
    if (!this.worker) {
      await this.initialize();
    }

    if (!this.worker) {
      throw new Error('OCR worker failed to initialize');
    }

    const result = await this.worker.recognize(imagePath);

    return {
      text: result.data.text,
      confidence: result.data.confidence,
    };
  }

  async recognizeMultipleImages(
    imagePaths: string[],
    onProgress?: (current: number, total: number) => void
  ): Promise<OcrResult[]> {
    await this.initialize();

    const results: OcrResult[] = [];

    for (let i = 0; i < imagePaths.length; i++) {
      const result = await this.recognizeImage(imagePaths[i]);
      results.push(result);

      if (onProgress) {
        onProgress(i + 1, imagePaths.length);
      }
    }

    return results;
  }

  async terminate(): Promise<void> {
    if (this.worker) {
      await this.worker.terminate();
      this.worker = null;
    }
  }
}

export const ocrService = new OcrService();
