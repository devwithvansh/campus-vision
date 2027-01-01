# Deployment Guide (Offline Portable Windows)

## Installation

See [the offline guide](OFFLINE.md). Use the Windows workflow artifact or a fresh ZIP from the builder. Keep all extracted files together. The builder bundles MediaMTX, FFmpeg and FFprobe automatically.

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
