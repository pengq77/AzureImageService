import { useState } from 'react';
import FileUpload from './components/FileUpload';
import ProgressTracker from './components/ProgressTracker';
import './App.css';

interface UploadState {
  jobId: string | null;
  status: 'idle' | 'uploading' | 'processing' | 'completed' | 'error';
  error: string | null;
}

function App() {
  const [uploadState, setUploadState] = useState<UploadState>({
    jobId: null,
    status: 'idle',
    error: null,
  });

  const handleUploadStart = () => {
    setUploadState({
      jobId: null,
      status: 'uploading',
      error: null,
    });
  };

  const handleUploadSuccess = (jobId: string) => {
    setUploadState({
      jobId,
      status: 'processing',
      error: null,
    });
  };

  const handleUploadError = (error: string) => {
    setUploadState({
      jobId: null,
      status: 'error',
      error,
    });
  };

  const handleComplete = () => {
    setUploadState((prev) => ({
      ...prev,
      status: 'completed',
    }));
  };

  const handleReset = () => {
    setUploadState({
      jobId: null,
      status: 'idle',
      error: null,
    });
  };

  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <h1>PDF OCR to HTML Converter</h1>
          <p>Upload a PDF file to extract text and images using OCR</p>
        </header>

        <main className="main">
          {uploadState.status === 'idle' && (
            <FileUpload
              onUploadStart={handleUploadStart}
              onUploadSuccess={handleUploadSuccess}
              onUploadError={handleUploadError}
            />
          )}

          {uploadState.status === 'uploading' && (
            <div className="loading">
              <div className="spinner"></div>
              <p>Uploading file...</p>
            </div>
          )}

          {uploadState.status === 'processing' && uploadState.jobId && (
            <ProgressTracker
              jobId={uploadState.jobId}
              onComplete={handleComplete}
              onError={handleUploadError}
            />
          )}

          {uploadState.status === 'completed' && uploadState.jobId && (
            <div className="result">
              <div className="success-icon">✓</div>
              <h2>Conversion Complete!</h2>
              <p>Your PDF has been successfully converted to HTML.</p>
              <div className="button-group">
                <a
                  href={`/api/result/${uploadState.jobId}`}
                  className="button button-primary"
                  download
                >
                  Download HTML
                </a>
                <a
                  href={`/api/result/${uploadState.jobId}/view`}
                  className="button button-secondary"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View HTML
                </a>
                <button
                  onClick={handleReset}
                  className="button button-outline"
                >
                  Convert Another File
                </button>
              </div>
            </div>
          )}

          {uploadState.status === 'error' && (
            <div className="error">
              <div className="error-icon">✗</div>
              <h2>Error</h2>
              <p>{uploadState.error || 'An unknown error occurred'}</p>
              <button
                onClick={handleReset}
                className="button button-outline"
              >
                Try Again
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
