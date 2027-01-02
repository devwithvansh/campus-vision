"""Role-based session authentication & throttling for LAN thin-client access."""
from __future__ import annotations

import time
from collections import defaultdict
from typing import Any, Dict, Optional

from fastapi import Request, WebSocket

from app.core.network_config import load_server_config
from app.core.security import verify_access_token

SESSION_COOKIE = "cv_session"

# Simple in-memory login rate limiter (per client IP)
_FAILED_ATTEMPTS: Dict[str, list[float]] = defaultdict(list)
MAX_ATTEMPTS = 8
WINDOW_SECONDS = 300


def is_login_throttled(client_ip: str) -> bool:
    now = time.time()
    recent = [t for t in _FAILED_ATTEMPTS.get(client_ip, []) if now - t < WINDOW_SECONDS]
    _FAILED_ATTEMPTS[client_ip] = recent
    return len(recent) >= MAX_ATTEMPTS


def record_failed_login(client_ip: str) -> None:
    _FAILED_ATTEMPTS[client_ip].append(time.time())


def clear_failed_logins(client_ip: str) -> None:
    _FAILED_ATTEMPTS.pop(client_ip, None)


def normalize_role(role: str) -> str:
    r = (role or "").strip().lower()
    if r in ("super_admin", "admin"):
        return "super_admin"
    if r in ("view_only", "kiosk", "viewer"):
        return "view_only"
    return "operator"


def extract_session_user(request: Request) -> Optional[Dict[str, Any]]:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    if not token:
        return None
    payload = verify_access_token(token)
    if not payload:
        return None
    return {
        "username": payload.get("sub", ""),
        "role": normalize_role(payload.get("role", "operator")),
    }


def extract_ws_user(websocket: WebSocket) -> Optional[Dict[str, Any]]:
    token = websocket.cookies.get(SESSION_COOKIE) or websocket.query_params.get("token")
    if not token:
        return None
    payload = verify_access_token(token)
    if not payload:
        return None
    return {
        "username": payload.get("sub", ""),
        "role": normalize_role(payload.get("role", "operator")),
    }


def auth_is_required() -> bool:
    cfg = load_server_config()
    return cfg.require_login or (cfg.is_lan_enabled and cfg.require_login)


def has_role(user: Optional[Dict[str, Any]], *allowed: str) -> bool:
    if not user:
        return False
    return normalize_role(user.get("role", "")) in {normalize_role(a) for a in allowed}
