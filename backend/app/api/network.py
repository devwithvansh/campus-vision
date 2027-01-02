"""Network & server hosting configuration API (reads/writes server-config.ini)."""
from __future__ import annotations

import platform
import shutil
import socket
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.auth import auth_is_required, extract_session_user, has_role
from app.core.config import settings
from app.core.network_config import (
    CA_CERT_FILE,
    CERT_FILE,
    CONFIG_PATH,
    LAST_GOOD_PATH,
    PENDING_PATH,
    detect_network_adapters,
    get_cert_expiry_iso,
    invalidate_network_cache,
    load_server_config,
    resolve_server_binding,
    rollback_to_last_good_config,
    save_server_config,
    validate_ip_string,
    validate_subnet_list,
)
from app.services.streaming_service.mediamtx import mediamtx_service
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/api/network", tags=["network"])
_START_TIME = time.monotonic()


class NetworkConfigUpdate(BaseModel):
    mode: Optional[str] = None
    ip_mode: Optional[str] = None
    server_ip: Optional[str] = None
    port: Optional[int] = Field(default=None, ge=1, le=65535)
    hostname: Optional[str] = None
    auto_open_browser: Optional[bool] = None
    allowed_subnets: Optional[List[str]] = None
    allow_localhost: Optional[bool] = None
    enable_lan_access: Optional[bool] = None
    preferred_adapter: Optional[str] = None
    require_login: Optional[bool] = None
    enable_https: Optional[bool] = None
    session_timeout_minutes: Optional[int] = Field(default=None, ge=5, le=10080)


def _require_admin(request: Request) -> None:
    if auth_is_required() and not has_role(extract_session_user(request), "super_admin"):
        raise HTTPException(status_code=403, detail="Super Admin permission required.")


@router.get("/adapters")
def list_adapters(request: Request, include_virtual: bool = False, refresh: bool = False):
    _require_admin(request)
    adapters = detect_network_adapters(include_virtual=include_virtual, force_refresh=refresh)
    return {"adapters": [a.to_dict() for a in adapters]}


@router.post("/refresh")
def refresh_network_info(request: Request):
    _require_admin(request)
    invalidate_network_cache()
    adapters = detect_network_adapters(include_virtual=False, force_refresh=True)
    resolved = resolve_server_binding(force_refresh=True)
    return {"refreshed": True, "adapters": [a.to_dict() for a in adapters], "resolved": resolved}


@router.get("/config")
async def get_network_config(request: Request):
    _require_admin(request)
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    streaming = await mediamtx_service.get_status()
    return {
        "version": settings.APP_VERSION,
        "uptime_seconds": int(time.monotonic() - _START_TIME),
        "config_path": str(CONFIG_PATH),
        "last_good_available": LAST_GOOD_PATH.exists(),
        "pending_exists": PENDING_PATH.exists(),
        "config": {
            "mode": cfg.mode,
            "ip_mode": cfg.ip_mode,
            "server_ip": cfg.server_ip,
            "port": cfg.port,
            "hostname": cfg.hostname,
            "auto_open_browser": cfg.auto_open_browser,
            "allowed_subnets": cfg.allowed_subnets,
            "allow_localhost": cfg.allow_localhost,
            "enable_lan_access": cfg.enable_lan_access,
            "preferred_adapter": cfg.preferred_adapter,
            "require_login": cfg.require_login,
            "enable_https": cfg.enable_https,
            "session_timeout_minutes": cfg.session_timeout_minutes,
            "rtsp_port": cfg.rtsp_port,
            "hls_port": cfg.hls_port,
            "webrtc_port": cfg.webrtc_port,
            "webrtc_udp_port": cfg.webrtc_udp_port,
            "mediamtx_api_port": cfg.mediamtx_api_port,
        },
        "resolved": resolved,
        "streaming_running": streaming.get("gateway_running", False),
        "ffmpeg_found": streaming.get("ffmpeg_found", False),
        "database_status": "ok",
        "https_cert_present": CERT_FILE.exists(),
        "ca_cert_present": CA_CERT_FILE.exists(),
        "cert_expiry": get_cert_expiry_iso(),
        "connected_clients": len(ws_manager._channels.get("camera-status", set())),
    }


