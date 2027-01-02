"""Campus Vision FastAPI application entry point.

Serves:
- REST APIs (/api/...)
- Same-origin reverse proxy for HLS & WebRTC WHEP (/media/...)
- WebSockets (/ws/camera-status, /ws/system-status)
- Built production frontend SPA (offline-safe, zero CDN dependencies)
"""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from logging.handlers import RotatingFileHandler
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api import auth_routes, cameras, client_preferences, groups, network, slideshows, stream_proxy, system, views
from app.core.auth import auth_is_required, extract_session_user, extract_ws_user, has_role
from app.core.config import settings
from app.core.network_config import is_client_ip_allowed, is_host_allowed, load_server_config, resolve_server_binding
from app.database.session import init_database
from app.services.health_service.monitor import health_monitor
from app.websocket.manager import ws_manager

settings.ensure_directories()

log_file = settings.LOGS_DIR / "campus_vision.log"
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[
        RotatingFileHandler(str(log_file), maxBytes=5 * 1024 * 1024, backupCount=3, encoding="utf-8"),
        logging.StreamHandler(),
    ],
)
logger = logging.getLogger("campus_vision")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    logger.info(
        "Starting %s v%s (mode=%s, url=%s, root=%s)",
        settings.APP_NAME,
        settings.APP_VERSION,
        resolved["mode"],
        resolved["client_url"],
        settings.ROOT_DIR,
    )
    init_database()
    health_monitor.start()
    yield
    await health_monitor.stop()
    logger.info("Stopped %s cleanly.", settings.APP_NAME)


app = FastAPI(
    title="Campus Vision API",
    description="Centralized ANPR Camera Live Monitoring System",
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_PUBLIC_API_PATHS = {
    "/api/health",
    "/api/auth/status",
    "/api/auth/login",
    "/api/auth/setup",
    "/api/auth/logout",
}


@app.middleware("http")
async def lan_security_middleware(request, call_next):
    cfg = load_server_config()
    client_host = request.client.host if request.client else ""
    if client_host and not is_client_ip_allowed(client_host, cfg):
        return JSONResponse({"detail": "Client IP outside authorized subnet"}, status_code=403)

    resolved = resolve_server_binding(cfg)
    if not is_host_allowed(request.url.hostname or "", cfg, advertised_ip=resolved.get("advertised_ip", "")):
        return JSONResponse({"detail": "Invalid host header"}, status_code=403)

    origin = request.headers.get("origin")
    if origin:
        expected = str(request.base_url).rstrip("/")
        if origin != expected:
            return JSONResponse({"detail": "Invalid origin"}, status_code=403)

    path = request.url.path
    if path.startswith("/api/") and path not in _PUBLIC_API_PATHS:
        if auth_is_required():
            user = extract_session_user(request)
            if not user:
                return JSONResponse({"detail": "Authentication required"}, status_code=401)
            method = request.method.upper()
            if method in ("POST", "PUT", "PATCH", "DELETE"):
                if path.startswith("/api/cameras") or path.startswith("/api/groups") or path.startswith("/api/settings") or path.startswith("/api/network"):
                    if not has_role(user, "super_admin"):
                        return JSONResponse({"detail": "Super Admin permission required"}, status_code=403)
                elif path.startswith("/api/views") or path.startswith("/api/slideshows"):
                    if not has_role(user, "super_admin", "operator"):
                        return JSONResponse({"detail": "Operator permission required"}, status_code=403)

    return await call_next(request)


app.include_router(auth_routes.router)
app.include_router(client_preferences.router)
app.include_router(network.router)
app.include_router(stream_proxy.router)
app.include_router(cameras.router)
app.include_router(groups.router)
app.include_router(views.router)
app.include_router(slideshows.router)
app.include_router(system.router)


def _ws_origin_allowed(websocket: WebSocket) -> bool:
    origin = websocket.headers.get("origin")
    if not origin:
        return True
    host = websocket.headers.get("host", "")
    return origin in (f"http://{host}", f"https://{host}")


@app.websocket("/ws/camera-status")
async def ws_camera_status(websocket: WebSocket):
    cfg = load_server_config()
    client_host = websocket.client.host if websocket.client else ""
    if not is_client_ip_allowed(client_host, cfg) or not _ws_origin_allowed(websocket):
        await websocket.close(code=1008)
        return
    if auth_is_required() and not extract_ws_user(websocket):
        await websocket.close(code=1008)
        return
    await ws_manager.connect("camera-status", websocket)
    try:
        await websocket.send_json({"type": "snapshot", "statuses": health_monitor.get_all_statuses()})
        while True:
            await asyncio.sleep(30)
            await websocket.send_json({"type": "heartbeat"})
    except WebSocketDisconnect:
        await ws_manager.disconnect("camera-status", websocket)
    except Exception:
        await ws_manager.disconnect("camera-status", websocket)


@app.websocket("/ws/system-status")
async def ws_system_status(websocket: WebSocket):
    cfg = load_server_config()
    client_host = websocket.client.host if websocket.client else ""
    if not is_client_ip_allowed(client_host, cfg) or not _ws_origin_allowed(websocket):
        await websocket.close(code=1008)
        return
    if auth_is_required() and not extract_ws_user(websocket):
        await websocket.close(code=1008)
        return
    await ws_manager.connect("system-status", websocket)
    try:
        while True:
            await asyncio.sleep(30)
            await websocket.send_json({"type": "heartbeat"})
    except WebSocketDisconnect:
        await ws_manager.disconnect("system-status", websocket)
    except Exception:
        await ws_manager.disconnect("system-status", websocket)


# Mount built frontend assets if present
dist_dir: Path = settings.FRONTEND_DIST_DIR
if dist_dir.exists() and (dist_dir / "index.html").exists():
    assets_dir = dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path.startswith("ws/") or full_path.startswith("media/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = (dist_dir / full_path).resolve()
        if str(candidate).startswith(str(dist_dir.resolve())) and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(
            str(dist_dir / "index.html"),
            headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
        )
else:
    @app.get("/")
    async def root_info():
        return {
            "app": settings.APP_NAME,
            "version": settings.APP_VERSION,
            "status": "running",
            "docs": "/docs",
        }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=settings.HOST,
        port=settings.PORT,
        log_level="info",
    )
