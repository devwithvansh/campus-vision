# Deployment Guide (Offline Portable Windows)

## Fresh Installation
1. Copy `CampusVision-Fresh-v1.0.0-x64.zip` via pen drive to the Windows 10/11 x64 computer.
2. Extract to any writable folder (spaces and custom drive letters are supported, e.g. `D:\CampusVision\`).
3. Double-click `Start-CampusVision.bat`.
4. The database, security keys, and writable folders are initialized automatically.
5. Your browser opens to `http://127.0.0.1:8080`.

## Bundling Streaming Binaries
Before running `Build-Offline-Package.bat`, place:
- `mediamtx.exe` in `streaming/mediamtx/`
- `ffmpeg.exe` and `ffprobe.exe` in `streaming/ffmpeg/`

## Required Local Network Ports
| Port | Protocol | Purpose |
|------|----------|---------|
| 8080 | TCP | Web UI & FastAPI REST/WebSocket |
| 8554 | TCP/UDP | MediaMTX RTSP internal server |
| 8888 | TCP | MediaMTX HLS fallback |
| 8889 | TCP | MediaMTX WebRTC WHEP |
| 8189 | UDP | MediaMTX WebRTC media |
| 9997 | TCP (loopback) | MediaMTX control API |

No internet access, public DNS, or external STUN/TURN servers are required.