@router.put("/config")
def update_network_config(payload: NetworkConfigUpdate, request: Request):
    _require_admin(request)
    cfg = load_server_config()

    if payload.mode is not None:
        m = payload.mode.strip().upper()
        if m not in ("LOCAL", "LAN"):
            raise HTTPException(status_code=400, detail="MODE must be LOCAL or LAN.")
        cfg.mode = m
    if payload.ip_mode is not None:
        im = payload.ip_mode.strip().upper()
        if im not in ("AUTO", "MANUAL"):
            raise HTTPException(status_code=400, detail="IP_MODE must be AUTO or MANUAL.")
        cfg.ip_mode = im
    if payload.server_ip is not None:
        ip_val = payload.server_ip.strip()
        if ip_val:
            ok, err = validate_ip_string(ip_val)
            if not ok:
                raise HTTPException(status_code=400, detail=err)
        cfg.server_ip = ip_val
    if payload.port is not None:
        cfg.port = payload.port
    if payload.hostname is not None and payload.hostname.strip():
        cfg.hostname = payload.hostname.strip()
    if payload.auto_open_browser is not None:
        cfg.auto_open_browser = payload.auto_open_browser
    if payload.allowed_subnets is not None:
        clean = [s.strip() for s in payload.allowed_subnets if s.strip()]
        ok, err = validate_subnet_list(clean)
        if not ok:
            raise HTTPException(status_code=400, detail=err)
        cfg.allowed_subnets = clean
    if payload.allow_localhost is not None:
        cfg.allow_localhost = payload.allow_localhost
    if payload.enable_lan_access is not None:
        cfg.enable_lan_access = payload.enable_lan_access
    if payload.preferred_adapter is not None:
        cfg.preferred_adapter = payload.preferred_adapter.strip()
    if payload.require_login is not None:
        cfg.require_login = payload.require_login
    if payload.enable_https is not None:
        cfg.enable_https = payload.enable_https
    if payload.session_timeout_minutes is not None:
        cfg.session_timeout_minutes = payload.session_timeout_minutes

    # Strictly enforce authentication and HTTPS whenever LAN hosting is enabled
    cfg.enforce_security_policy()

    # Preserve last-known-good before saving pending configuration
    if CONFIG_PATH.exists() and not LAST_GOOD_PATH.exists():
        shutil.copy2(CONFIG_PATH, LAST_GOOD_PATH)

    save_server_config(cfg, backup=True)
    save_server_config(cfg, path=PENDING_PATH, backup=False)
    resolved = resolve_server_binding(cfg)
    return {
        "saved": True,
        "restart_required": True,
        "enforced_lan_security": cfg.is_lan_enabled,
        "resolved": resolved,
    }


@router.post("/rollback")
def rollback_network_config(request: Request):
    _require_admin(request)
    if not rollback_to_last_good_config():
        raise HTTPException(status_code=404, detail="No last-known-good configuration available.")
    cfg = load_server_config()
    return {"rolled_back": True, "resolved": resolve_server_binding(cfg)}


@router.post("/test")
def test_network_config(request: Request):
    _require_admin(request)
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg, force_refresh=True)
    port_free = True
    try:
        with socket.socket() as s:
            s.bind((resolved["bind_host"], cfg.port))
    except OSError:
        port_free = False
    return {
        "ok": len(resolved["warnings"]) == 0,
        "resolved": resolved,
        "port_in_use_by_server_or_other": not port_free,
        "config_file": str(CONFIG_PATH),
    }


@router.post("/restart")
def request_restart(request: Request):
    _require_admin(request)
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    settings.TEMP_DIR.mkdir(parents=True, exist_ok=True)
    (settings.TEMP_DIR / "restart").write_text(resolved["client_url"], encoding="utf-8")
    (settings.TEMP_DIR / "stop").touch()
    return {
        "restarting": True,
        "new_url": resolved["client_url"],
        "message": f"Server restarting automatically. Reconnect at {resolved['client_url']}.",
    }


@router.get("/diagnostics")
async def download_diagnostics(request: Request):
    _require_admin(request)
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    streaming = await mediamtx_service.get_status()
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "version": settings.APP_VERSION,
        "platform": f"{platform.system()} {platform.release()} ({platform.machine()})",
        "uptime_seconds": int(time.monotonic() - _START_TIME),
        "mode": resolved["mode"],
        "advertised_ip": resolved["advertised_ip"],
        "port": cfg.port,
        "scheme": cfg.scheme,
        "allowed_subnets": cfg.allowed_subnets,
        "streaming": streaming,
        "cert_expiry": get_cert_expiry_iso(),
        "warnings": resolved["warnings"],
        "credentials_included": False,
    }
