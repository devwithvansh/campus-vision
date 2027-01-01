"""Campus Vision FastAPI application entry point.

Serves:
- REST APIs (/api/...)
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

from app.api import cameras, groups, slideshows, system, views
from app.core.config import settings
from app.database.session import init_database
from app.services.health_service.monitor import health_monitor
from app.websocket.manager import ws_manager

settings.ensure_directories()

# Rotating local file log (prevents unbounded disk usage during 24/7 operation)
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
    logger.info("Starting %s v%s (root=%s)", settings.APP_NAME, settings.APP_VERSION, settings.ROOT_DIR)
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

# Register API routers
# The local distribution never grants network clients implicit operator rights.
@app.middleware("http")
async def local_operator(request, call_next):
    if request.client and request.client.host not in ("127.0.0.1","::1","testclient"):
        return JSONResponse({"detail":"Local operator only"},status_code=403)
    origin=request.headers.get("origin")
    if request.url.hostname not in ("localhost","127.0.0.1","::1","testserver") or (origin and origin!=str(request.base_url).rstrip("/")):
        return JSONResponse({"detail":"Invalid origin"},status_code=403)
    return await call_next(request)

app.include_router(cameras.router)
app.include_router(groups.router)
app.include_router(views.router)
app.include_router(slideshows.router)
app.include_router(system.router)


@app.websocket("/ws/camera-status")
async def ws_camera_status(websocket: WebSocket):
    if websocket.client.host not in ("127.0.0.1","::1","testclient") or websocket.headers.get("origin","http://"+websocket.headers["host"])!="http://"+websocket.headers["host"]:
        await websocket.close(code=1008)
        return
    await ws_manager.connect("camera-status", websocket)
    try:
        # Send current snapshot immediately on connect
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
    if websocket.client.host not in ("127.0.0.1","::1","testclient") or websocket.headers.get("origin","http://"+websocket.headers["host"])!="http://"+websocket.headers["host"]:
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
        if full_path.startswith("api/") or full_path.startswith("ws/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = (dist_dir / full_path).resolve()
        if str(candidate).startswith(str(dist_dir.resolve())) and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(dist_dir / "index.html"))
else:
    @app.get("/")
    async def root_info():
        return {
            "app": settings.APP_NAME,
            "version": settings.APP_VERSION,
            "status": "running",
            "docs": "/docs",
            "note": "Frontend build not found yet. Run npm run build inside frontend/.",
        }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=settings.HOST,
        port=settings.PORT,
        log_level="info",
    )
