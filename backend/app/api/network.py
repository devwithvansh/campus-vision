"""Network & server hosting configuration API (reads/writes server-config.ini)."""
from __future__ import annotations

import socket
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.auth import auth_is_required, extract_session_user, has_role
from app.core.config import settings
from app.core.network_config import (
    CONFIG_PATH,
    CERT_FILE,
    ServerConfig,
    detect_network_adapters,
    load_server_config,
    resolve_server_binding,
    save_server_config,
    validate_ip_string,
    validate_subnet_list,
)
from app.services.streaming_service.mediamtx import mediamtx_service
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/api/network", tags=["network"])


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
def list_adapters(request: Request, include_virtual: bool = False):
    _require_admin(request)
    adapters = detect_network_adapters(include_virtual=include_virtual)
    return {"adapters": [a.to_dict() for a in adapters]}


@router.get("/config")
async def get_network_config(request: Request):
    _require_admin(request)
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    streaming = await mediamtx_service.get_status()
    return {
        "config_path": str(CONFIG_PATH),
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
        "https_cert_present": CERT_FILE.exists(),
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

    save_server_config(cfg, backup=True)
    resolved = resolve_server_binding(cfg)
    return {
        "saved": True,
        "restart_required": True,
        "resolved": resolved,
    }


@router.post("/test")
def test_network_config(request: Request):
    _require_admin(request)
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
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
    # Signal the portable supervisor to stop cleanly; operator or Restart-CampusVision.bat applies new bind
    settings.TEMP_DIR.mkdir(parents=True, exist_ok=True)
    (settings.TEMP_DIR / "restart").touch()
    (settings.TEMP_DIR / "stop").touch()
    return {"restarting": True, "message": "Restart requested. Run Restart-CampusVision.bat if launched manually."}
