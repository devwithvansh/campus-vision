"""Portable configuration for Campus Vision.

Resolves all paths relative to the application root directory whether running
from source or packaged with PyInstaller so the entire installation can be
moved to any drive or directory (including paths with spaces) without changes.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import List


def detect_app_root() -> Path:
    """Detect the root installation folder dynamically."""
    env_root = os.environ.get("CAMPUS_VISION_ROOT")
    if env_root:
        return Path(env_root).resolve()

    if getattr(sys, "frozen", False):
        # Packaged layout: <root>/application/CampusVision-Server.exe
        exe_dir = Path(sys.executable).resolve().parent
        if exe_dir.name.lower() == "application":
            return exe_dir.parent
        return exe_dir

    # Source layout: <root>/backend/app/core/config.py
    return Path(__file__).resolve().parents[3]


APP_ROOT: Path = detect_app_root()


class Settings:
    """Application runtime settings with offline-safe local defaults."""

    APP_NAME: str = "Campus Vision"
    APP_VERSION: str = "1.0.0"

    # Network & Ports
    HOST: str = os.environ.get("CV_HOST", "127.0.0.1")
    PORT: int = int(os.environ.get("CV_PORT", "8080"))
    MEDIAMTX_RTSP_PORT: int = int(os.environ.get("CV_MEDIAMTX_RTSP_PORT", "8554"))
    MEDIAMTX_HLS_PORT: int = int(os.environ.get("CV_MEDIAMTX_HLS_PORT", "8888"))
    MEDIAMTX_WEBRTC_PORT: int = int(os.environ.get("CV_MEDIAMTX_WEBRTC_PORT", "8889"))
    MEDIAMTX_API_PORT: int = int(os.environ.get("CV_MEDIAMTX_API_PORT", "9997"))
    MEDIAMTX_API_URL: str = os.environ.get(
        "CV_MEDIAMTX_API_URL", f"http://127.0.0.1:{MEDIAMTX_API_PORT}"
    )

    # Paths (all relative to APP_ROOT)
    ROOT_DIR: Path = APP_ROOT
    DATA_DIR: Path = APP_ROOT / "data"
    DB_DIR: Path = DATA_DIR / "database"
    CONFIG_DIR: Path = DATA_DIR / "configuration"
    SECURITY_DIR: Path = DATA_DIR / "security"
    BACKUPS_DIR: Path = DATA_DIR / "backups"
    SAVED_VIEWS_DIR: Path = DATA_DIR / "saved-views"
    LOGS_DIR: Path = APP_ROOT / "logs"
    TEMP_DIR: Path = APP_ROOT / "temporary"
    STREAMING_DIR: Path = APP_ROOT / "streaming"
    MEDIAMTX_DIR: Path = STREAMING_DIR / "mediamtx"
    FFMPEG_DIR: Path = STREAMING_DIR / "ffmpeg"

    # Frontend static files location (packaged or built)
    FRONTEND_DIST_DIR: Path = (
        APP_ROOT / "application" / "frontend"
        if (APP_ROOT / "application" / "frontend" / "index.html").exists()
        else APP_ROOT / "frontend" / "dist"
    )

    # Database URL (SQLite default; PostgreSQL compatible via env var)
    DATABASE_URL: str = os.environ.get(
        "CV_DATABASE_URL",
        f"sqlite:///{(DB_DIR / 'campus_vision.db').as_posix()}",
    )

    # Security key file kept separate from the database
    KEY_FILE: Path = SECURITY_DIR / "master.key"
    AUTH_SECRET_FILE: Path = SECURITY_DIR / "auth.secret"

    # Allowed camera network CIDRs (empty = allow any valid non-multicast LAN/explicit IP)
    # Operators may restrict via CV_ALLOWED_CIDRS="192.168.0.0/16,10.0.0.0/8"
    ALLOWED_CIDRS: List[str] = [
        c.strip()
        for c in os.environ.get("CV_ALLOWED_CIDRS", "").split(",")
        if c.strip()
    ]

    # Auth settings (optional lightweight operator auth; kiosk/local loopback allowed by default)
    REQUIRE_AUTH: bool = os.environ.get("CV_REQUIRE_AUTH", "false").lower() == "true"

    # Demo mode (separate from production DB records)
    DEMO_MODE: bool = os.environ.get("CV_DEMO_MODE", "false").lower() == "true"

    # Health check interval (seconds)
    HEALTH_CHECK_INTERVAL: int = int(os.environ.get("CV_HEALTH_CHECK_INTERVAL", "15"))

    def ensure_directories(self) -> None:
        """Create all required writable directories on startup."""
        for d in (
            self.DATA_DIR,
            self.DB_DIR,
            self.CONFIG_DIR,
            self.SECURITY_DIR,
            self.BACKUPS_DIR,
            self.SAVED_VIEWS_DIR,
            self.LOGS_DIR,
            self.TEMP_DIR,
        ):
            d.mkdir(parents=True, exist_ok=True)


settings = Settings()
