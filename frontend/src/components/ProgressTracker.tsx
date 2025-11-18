import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import './ProgressTracker.css';

interface ProgressTrackerProps {
  jobId: string;
  onComplete: () => void;
  onError: (error: string) => void;
}

interface ProgressData {
  jobId: string;
  progress: number;
  message: string;
  currentPage?: number;
  totalPages?: number;
}

function ProgressTracker({ jobId, onComplete, onError }: ProgressTrackerProps) {
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('Initializing...');
  const [currentPage, setCurrentPage] = useState<number>();
  const [totalPages, setTotalPages] = useState<number>();

  useEffect(() => {
    // Connect to backend through Vite proxy
    const socket: Socket = io({
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      console.log('Connected to server');
      socket.emit('subscribe', jobId);
    });

    socket.on('progress', (data: ProgressData) => {
      console.log('Progress update:', data);
      setProgress(data.progress);
      setMessage(data.message);

      if (data.currentPage !== undefined) {
        setCurrentPage(data.currentPage);
      }
      if (data.totalPages !== undefined) {
        setTotalPages(data.totalPages);
      }

      if (data.progress >= 100) {
        setTimeout(() => {
          onComplete();
        }, 1000);
      }

      if (data.message.startsWith('Error:')) {
        onError(data.message);
      }
    });

    socket.on('connect_error', (error) => {
      console.error('Connection error:', error);
      onError('Failed to connect to server');
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from server');
    });

    return () => {
      socket.disconnect();
    };
  }, [jobId, onComplete, onError]);

  return (
    <div className="progress-tracker">
      <div className="progress-container">
        <div className="progress-header">
          <h2>Processing PDF</h2>
          <p className="progress-percentage">{Math.round(progress)}%</p>
        </div>

        <div className="progress-bar-container">
          <div
            className="progress-bar"
            style={{ width: `${progress}%` }}
          ></div>
        </div>

        <p className="progress-message">{message}</p>

        {currentPage !== undefined && totalPages !== undefined && (
          <p className="progress-pages">
            Page {currentPage} of {totalPages}
          </p>
        )}

        <div className="progress-steps">
          <div className={`step ${progress >= 10 ? 'active' : ''}`}>
            <div className="step-icon">📤</div>
            <div className="step-label">Upload</div>
          </div>
          <div className={`step ${progress >= 25 ? 'active' : ''}`}>
            <div className="step-icon">🔄</div>
            <div className="step-label">Convert</div>
          </div>
          <div className={`step ${progress >= 55 ? 'active' : ''}`}>
            <div className="step-icon">🔍</div>
            <div className="step-label">OCR</div>
          </div>
          <div className={`step ${progress >= 90 ? 'active' : ''}`}>
            <div className="step-icon">📝</div>
            <div className="step-label">Generate HTML</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProgressTracker;
