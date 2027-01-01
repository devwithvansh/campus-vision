# CAMPUS VISION — Centralized ANPR Camera Live Monitoring System

Enterprise-grade, locally deployable, 100% offline-capable web application for centralized live monitoring of campus ANPR/IP cameras.

## Architecture

```
ANPR / IP Camera (RTSP / ONVIF)
        ↓
MediaMTX Streaming Gateway (TCP/UDP, WebRTC WHEP, Low-Latency HLS)
        ↓
React + TypeScript Web Client (WebRTC → HLS.js fallback)
```

FastAPI manages camera configuration, encrypted credential storage (Fernet AES-128-CBC + HMAC-SHA256 with external key file), ONVIF/RTSP connection testing, health monitoring with exponential backoff, WebSocket status broadcasts, saved views, slideshows, and settings.

## Key Features

- **Live Monitoring Dashboard**: Asymmetric 8-view default layout, smart dynamic grid engine (1–64+ cameras & arbitrary counts), drag-and-drop tile swap, double-click expand, pin camera, digital zoom, context menu, borderless fullscreen.
- **Camera Management**: Table & card views, search & filters, quick/advanced Add Camera modal with real ONVIF/RTSP multi-stage connection testing, bulk IP/CSV import, encrypted credentials (never returned to browser after save).
- **Automatic Slideshow & Rotation**: Single, batch, sliding window, pinned camera, primary camera, random, and group rotation modes with floating progress bar & interval controls.
- **Custom Layout Builder**: Snap-to-grid row/column editor, drag cameras from palette, pin/remove tiles, split cells, undo/redo, gap selector, save to database.
- **Offline Portable Windows Deployment**: `Build-Offline-Package.bat` builds a standalone PyInstaller executable (`CampusVision-Server.exe`), compiled production frontend with locally bundled Inter & JetBrains Mono fonts, MediaMTX configuration, and Windows launcher scripts (`Start-CampusVision.bat`, `Stop-CampusVision.bat`, `Restart-CampusVision.bat`, `Verify-Installation.bat`, `Backup-Configuration.bat`, `Restore-Configuration.bat`).
- **Demo Mode**: Isolated simulated test mode (1–64 cameras) for testing layouts and slideshows without physical hardware.

## Development Quick Start

### 1. Backend
```powershell
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8080 --reload
```

### 2. Frontend
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

### 3. Production Build (Served by FastAPI on Port 8080)
```powershell
cd frontend
npm.cmd run build
cd ..
.\Start-CampusVision.bat
```

### 4. Offline Portable ZIP Package
Double-click `Build-Offline-Package.bat` and select option `[1] Fresh Installation Package`.
Place Windows x64 binaries for `mediamtx.exe`, `ffmpeg.exe`, and `ffprobe.exe` in `streaming/mediamtx/` and `streaming/ffmpeg/` before building the final distribution ZIP for live RTSP camera decoding.

## API Documentation
Open `http://127.0.0.1:8080/docs` when the backend is running.

## Documentation
- [docs/CAMERA_SETUP.md](docs/CAMERA_SETUP.md)
- [docs/OPERATOR_MANUAL.md](docs/OPERATOR_MANUAL.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md)
