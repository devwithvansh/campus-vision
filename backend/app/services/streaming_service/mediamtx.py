"""MediaMTX streaming gateway integration service.

Manages dynamic RTSP path registration, WebRTC (WHEP) / HLS endpoint construction,
gateway health checks, and local process lifecycle without exposing camera
credentials to browser clients.
"""
from __future__ import annotations

import logging
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, Optional

import httpx

from app.core.config import settings
from app.core.security import decrypt_credentials, redact_text
from app.services.onvif_service.discovery import build_rtsp_url, get_default_paths

logger = logging.getLogger(__name__)


class MediaMTXService:
    def __init__(self) -> None:
        self.api_url = settings.MEDIAMTX_API_URL.rstrip("/")
        self._process: Optional[subprocess.Popen] = None

    def find_binary(self) -> Optional[Path]:
        bundled = settings.MEDIAMTX_DIR / "mediamtx.exe"
        if bundled.exists():
            return bundled
        which = shutil.which("mediamtx")
        return Path(which) if which else None

    def find_ffmpeg(self) -> Optional[Path]:
        bundled = settings.FFMPEG_DIR / "ffmpeg.exe"
        if bundled.exists():
            return bundled
        which = shutil.which("ffmpeg")
        return Path(which) if which else None

    def find_ffprobe(self) -> Optional[Path]:
        bundled = settings.FFMPEG_DIR / "ffprobe.exe"
        if bundled.exists():
            return bundled
        which = shutil.which("ffprobe")
        return Path(which) if which else None

    async def is_running(self) -> bool:
        try:
            async with httpx.AsyncClient(trust_env=False,timeout=1.5) as client:
                resp = await client.get(f"{self.api_url}/v3/paths/list")
                return resp.status_code == 200
        except Exception:
            return False

    async def get_status(self) -> Dict[str, Any]:
        running = await self.is_running()
        binary = self.find_binary()
        ffmpeg = self.find_ffmpeg()
        ffprobe = self.find_ffprobe()
        active_paths = 0
        if running:
            try:
                async with httpx.AsyncClient(trust_env=False,timeout=2.0) as client:
                    resp = await client.get(f"{self.api_url}/v3/paths/list")
                    if resp.status_code == 200:
                        data = resp.json()
                        active_paths = len(data.get("items", []))
            except Exception:
                pass
        return {
            "gateway_running": running,
            "gateway_binary_found": binary is not None,
            "gateway_binary_path": str(binary.name) if binary else None,
            "ffmpeg_found": ffmpeg is not None,
            "ffprobe_found": ffprobe is not None,
            "active_paths": active_paths,
            "webrtc_port": settings.MEDIAMTX_WEBRTC_PORT,
            "hls_port": settings.MEDIAMTX_HLS_PORT,
            "rtsp_port": settings.MEDIAMTX_RTSP_PORT,
        }

    def get_stream_path_name(self, camera_id: int, profile: str = "main") -> str:
        prof = "sub" if profile == "sub" else "main"
        return f"cam_{camera_id}_{prof}"

    def build_client_stream_urls(self, camera_id: int, profile: str = "main", host: str = "127.0.0.1") -> Dict[str, Any]:
        """Return safe browser playback URLs (never containing camera credentials)."""
        path_name = self.get_stream_path_name(camera_id, profile)
        return {
            "path": path_name,
            "webrtc_url": f"http://{host}:{settings.MEDIAMTX_WEBRTC_PORT}/{path_name}/whep",
            "hls_url": f"http://{host}:{settings.MEDIAMTX_HLS_PORT}/{path_name}/index.m3u8",
            "rtsp_gateway_url": f"rtsp://{host}:{settings.MEDIAMTX_RTSP_PORT}/{path_name}",
            "profile": "sub" if profile == "sub" else "main",
        }

    async def register_camera_path(self, camera, profile: str = "main") -> bool:
        """Register or update a camera stream path in MediaMTX via its local control API."""
        if not await self.is_running():
            return False

        username, password = decrypt_credentials(camera.encrypted_credentials)
        main_default, sub_default = get_default_paths(camera.manufacturer, camera.channel)
        stream_path = (
            (camera.sub_stream_path or sub_default)
            if profile == "sub"
            else (camera.main_stream_path or main_default)
        )
        source_url = build_rtsp_url(
            ip_address=camera.ip_address,
            rtsp_port=camera.rtsp_port,
            path=stream_path,
            username=username,
            password=password,
            protocol=camera.protocol,
        )
        path_name = self.get_stream_path_name(camera.id, profile)
        transport = "tcp" if (camera.transport or "TCP").upper() == "TCP" else "udp"
        payload = {
            "source": source_url,
            "sourceOnDemand": True,
            "sourceOnDemandStartTimeout": f"{max(camera.connection_timeout, 5)}s",
            "sourceOnDemandCloseAfter": "15s",
            "rtspTransport": transport,
        }
        try:
            async with httpx.AsyncClient(trust_env=False,timeout=3.0) as client:
                existing = await client.get(f"{self.api_url}/v3/config/paths/get/{path_name}")
                if existing.status_code == 200:
                    cfg=existing.json()
                    if all(cfg.get(k)==v for k,v in payload.items()):
                        return True
                    return (await client.patch(f"{self.api_url}/v3/config/paths/patch/{path_name}",json=payload)).is_success
                resp = await client.post(f"{self.api_url}/v3/config/paths/add/{path_name}", json=payload)
                if resp.status_code in (200,201):
                    return True
                # Already exists -> patch
                resp2 = await client.patch(f"{self.api_url}/v3/config/paths/patch/{path_name}", json=payload)
                return resp2.status_code == 200
        except Exception as exc:
            logger.warning("Failed to register MediaMTX path %s: %s", path_name, redact_text(str(exc)))
            return False

    async def remove_camera_paths(self, camera_id: int) -> None:
        if not await self.is_running():
            return
        async with httpx.AsyncClient(trust_env=False,timeout=2.0) as client:
            for prof in ("main", "sub"):
                path_name = self.get_stream_path_name(camera_id, prof)
                try:
                    await client.delete(f"{self.api_url}/v3/config/paths/delete/{path_name}_avc")
                    await client.delete(f"{self.api_url}/v3/config/paths/delete/{path_name}")
                except Exception:
                    pass


mediamtx_service = MediaMTXService()
