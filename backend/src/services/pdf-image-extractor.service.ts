import { PDFDocument } from 'pdf-lib';
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export class PdfImageExtractorService {
  async extractImagesFromPages(
    pdfPath: string,
    outputDir: string,
    maxPages: number = 5
  ): Promise<string[]> {
    try {
      console.log(`Extracting images from PDF (max ${maxPages} pages)...`);
      
      await fs.mkdir(outputDir, { recursive: true });
      
      const pdfBytes = await fs.readFile(pdfPath);
      const uint8Array = new Uint8Array(pdfBytes);
      const loadingTask = pdfjsLib.getDocument({ data: uint8Array });
      const pdfDocument = await loadingTask.promise;
      
      const totalPages = pdfDocument.numPages;
      const pagesToProcess = Math.min(maxPages, totalPages);
      
      const imagePaths: string[] = [];
      
      for (let i = 1; i <= pagesToProcess; i++) {
        console.log(`Rendering page ${i} to image...`);
        
        const page = await pdfDocument.getPage(i);
        const viewport = page.getViewport({ scale: 2.0 }); // 2x scale for better quality
        
        // Render page to canvas
        const canvas = {
          width: viewport.width,
          height: viewport.height,
          data: new Uint8ClampedArray(viewport.width * viewport.height * 4)
        };
        
        // Initialize canvas with white background
        for (let i = 0; i < canvas.data.length; i += 4) {
          canvas.data[i] = 255;     // R
          canvas.data[i + 1] = 255; // G
          canvas.data[i + 2] = 255; // B
          canvas.data[i + 3] = 255; // A
        }
        
        const transform = [1, 0, 0, 1, 0, 0]; // Identity matrix
        
        const canvasContext = {
          canvas,
          fillStyle: '#FFFFFF',
          strokeStyle: '#000000',
          lineWidth: 1,
          lineCap: 'butt' as const,
          lineJoin: 'miter' as const,
          miterLimit: 10,
          globalAlpha: 1,
          globalCompositeOperation: 'source-over' as const,
          font: '10px sans-serif',
          textAlign: 'start' as const,
          textBaseline: 'alphabetic' as const,
          
          fillRect: (x: number, y: number, w: number, h: number) => {
            const rgba = parseColor(canvasContext.fillStyle);
            fillRect(canvas.data, canvas.width, canvas.height, x, y, w, h, rgba);
          },
          strokeRect: () => {},
          clearRect: (x: number, y: number, w: number, h: number) => {
            fillRect(canvas.data, canvas.width, canvas.height, x, y, w, h, [255, 255, 255, 255]);
          },
          beginPath: () => {},
          closePath: () => {},
          moveTo: () => {},
          lineTo: () => {},
          quadraticCurveTo: () => {},
          bezierCurveTo: () => {},
          arc: () => {},
          arcTo: () => {},
          ellipse: () => {},
          rect: () => {},
          fill: () => {},
          stroke: () => {},
          clip: () => {},
          isPointInPath: () => false,
          isPointInStroke: () => false,
          fillText: () => {},
          strokeText: () => {},
          measureText: (text: string) => ({ width: text.length * 6 }),
          drawImage: () => {},
          createImageData: (w: number, h: number) => ({
            width: w,
            height: h,
            data: new Uint8ClampedArray(w * h * 4)
          }),
          getImageData: (x: number, y: number, w: number, h: number) => {
            const rectWidth = Math.max(0, Math.floor(w));
            const rectHeight = Math.max(0, Math.floor(h));
            const data = new Uint8ClampedArray(rectWidth * rectHeight * 4);

            for (let row = 0; row < rectHeight; row++) {
              for (let col = 0; col < rectWidth; col++) {
                const srcX = Math.min(canvas.width - 1, Math.max(0, Math.floor(x + col)));
                const srcY = Math.min(canvas.height - 1, Math.max(0, Math.floor(y + row)));
                const srcIdx = (srcY * canvas.width + srcX) * 4;
                const destIdx = (row * rectWidth + col) * 4;

                data[destIdx] = canvas.data[srcIdx];
                data[destIdx + 1] = canvas.data[srcIdx + 1];
                data[destIdx + 2] = canvas.data[srcIdx + 2];
                data[destIdx + 3] = canvas.data[srcIdx + 3];
              }
            }

            return {
              width: rectWidth,
              height: rectHeight,
              data,
            };
          },
          putImageData: () => {},
          createLinearGradient: () => ({ addColorStop: () => {} }),
          createRadialGradient: () => ({ addColorStop: () => {} }),
          createPattern: () => null,
          save: () => {},
          restore: () => {},
          scale: (x: number, y: number) => {
            transform[0] *= x;
            transform[3] *= y;
          },
          rotate: () => {},
          translate: (x: number, y: number) => {
            transform[4] += x;
            transform[5] += y;
          },
          transform: () => {},
          setTransform: (a?: number, b?: number, c?: number, d?: number, e?: number, f?: number) => {
            if (a !== undefined) transform[0] = a;
            if (b !== undefined) transform[1] = b;
            if (c !== undefined) transform[2] = c;
            if (d !== undefined) transform[3] = d;
            if (e !== undefined) transform[4] = e;
            if (f !== undefined) transform[5] = f;
          },
          getTransform: () => ({
            a: transform[0],
            b: transform[1],
            c: transform[2],
            d: transform[3],
            e: transform[4],
            f: transform[5],
            inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
            multiply: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
          }),
          resetTransform: () => {
            transform[0] = 1; transform[1] = 0;
            transform[2] = 0; transform[3] = 1;
            transform[4] = 0; transform[5] = 0;
          },
          setLineDash: () => {},
          getLineDash: () => [],
          lineDashOffset: 0,
          shadowBlur: 0,
          shadowColor: 'transparent',
          shadowOffsetX: 0,
          shadowOffsetY: 0
        };
        
        await page.render({ canvasContext: canvasContext as any, viewport }).promise;
        
        // Convert to PNG using sharp
        const outputPath = path.join(outputDir, `page-${i}.png`);
        await sharp(Buffer.from(canvas.data.buffer), {
          raw: {
            width: canvas.width,
            height: canvas.height,
            channels: 4
          }
        })
        .png()
        .toFile(outputPath);
        
        imagePaths.push(outputPath);
        console.log(`Created image for page ${i}: ${outputPath}`);
      }
      
      return imagePaths;
    } catch (error) {
      console.error('Error extracting images from PDF:', error);
      throw error;
    }
  }

  // Alternative: Extract actual embedded images from PDF
  async extractEmbeddedImages(
    pdfPath: string,
    outputDir: string,
    maxPages: number = 5
  ): Promise<string[][]> {
    try {
      console.log('Extracting embedded images from PDF...');
      
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const totalPages = pdfDoc.getPageCount();
      const pagesToProcess = Math.min(maxPages, totalPages);
      
      await fs.mkdir(outputDir, { recursive: true });
      
      const pageImages: string[][] = [];
      
      for (let i = 0; i < pagesToProcess; i++) {
        const images: string[] = [];
        
        // Note: pdf-lib doesn't directly support image extraction
        // For production, consider using:
        // 1. pdfjs-dist with canvas to render and extract
        // 2. Azure Document Intelligence Layout model
        // 3. Commercial libraries like PDFtron
        
        pageImages.push(images);
      }
      
      return pageImages;
    } catch (error) {
      console.error('Error extracting embedded images:', error);
      throw error;
    }
  }
}

// Helper function to parse color strings
function parseColor(color: string): [number, number, number, number] {
  if (color.startsWith('#')) {
    const hex = color.slice(1);
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        255
      ];
    }
  }
  if (color.startsWith('rgb')) {
    const match = color.match(/\d+/g);
    if (match && match.length >= 3) {
      return [
        parseInt(match[0]),
        parseInt(match[1]),
        parseInt(match[2]),
        match.length > 3 ? parseInt(match[3]) : 255
      ];
    }
  }
  // Default to white
  return [255, 255, 255, 255];
}

// Helper function to fill a rectangle in the canvas data
function fillRect(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  w: number,
  h: number,
  rgba: [number, number, number, number]
) {
  const [r, g, b, a] = rgba;
  const x1 = Math.max(0, Math.floor(x));
  const y1 = Math.max(0, Math.floor(y));
  const x2 = Math.min(width, Math.ceil(x + w));
  const y2 = Math.min(height, Math.ceil(y + h));
  
  for (let py = y1; py < y2; py++) {
    for (let px = x1; px < x2; px++) {
      const idx = (py * width + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }
}

export const pdfImageExtractorService = new PdfImageExtractorService();
