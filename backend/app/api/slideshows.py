"""Slideshow playlists CRUD API."""
from __future__ import annotations

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.entities import SlideshowItem, SlideshowPlaylist
from app.schemas.schemas import (
    SlideshowCreate,
    SlideshowItemSchema,
    SlideshowOut,
    SlideshowUpdate,
)

router = APIRouter(prefix="/api/slideshows", tags=["slideshows"])


def _serialize(p: SlideshowPlaylist) -> SlideshowOut:
    return SlideshowOut(
        id=p.id,
        playlist_name=p.playlist_name,
        rotation_mode=p.rotation_mode,
        rotation_interval=p.rotation_interval,
        cameras_per_screen=p.cameras_per_screen,
        transition_type=p.transition_type,
        repeat_enabled=p.repeat_enabled,
        skip_offline=p.skip_offline,
        configuration=json.loads(p.configuration or "{}"),
        items=[
            SlideshowItemSchema(
                saved_view_id=i.saved_view_id,
                camera_configuration=json.loads(i.camera_configuration or "{}"),
                duration_seconds=i.duration_seconds,
                sort_order=i.sort_order,
            )
            for i in sorted(p.items, key=lambda x: x.sort_order)
        ],
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.get("", response_model=List[SlideshowOut])
def list_slideshows(db: Session = Depends(get_db)):
    items = db.query(SlideshowPlaylist).order_by(SlideshowPlaylist.playlist_name.asc()).all()
    return [_serialize(p) for p in items]


@router.post("", response_model=SlideshowOut, status_code=201)
def create_slideshow(payload: SlideshowCreate, db: Session = Depends(get_db)):
    if db.query(SlideshowPlaylist).filter(SlideshowPlaylist.playlist_name == payload.playlist_name.strip()).first():
        raise HTTPException(status_code=409, detail="Slideshow preset name already exists.")
    pl = SlideshowPlaylist(
        playlist_name=payload.playlist_name.strip(),
        rotation_mode=payload.rotation_mode,
        rotation_interval=payload.rotation_interval,
        cameras_per_screen=payload.cameras_per_screen,
        transition_type=payload.transition_type,
        repeat_enabled=payload.repeat_enabled,
        skip_offline=payload.skip_offline,
        configuration=json.dumps(payload.configuration),
    )
    db.add(pl)
    db.flush()
    for idx, item in enumerate(payload.items):
        db.add(
            SlideshowItem(
                playlist_id=pl.id,
                saved_view_id=item.saved_view_id,
                camera_configuration=json.dumps(item.camera_configuration),
                duration_seconds=item.duration_seconds,
                sort_order=item.sort_order or idx,
            )
        )
    db.commit()
    db.refresh(pl)
    return _serialize(pl)


@router.put("/{playlist_id}", response_model=SlideshowOut)
def update_slideshow(playlist_id: int, payload: SlideshowUpdate, db: Session = Depends(get_db)):
    pl = db.query(SlideshowPlaylist).filter(SlideshowPlaylist.id == playlist_id).first()
    if not pl:
        raise HTTPException(status_code=404, detail="Slideshow preset not found")
    for field in (
        "playlist_name",
        "rotation_mode",
        "rotation_interval",
        "cameras_per_screen",
        "transition_type",
        "repeat_enabled",
        "skip_offline",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(pl, field, val)
    if payload.configuration is not None:
        pl.configuration = json.dumps(payload.configuration)
    if payload.items is not None:
        db.query(SlideshowItem).filter(SlideshowItem.playlist_id == pl.id).delete()
        for idx, item in enumerate(payload.items):
            db.add(
                SlideshowItem(
                    playlist_id=pl.id,
                    saved_view_id=item.saved_view_id,
                    camera_configuration=json.dumps(item.camera_configuration),
                    duration_seconds=item.duration_seconds,
                    sort_order=item.sort_order or idx,
                )
            )
    db.commit()
    db.refresh(pl)
    return _serialize(pl)


@router.delete("/{playlist_id}")
def delete_slideshow(playlist_id: int, db: Session = Depends(get_db)):
    pl = db.query(SlideshowPlaylist).filter(SlideshowPlaylist.id == playlist_id).first()
    if not pl:
        raise HTTPException(status_code=404, detail="Slideshow preset not found")
    db.delete(pl)
    db.commit()
    return {"deleted": True, "id": playlist_id}
