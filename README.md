# PDF OCR to HTML Converter

A web application that converts PDF files to HTML using OCR (Optical Character Recognition). Built with TypeScript, React, Express, and Tesseract.js.

## Features

- Upload large PDF files (up to 500MB)
- Extract text directly from PDF
- Perform OCR on PDF pages to extract text from images
- Convert extracted content to semantic HTML
- Real-time progress tracking with WebSockets
- Queue-based processing with BullMQ
- Clean, modern UI with drag-and-drop support

## Tech Stack

### Backend
- **Node.js** with **TypeScript**
- **Express** - Web framework
- **Tesseract.js** - OCR engine
- **pdfjs-dist** - PDF text extraction
- **pdf2pic** - PDF to image conversion
- **BullMQ** - Job queue with Redis
- **Socket.io** - Real-time progress updates

### Frontend
- **React** with **TypeScript**
- **Vite** - Build tool
- **Socket.io Client** - Real-time updates
- **Axios** - HTTP client

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v18 or higher)
- **npm** (v9 or higher)
- **Redis** (v6 or higher)
- **GraphicsMagick** or **ImageMagick** (required by pdf2pic)

### Installing Redis

**Windows:**
```bash
# Using Chocolatey
choco install redis-64

# Or download from: https://github.com/microsoftarchive/redis/releases
```

**macOS:**
```bash
brew install redis
brew services start redis
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt-get update
sudo apt-get install redis-server
sudo systemctl start redis
```

### Installing GraphicsMagick

**Windows:**
```bash
# Using Chocolatey
choco install graphicsmagick

# Or download from: http://www.graphicsmagick.org/download.html
```

**macOS:**
```bash
brew install graphicsmagick
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt-get install graphicsmagick
```

## Installation

1. **Clone the repository:**
```bash
cd AzureImageService
```

2. **Install dependencies:**
```bash
# Install root dependencies
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

3. **Configure environment variables:**

Create a `.env` file in the `backend` directory:
```bash
cd backend
cp .env.example .env
```

Edit `.env` with your settings:
```env
PORT=3001
REDIS_HOST=localhost
REDIS_PORT=6379
UPLOAD_DIR=./uploads
OUTPUT_DIR=./outputs
TEMP_DIR=./temp
MAX_FILE_SIZE=524288000
FRONTEND_URL=http://localhost:3000
```

4. **Ensure Redis is running:**
```bash
# Check if Redis is running
redis-cli ping
# Should return: PONG
```

## Usage

### Development Mode

You can run both frontend and backend simultaneously:

```bash
# From the root directory
npm run dev
```

Or run them separately:

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

The application will be available at:
- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:3001
- **Health Check:** http://localhost:3001/health

### Production Build

```bash
# Build backend
cd backend
npm run build
npm start

# Build frontend
cd frontend
npm run build
npm run preview
```

## How It Works

1. **Upload**: User uploads a PDF file through the web interface
2. **Queue**: File is saved and a processing job is added to the Redis queue
3. **Extract Text**: Text is extracted directly from the PDF using pdfjs-dist
4. **Convert to Images**: PDF pages are converted to PNG images using pdf2pic
5. **OCR Processing**: Tesseract.js performs OCR on each image to extract text
6. **HTML Generation**: Extracted text and images are combined into semantic HTML
7. **Download**: User can download or view the generated HTML file

## API Endpoints

### Upload PDF
```
POST /api/upload
Content-Type: multipart/form-data

Body: { file: <pdf-file> }

Response: {
  success: true,
  jobId: "uuid",
  message: "File uploaded successfully. Processing started."
}
```

### Check Job Status
```
GET /api/status/:jobId

Response: {
  jobId: "uuid",
  state: "completed" | "processing" | "failed",
  progress: 100,
  result: { ... }
}
```

### Download Result
```
GET /api/result/:jobId

Downloads the generated HTML file
```

### View Result
```
GET /api/result/:jobId/view

Returns the HTML content for viewing in browser
```

## WebSocket Events

### Client → Server
- `subscribe` - Subscribe to job updates with jobId

### Server → Client
- `progress` - Progress updates with:
  ```javascript
  {
    jobId: string,
    progress: number,     // 0-100
    message: string,
    currentPage?: number,
    totalPages?: number
  }
  ```

## Project Structure

```
AzureImageService/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── index.ts           # Configuration
│   │   ├── services/
│   │   │   ├── pdf.service.ts     # PDF processing
│   │   │   ├── ocr.service.ts     # OCR with Tesseract
│   │   │   ├── html-converter.service.ts  # HTML generation
│   │   │   └── storage.service.ts # File storage
│   │   ├── workers/
│   │   │   └── ocr.processor.ts   # BullMQ worker
│   │   ├── queue/
│   │   │   └── ocr.queue.ts       # Queue configuration
│   │   ├── routes/
│   │   │   └── upload.routes.ts   # API routes
│   │   ├── types/
│   │   │   └── index.ts           # TypeScript types
│   │   ├── app.ts                 # Express app
│   │   └── server.ts              # Server entry point
│   ├── uploads/                   # Uploaded PDFs
│   ├── outputs/                   # Generated HTML
│   ├── temp/                      # Temporary files
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── FileUpload.tsx     # Upload component
│   │   │   └── ProgressTracker.tsx # Progress display
│   │   ├── App.tsx                # Main app
│   │   └── main.tsx               # Entry point
│   └── package.json
└── package.json
```

## Troubleshooting

### Redis Connection Error
```
Error: connect ECONNREFUSED 127.0.0.1:6379
```
**Solution:** Ensure Redis is running:
```bash
redis-cli ping
```

### GraphicsMagick Not Found
```
Error: Could not execute GraphicsMagick/ImageMagick
```
**Solution:** Install GraphicsMagick and ensure it's in your PATH.

### Large File Upload Fails
**Solution:** Increase the `MAX_FILE_SIZE` in `.env` and ensure your system has enough disk space.

### OCR is Slow
**Solution:**
- OCR processing is CPU-intensive and can take time for large PDFs
- Consider reducing the image resolution in `pdf.service.ts` (density parameter)
- For faster processing, consider cloud OCR services (Azure, Google, AWS)

## Future Enhancements

- [ ] Cloud storage support (Azure Blob, AWS S3)
- [ ] Cloud OCR services (Azure AI, Google Vision, AWS Textract)
- [ ] Database for job history and metadata
- [ ] User authentication and file management
- [ ] Batch processing support
- [ ] Docker containerization
- [ ] API rate limiting
- [ ] Result caching

## Migration to Cloud

The application is designed to be easily migrated to cloud services:

1. **Storage**: Replace `StorageService` to use Azure Blob Storage or AWS S3
2. **OCR**: Replace `OcrService` to use Azure AI Document Intelligence or Google Vision API
3. **Database**: Add PostgreSQL or MongoDB for job history
4. **Queue**: Use managed Redis (Azure Cache, AWS ElastiCache)
5. **Deployment**: Deploy to Azure Container Apps, AWS ECS, or Kubernetes

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.