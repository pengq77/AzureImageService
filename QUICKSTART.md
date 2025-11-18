# Quick Start Guide

Get the PDF OCR application running in 5 minutes!

## Prerequisites Check

Before starting, verify you have these installed:

```powershell
# Check Node.js (need v18+)
node --version

# Check npm (need v9+)
npm --version
```

**Redis Installation (Windows):**

Redis is required for the job queue system. Choose ONE of these options:

**Option 1: Docker (Recommended - Easiest)**
```powershell
# Start Redis in a container
docker run -d -p 6379:6379 --name redis redis

# Verify it's running
docker ps
```

**Option 2: WSL (Windows Subsystem for Linux)**
```powershell
# In PowerShell, start WSL
wsl

# Inside WSL, install and start Redis
sudo apt update
sudo apt install redis-server
redis-server
```

**Option 3: Chocolatey (Must run PowerShell as Administrator)**
```powershell
# Run PowerShell as Administrator first!
choco install redis-64 -y

# Then start Redis (path varies, may need to add to PATH)
redis-server
```

**Verify Redis is running:**
```powershell
# If you have redis-cli in PATH
redis-cli ping
# Should return: PONG

# OR test with telnet
Test-NetConnection localhost -Port 6379
```

## Installation Steps

### 1. Install Dependencies

```powershell
# From the root directory, install all workspace dependencies
npm install
```

This will install dependencies for the root, backend, and frontend using npm workspaces.

### 2. Start Redis

**If using Docker:**
```powershell
docker run -d -p 6379:6379 --name redis redis
```

**If using WSL:**
```powershell
wsl
# Then in WSL: redis-server
```

**Verify Redis is running:**
```powershell
Test-NetConnection localhost -Port 6379
# Should show TcpTestSucceeded : True
```

### 3. Start the Application

From the root directory:

```bash
npm run dev
```

This will start both the backend and frontend simultaneously.

Alternatively, start them in separate terminals:

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

### 4. Open the Application

Open your browser and navigate to:
- **http://localhost:3000**

You should see the PDF upload interface!

## Test It Out

1. Click or drag-and-drop a PDF file (any PDF works, even a simple one-page PDF)
2. Click "Upload and Process"
3. Watch the real-time progress as your PDF is processed
4. Download or view the generated HTML

## What's Happening Behind the Scenes?

1. **Upload** (5%) - File is uploaded to the server
2. **Convert** (10-55%) - PDF pages are converted to images
3. **OCR** (55-85%) - Tesseract.js extracts text from each image
4. **Generate HTML** (85-100%) - Creates a formatted HTML document

## Common Issues

### Port Already in Use

If port 3000 or 3001 is in use:

**Backend (port 3001):**
- Edit `backend/.env` and change `PORT=3001` to another port like `PORT=3002`

**Frontend (port 3000):**
- Edit `frontend/vite.config.ts` and change the server port

### Redis Not Running

```bash
Error: connect ECONNREFUSED 127.0.0.1:6379
```

Start Redis:
```bash
# Windows
# Start Redis service from Services app
# Or run: redis-server

# macOS
brew services start redis

# Linux
sudo systemctl start redis
```

### GraphicsMagick Not Found

Install GraphicsMagick:
```bash
# Windows
choco install graphicsmagick

# macOS
brew install graphicsmagick

# Linux
sudo apt-get install graphicsmagick
```

## Next Steps

- Read the full [README.md](README.md) for detailed documentation
- Explore the API endpoints at http://localhost:3001/health
- Check out the code structure in [README.md#project-structure](README.md#project-structure)
- Consider migrating to cloud services (see [README.md#migration-to-cloud](README.md#migration-to-cloud))

## Development Tips

- **Backend logs**: Check the terminal running `npm run dev` in the backend folder
- **Frontend hot reload**: Changes to React components auto-refresh
- **Job monitoring**: Watch the BullMQ jobs in Redis using Redis CLI or a Redis GUI
- **File locations**:
  - Uploads: `backend/uploads/`
  - Generated HTML: `backend/outputs/`
  - Temp files: `backend/temp/`

Happy coding!
