"""Authentication, session management, first-time setup, and role-based user management."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import (
    SESSION_COOKIE,
    auth_is_required,
    clear_failed_logins,
    extract_session_user,
    has_role,
    is_login_throttled,
    normalize_role,
    record_failed_login,
)
from app.core.network_config import load_server_config
from app.core.security import create_access_token, hash_password, verify_password
from app.database.session import get_db
from app.models.entities import Operator
from app.schemas.schemas import LoginRequest

router = APIRouter(prefix="/api/auth", tags=["auth"])


class UserCreateRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=80)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="operator")  # super_admin, operator, view_only


@router.get("/status")
def auth_status(request: Request, db: Session = Depends(get_db)):
    cfg = load_server_config()
    total_users = db.query(Operator).count()
    user = extract_session_user(request)
    return {
        "require_login": cfg.require_login,
        "setup_needed": total_users == 0,
        "authenticated": user is not None,
        "user": user,
        "mode": "LAN" if cfg.is_lan_enabled else "LOCAL",
    }


def _set_session_cookie(response: Response, token: str) -> None:
    cfg = load_server_config()
    max_age = cfg.session_timeout_minutes * 60
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        max_age=max_age,
        httponly=True,
        samesite="lax",
        secure=cfg.enable_https,
        path="/",
    )


@router.post("/setup")
def setup_first_admin(payload: UserCreateRequest, response: Response, db: Session = Depends(get_db)):
    total = db.query(Operator).count()
    if total > 0:
        raise HTTPException(
            status_code=403,
            detail="Initial administrator account already exists. Please sign in.",
        )
    username = payload.username.strip()
    op = Operator(
        username=username,
        password_hash=hash_password(payload.password),
        permission_level="super_admin",
        enabled=True,
    )
    db.add(op)
    db.commit()
    cfg = load_server_config()
    token = create_access_token(
        {"sub": op.username, "role": "super_admin"},
        expires_in=cfg.session_timeout_minutes * 60,
    )
    _set_session_cookie(response, token)
    return {"username": op.username, "role": "super_admin", "token": token}


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    if is_login_throttled(client_ip):
        raise HTTPException(
            status_code=429,
            detail="Too many failed login attempts. Wait 5 minutes and try again.",
        )
    op = db.query(Operator).filter(Operator.username == payload.username.strip()).first()
    if not op or not op.enabled or not verify_password(payload.password, op.password_hash):
        record_failed_login(client_ip)
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    clear_failed_logins(client_ip)
    role = normalize_role(op.permission_level)
    cfg = load_server_config()
    token = create_access_token(
        {"sub": op.username, "role": role},
        expires_in=cfg.session_timeout_minutes * 60,
    )
    _set_session_cookie(response, token)
    return {"username": op.username, "role": role, "token": token}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(key=SESSION_COOKIE, path="/")
    return {"logged_out": True}


@router.get("/users")
def list_users(request: Request, db: Session = Depends(get_db)) -> List[dict]:
    if auth_is_required() and not has_role(extract_session_user(request), "super_admin"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    rows = db.query(Operator).order_by(Operator.username.asc()).all()
    return [
        {
            "id": u.id,
            "username": u.username,
            "role": normalize_role(u.permission_level),
            "enabled": u.enabled,
            "created_at": u.created_at,
        }
        for u in rows
    ]


@router.post("/users", status_code=201)
def create_user(payload: UserCreateRequest, request: Request, db: Session = Depends(get_db)):
    if auth_is_required() and not has_role(extract_session_user(request), "super_admin"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    username = payload.username.strip()
    if db.query(Operator).filter(Operator.username == username).first():
        raise HTTPException(status_code=409, detail="Username already exists.")
    role = normalize_role(payload.role)
    op = Operator(
        username=username,
        password_hash=hash_password(payload.password),
        permission_level=role,
        enabled=True,
    )
    db.add(op)
    db.commit()
    db.refresh(op)
    return {"id": op.id, "username": op.username, "role": role, "enabled": op.enabled}


@router.delete("/users/{user_id}")
def delete_user(user_id: int, request: Request, db: Session = Depends(get_db)):
    if auth_is_required() and not has_role(extract_session_user(request), "super_admin"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    op = db.query(Operator).filter(Operator.id == user_id).first()
    if not op:
        raise HTTPException(status_code=404, detail="User not found")
    db.delete(op)
    db.commit()
    return {"deleted": True, "id": user_id}
