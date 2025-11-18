import fs from 'fs/promises';
import path from 'path';
import { config } from '../config';

export class StorageService {
  async saveFile(buffer: Buffer, filename: string, directory: string): Promise<string> {
    const filePath = path.join(directory, filename);
    await fs.writeFile(filePath, buffer);
    return filePath;
  }

  async readFile(filePath: string): Promise<Buffer> {
    return await fs.readFile(filePath);
  }

  async deleteFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      console.error(`Failed to delete file ${filePath}:`, error);
    }
  }

  async deleteDirectory(dirPath: string): Promise<void> {
    try {
      await fs.rm(dirPath, { recursive: true, force: true });
    } catch (error) {
      console.error(`Failed to delete directory ${dirPath}:`, error);
    }
  }

  async saveHtml(html: string, jobId: string): Promise<string> {
    const filename = `${jobId}.html`;
    const filePath = path.join(config.storage.outputDir, filename);
    await fs.writeFile(filePath, html, 'utf-8');
    return filePath;
  }

  getUploadPath(filename: string): string {
    return path.join(config.storage.uploadDir, filename);
  }

  getTempPath(jobId: string): string {
    return path.join(config.storage.tempDir, jobId);
  }

  async createTempDir(jobId: string): Promise<string> {
    const tempDir = this.getTempPath(jobId);
    await fs.mkdir(tempDir, { recursive: true });
    return tempDir;
  }
}

export const storageService = new StorageService();
