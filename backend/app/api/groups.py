"""Camera groups CRUD API."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.entities import Camera, CameraGroup
from app.schemas.schemas import CameraGroupCreate, CameraGroupOut, CameraGroupUpdate

router = APIRouter(prefix="/api/groups", tags=["groups"])


@router.get("", response_model=List[CameraGroupOut])
def list_groups(db: Session = Depends(get_db)):
    groups = db.query(CameraGroup).order_by(CameraGroup.sort_order.asc(), CameraGroup.group_name.asc()).all()
    out: List[CameraGroupOut] = []
    for g in groups:
        cnt = db.query(Camera).filter(Camera.group_id == g.id).count()
        out.append(
            CameraGroupOut(
                id=g.id,
                group_name=g.group_name,
                description=g.description or "",
                sort_order=g.sort_order,
                camera_count=cnt,
                created_at=g.created_at,
                updated_at=g.updated_at,
            )
        )
    return out


@router.post("", response_model=CameraGroupOut, status_code=201)
def create_group(payload: CameraGroupCreate, db: Session = Depends(get_db)):
    if db.query(CameraGroup).filter(CameraGroup.group_name == payload.group_name.strip()).first():
        raise HTTPException(status_code=409, detail="Group name already exists.")
    grp = CameraGroup(
        group_name=payload.group_name.strip(),
        description=payload.description.strip(),
        sort_order=payload.sort_order,
    )
    db.add(grp)
    db.commit()
    db.refresh(grp)
    return CameraGroupOut(
        id=grp.id,
        group_name=grp.group_name,
        description=grp.description or "",
        sort_order=grp.sort_order,
        camera_count=0,
        created_at=grp.created_at,
        updated_at=grp.updated_at,
    )


@router.put("/{group_id}", response_model=CameraGroupOut)
def update_group(group_id: int, payload: CameraGroupUpdate, db: Session = Depends(get_db)):
    grp = db.query(CameraGroup).filter(CameraGroup.id == group_id).first()
    if not grp:
        raise HTTPException(status_code=404, detail="Group not found")
    if payload.group_name is not None:
        grp.group_name = payload.group_name.strip()
    if payload.description is not None:
        grp.description = payload.description.strip()
    if payload.sort_order is not None:
        grp.sort_order = payload.sort_order
    db.commit()
    db.refresh(grp)
    cnt = db.query(Camera).filter(Camera.group_id == grp.id).count()
    return CameraGroupOut(
        id=grp.id,
        group_name=grp.group_name,
        description=grp.description or "",
        sort_order=grp.sort_order,
        camera_count=cnt,
        created_at=grp.created_at,
        updated_at=grp.updated_at,
    )


@router.delete("/{group_id}")
def delete_group(group_id: int, db: Session = Depends(get_db)):
    grp = db.query(CameraGroup).filter(CameraGroup.id == group_id).first()
    if not grp:
        raise HTTPException(status_code=404, detail="Group not found")
    db.delete(grp)
    db.commit()
    return {"deleted": True, "id": group_id}
