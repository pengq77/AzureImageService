import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { ocrQueue } from '../queue/ocr.queue';
import { storageService } from '../services/storage.service';
import fs from 'fs/promises';

const router = Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: config.storage.uploadDir,
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: config.upload.maxFileSize,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

// Upload endpoint
router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
  try {
    console.log('=== Upload request received ===');
    console.log('Headers:', req.headers);
    console.log('File:', req.file);
    
    if (!req.file) {
      console.log('ERROR: No file uploaded');
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const jobId = uuidv4();
    const { originalname, path: filePath } = req.file;

    console.log(`Creating job ${jobId} for file: ${originalname}`);

    // Add job to queue
    await ocrQueue.add('process-pdf', {
      jobId,
      filename: originalname,
      filePath,
    }, {
      jobId,
    });

    console.log(`Job ${jobId} added to queue successfully`);

    res.json({
      success: true,
      jobId,
      message: 'File uploaded successfully. Processing started.',
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      error: 'Failed to upload file',
      message: (error as Error).message,
    });
  }
});

// Get job status
router.get('/status/:jobId', async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const job = await ocrQueue.getJob(jobId);

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const state = await job.getState();
    const progress = job.progress;

    res.json({
      jobId,
      state,
      progress,
      result: job.returnvalue,
    });
  } catch (error) {
    console.error('Status error:', error);
    res.status(500).json({
      error: 'Failed to get job status',
      message: (error as Error).message,
    });
  }
});

// Download result
router.get('/result/:jobId', async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const job = await ocrQueue.getJob(jobId);

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const state = await job.getState();

    if (state !== 'completed') {
      return res.status(400).json({
        error: 'Job not completed yet',
        state,
      });
    }

    const htmlPath = path.join(config.storage.outputDir, `${jobId}.html`);

    // Check if file exists
    try {
      await fs.access(htmlPath);
    } catch {
      return res.status(404).json({ error: 'Result file not found' });
    }

    res.download(htmlPath, `result-${jobId}.html`);
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({
      error: 'Failed to download result',
      message: (error as Error).message,
    });
  }
});

// Get result as JSON
router.get('/result/:jobId/view', async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const htmlPath = path.join(config.storage.outputDir, `${jobId}.html`);

    // Check if file exists
    try {
      await fs.access(htmlPath);
    } catch {
      return res.status(404).json({ error: 'Result file not found' });
    }

    const html = await fs.readFile(htmlPath, 'utf-8');
    res.send(html);
  } catch (error) {
    console.error('View error:', error);
    res.status(500).json({
      error: 'Failed to view result',
      message: (error as Error).message,
    });
  }
});

export default router;
