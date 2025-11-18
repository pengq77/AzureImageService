import http from 'http';
import { Server } from 'socket.io';
import { app } from './app';
import { config } from './config';
import { OcrProcessor } from './workers/ocr.processor';

console.log('Starting server...');
console.log('Configuration:', {
  port: config.port,
  redis: `${config.redis.host}:${config.redis.port}`,
  frontendUrl: config.frontendUrl,
});

const server = http.createServer(app);

// Initialize Socket.io
const io = new Server(server, {
  cors: {
    origin: config.frontendUrl,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('subscribe', (jobId: string) => {
    console.log(`Client ${socket.id} subscribed to job ${jobId}`);
    socket.join(jobId);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Initialize OCR processor
console.log('Initializing OCR processor...');
const ocrProcessor = new OcrProcessor(io);
console.log('OCR processor initialized successfully');

// Start server
server.listen(config.port, () => {
  console.log(`✓ Server running on port ${config.port}`);
  console.log(`✓ Frontend URL: ${config.frontendUrl}`);
  console.log(`✓ Redis: ${config.redis.host}:${config.redis.port}`);
  console.log(`✓ Ready to accept connections!`);
});

// Handle server errors
server.on('error', (error: any) => {
  console.error('Server error:', error);
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use!`);
  }
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  await ocrProcessor.close();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  await ocrProcessor.close();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});
