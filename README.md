# CAMPUS VISION — Centralized ANPR Camera Live Monitoring System

## Windows offline download

Open [Windows offline ZIP](https://github.com/devwithvansh/campus-vision/actions/workflows/windows.yml), choose the latest successful build, and download **CampusVision-Windows-x64** under Artifacts while signed in. Transfer the ZIP to the offline machine, extract everything to a writable directory and double-click **Start-CampusVision.bat**. The operator PC needs Windows x64 with a default browser. No package manager or development tools are required.

Use **Start-Webcam.bat** only to publish an attached DirectShow webcam on this PC. To stop capture use Ctrl+C. An IP camera needs only its normal RTSP/ONVIF settings. See [offline instructions](docs/OFFLINE.md) for backups and updates.

GitHub's green Code → Download ZIP button downloads source code. It does not include the Windows runtime. Local operator access only. Do not expose the internal ports on the LAN.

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
cd ../backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8080
```

### 4. Offline Portable ZIP Package
Double-click `Build-Offline-Package.bat` and select option `[1] Fresh Installation Package`.
The build host downloads and checks pinned archives automatically. The builder tests an extracted copy before promoting the ZIP to offline-packages. Only the build host needs internet access. The GitHub Windows workflow also tests H.264 and H.265 playback in Edge.

## API Documentation
Open `http://127.0.0.1:8080/docs` when the backend is running.

## Documentation
- [docs/CAMERA_SETUP.md](docs/CAMERA_SETUP.md)
- [docs/OPERATOR_MANUAL.md](docs/OPERATOR_MANUAL.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md)
