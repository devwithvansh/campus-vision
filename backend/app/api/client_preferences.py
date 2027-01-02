"""Independent per-user, per-workstation monitoring preferences API.

Every role (super_admin, operator, view_only) may read and save its own
monitoring layout, selected cameras, slideshow settings, and display preferences
without touching restricted global /api/settings and without receiving HTTP 403.
"""
from __future__ import annotations

import json
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import extract_session_user
from app.database.session import get_db
from app.models.entities import ClientPreference

router = APIRouter(prefix="/api/preferences", tags=["preferences"])

# Keys allowed in personal workstation preferences (never includes global server/camera creds)
ALLOWED_PREF_KEYS = {
    "selectedCameraIds",
    "customOrder",
    "layoutCount",
    "layoutEngine",
    "activeCustomLayout",
    "activeGroupFilter",
    "pinnedCameraIds",
    "expandedCameraId",
    "tileGap",
    "tileRadius",
    "fitMode",
    "sidebarOpen",
    "showCameraNames",
    "showIpAddresses",
    "showTimestamps",
    "showLiveIndicators",
    "showResolution",
    "showFps",
    "theme",
    "slideshow",
    "streamQuality",
}


class PreferencesPayload(BaseModel):
    preferences: Dict[str, Any] = Field(default_factory=dict)


def _identity(request: Request) -> tuple[str, str]:
    user = extract_session_user(request)
    user_key = (user.get("username") if user else "") or "local"
    ws_id = (request.headers.get("x-workstation-id") or request.query_params.get("workstation_id") or "default").strip()
    ws_id = "".join(c for c in ws_id if c.isalnum() or c in ("-", "_"))[:80] or "default"
    return user_key, ws_id


@router.get("")
def get_preferences(request: Request, db: Session = Depends(get_db)):
    user_key, ws_id = _identity(request)
    row = (
        db.query(ClientPreference)
        .filter(ClientPreference.user_key == user_key, ClientPreference.workstation_id == ws_id)
        .first()
    )
    if not row:
        return {"user_key": user_key, "workstation_id": ws_id, "preferences": {}}
    try:
        prefs = json.loads(row.preferences_json or "{}")
    except ValueError:
        prefs = {}
    return {"user_key": user_key, "workstation_id": ws_id, "preferences": prefs}


@router.put("")
def save_preferences(payload: PreferencesPayload, request: Request, db: Session = Depends(get_db)):
    user_key, ws_id = _identity(request)
    filtered = {k: v for k, v in payload.preferences.items() if k in ALLOWED_PREF_KEYS}
    row = (
        db.query(ClientPreference)
        .filter(ClientPreference.user_key == user_key, ClientPreference.workstation_id == ws_id)
        .first()
    )
    if row:
        try:
            existing = json.loads(row.preferences_json or "{}")
        except ValueError:
            existing = {}
        existing.update(filtered)
        row.preferences_json = json.dumps(existing)
    else:
        existing = filtered
        row = ClientPreference(
            user_key=user_key,
            workstation_id=ws_id,
            preferences_json=json.dumps(existing),
        )
        db.add(row)
    db.commit()
    return {"user_key": user_key, "workstation_id": ws_id, "preferences": existing}
