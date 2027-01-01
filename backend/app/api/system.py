"""System status, application settings, demo mode, backup, and lightweight operator auth APIs."""
from __future__ import annotations

import json
import platform
import shutil
from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.database.session import get_db
from app.models.entities import ApplicationSetting, Camera, CameraGroup, Operator, SavedView
from app.schemas.schemas import LoginRequest, OperatorCreate, SettingsUpdate
from app.services.camera_service.demo_data import generate_demo_cameras
from app.services.health_service.monitor import health_monitor
from app.services.streaming_service.mediamtx import mediamtx_service

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database": "ok" if db_ok else "error",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/system/status")
async def system_status(db: Session = Depends(get_db)):
    total_cams = db.query(Camera).count()
    statuses = health_monitor.get_all_statuses()
    online = sum(1 for v in statuses.values() if v.get("status") == "online")
    streaming = await mediamtx_service.get_status()
    disk = shutil.disk_usage(str(settings.ROOT_DIR))
    return {
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "platform": f"{platform.system()} {platform.release()} ({platform.machine()})",
        "database_status": "ok",
        "total_cameras": total_cams,
        "online_cameras": online,
        "offline_cameras": max(0, total_cams - online),
        "total_groups": db.query(CameraGroup).count(),
        "saved_views": db.query(SavedView).count(),
        "streaming": streaming,
        "disk_free_gb": round(disk.free / (1024 ** 3), 2),
        "disk_total_gb": round(disk.total / (1024 ** 3), 2),
        "offline_ready": True,
        "demo_mode": settings.DEMO_MODE,
    }


@router.get("/system/streaming-status")
async def streaming_status():
    return await mediamtx_service.get_status()


@router.get("/settings")
def get_settings(db: Session = Depends(get_db)) -> Dict[str, Any]:
    rows = db.query(ApplicationSetting).all()
    return {r.setting_key: r.setting_value for r in rows}


@router.put("/settings")
def update_settings(payload: SettingsUpdate, db: Session = Depends(get_db)):
    for k, v in payload.settings.items():
        val_str = json.dumps(v) if isinstance(v, (dict, list)) else str(v)
        row = db.query(ApplicationSetting).filter(ApplicationSetting.setting_key == k).first()
        if row:
            row.setting_value = val_str
        else:
            db.add(ApplicationSetting(setting_key=k, setting_value=val_str))
    db.commit()
    rows = db.query(ApplicationSetting).all()
    return {r.setting_key: r.setting_value for r in rows}


@router.get("/demo/cameras")
def get_demo_cameras(count: int = Query(default=24, ge=1, le=64)):
    """Return isolated demo cameras for UI/layout/slideshow testing (not stored in DB)."""
    return {
        "is_demo": True,
        "count": count,
        "cameras": generate_demo_cameras(count),
    }


@router.get("/system/export-config")
def export_non_sensitive_config(db: Session = Depends(get_db)):
    """Export camera list and settings WITHOUT passwords for templates/diagnostics."""
    cams = db.query(Camera).all()
    groups = db.query(CameraGroup).all()
    s_rows = db.query(ApplicationSetting).all()
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "version": settings.APP_VERSION,
        "passwords_included": False,
        "groups": [{"group_name": g.group_name, "description": g.description} for g in groups],
        "cameras": [
            {
                "camera_name": c.camera_name,
                "ip_address": c.ip_address,
                "manufacturer": c.manufacturer,
                "group_name": c.group.group_name if c.group else "",
                "rtsp_port": c.rtsp_port,
                "onvif_port": c.onvif_port,
                "channel": c.channel,
                "main_stream_path": c.main_stream_path,
                "sub_stream_path": c.sub_stream_path,
            }
            for c in cams
        ],
        "settings": {r.setting_key: r.setting_value for r in s_rows},
    }


@router.post("/auth/setup")
def setup_operator(payload: OperatorCreate, db: Session = Depends(get_db)):
    if db.query(Operator).filter(Operator.username == payload.username.strip()).first():
        raise HTTPException(status_code=409, detail="Username already exists.")
    op = Operator(
        username=payload.username.strip(),
        password_hash=hash_password(payload.password),
        permission_level=payload.permission_level,
    )
    db.add(op)
    db.commit()
    token = create_access_token({"sub": op.username, "role": op.permission_level})
    return {"username": op.username, "role": op.permission_level, "token": token}


@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    op = db.query(Operator).filter(Operator.username == payload.username.strip()).first()
    if not op or not op.enabled or not verify_password(payload.password, op.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    token = create_access_token({"sub": op.username, "role": op.permission_level})
    return {"username": op.username, "role": op.permission_level, "token": token}
