export interface OcrJob {
  id: string;
  filename: string;
  filePath: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  totalPages?: number;
  currentPage?: number;
  resultPath?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProcessingProgress {
  jobId: string;
  progress: number;
  currentPage: number;
  totalPages: number;
  status: string;
  message?: string;
}

export interface OcrResult {
  text: string;
  confidence?: number;
}

export interface PageContent {
  pageNumber: number;
  text: string;
  images: Array<{
    data: string; // base64
    width: number;
    height: number;
  }>;
}
