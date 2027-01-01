"""Saved monitoring views CRUD API."""
from __future__ import annotations

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.entities import SavedView, SavedViewCamera
from app.schemas.schemas import (
    SavedViewCameraItem,
    SavedViewCreate,
    SavedViewOut,
    SavedViewUpdate,
)

router = APIRouter(prefix="/api/views", tags=["views"])


def _serialize_view(v: SavedView) -> SavedViewOut:
    return SavedViewOut(
        id=v.id,
        view_name=v.view_name,
        layout_type=v.layout_type,
        layout_configuration=json.loads(v.layout_configuration or "{}"),
        display_preferences=json.loads(v.display_preferences or "{}"),
        is_default=v.is_default,
        keyboard_shortcut=v.keyboard_shortcut or "",
        cameras=[
            SavedViewCameraItem(
                camera_id=c.camera_id,
                tile_position=c.tile_position,
                tile_geometry=json.loads(c.tile_geometry or "{}"),
                is_pinned=c.is_pinned,
                stream_profile=c.stream_profile,
                sort_order=c.sort_order,
            )
            for c in sorted(v.cameras, key=lambda x: x.sort_order)
        ],
        created_at=v.created_at,
        updated_at=v.updated_at,
    )


@router.get("", response_model=List[SavedViewOut])
def list_views(db: Session = Depends(get_db)):
    views = db.query(SavedView).order_by(SavedView.is_default.desc(), SavedView.view_name.asc()).all()
    return [_serialize_view(v) for v in views]


@router.post("", response_model=SavedViewOut, status_code=201)
def create_view(payload: SavedViewCreate, db: Session = Depends(get_db)):
    if db.query(SavedView).filter(SavedView.view_name == payload.view_name.strip()).first():
        raise HTTPException(status_code=409, detail="A saved view with this name already exists.")
    if payload.is_default:
        db.query(SavedView).update({SavedView.is_default: False})
    view = SavedView(
        view_name=payload.view_name.strip(),
        layout_type=payload.layout_type,
        layout_configuration=json.dumps(payload.layout_configuration),
        display_preferences=json.dumps(payload.display_preferences),
        is_default=payload.is_default,
        keyboard_shortcut=payload.keyboard_shortcut,
    )
    db.add(view)
    db.flush()
    for idx, item in enumerate(payload.cameras):
        if item.camera_id > 0:
            db.add(
                SavedViewCamera(
                    view_id=view.id,
                    camera_id=item.camera_id,
                    tile_position=item.tile_position,
                    tile_geometry=json.dumps(item.tile_geometry),
                    is_pinned=item.is_pinned,
                    stream_profile=item.stream_profile,
                    sort_order=item.sort_order or idx,
                )
            )
    db.commit()
    db.refresh(view)
    return _serialize_view(view)


@router.get("/{view_id}", response_model=SavedViewOut)
def get_view(view_id: int, db: Session = Depends(get_db)):
    v = db.query(SavedView).filter(SavedView.id == view_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Saved view not found")
    return _serialize_view(v)


@router.put("/{view_id}", response_model=SavedViewOut)
def update_view(view_id: int, payload: SavedViewUpdate, db: Session = Depends(get_db)):
    v = db.query(SavedView).filter(SavedView.id == view_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Saved view not found")
    if payload.view_name is not None:
        v.view_name = payload.view_name.strip()
    if payload.layout_type is not None:
        v.layout_type = payload.layout_type
    if payload.layout_configuration is not None:
        v.layout_configuration = json.dumps(payload.layout_configuration)
    if payload.display_preferences is not None:
        v.display_preferences = json.dumps(payload.display_preferences)
    if payload.keyboard_shortcut is not None:
        v.keyboard_shortcut = payload.keyboard_shortcut
    if payload.is_default is not None:
        if payload.is_default:
            db.query(SavedView).update({SavedView.is_default: False})
        v.is_default = payload.is_default
    if payload.cameras is not None:
        db.query(SavedViewCamera).filter(SavedViewCamera.view_id == v.id).delete()
        for idx, item in enumerate(payload.cameras):
            if item.camera_id > 0:
                db.add(
                    SavedViewCamera(
                        view_id=v.id,
                        camera_id=item.camera_id,
                        tile_position=item.tile_position,
                        tile_geometry=json.dumps(item.tile_geometry),
                        is_pinned=item.is_pinned,
                        stream_profile=item.stream_profile,
                        sort_order=item.sort_order or idx,
                    )
                )
    db.commit()
    db.refresh(v)
    return _serialize_view(v)


@router.post("/{view_id}/default", response_model=SavedViewOut)
def set_default_view(view_id: int, db: Session = Depends(get_db)):
    v = db.query(SavedView).filter(SavedView.id == view_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Saved view not found")
    db.query(SavedView).update({SavedView.is_default: False})
    v.is_default = True
    db.commit()
    db.refresh(v)
    return _serialize_view(v)


@router.delete("/{view_id}")
def delete_view(view_id: int, db: Session = Depends(get_db)):
    v = db.query(SavedView).filter(SavedView.id == view_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Saved view not found")
    db.delete(v)
    db.commit()
    return {"deleted": True, "id": view_id}
