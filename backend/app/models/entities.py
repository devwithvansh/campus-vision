"""Normalized SQLAlchemy ORM models for Campus Vision."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database.session import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CameraGroup(Base):
    __tablename__ = "camera_groups"

    id = Column(Integer, primary_key=True, index=True)
    group_name = Column(String(100), unique=True, nullable=False, index=True)
    description = Column(String(255), default="")
    sort_order = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    cameras = relationship("Camera", back_populates="group")


class Camera(Base):
    __tablename__ = "cameras"

    id = Column(Integer, primary_key=True, index=True)
    camera_name = Column(String(120), nullable=False, index=True)
    ip_address = Column(String(255), nullable=False, index=True)
    hostname = Column(String(255), default="")
    manufacturer = Column(String(80), default="Generic RTSP")
    model = Column(String(120), default="")
    group_id = Column(Integer, ForeignKey("camera_groups.id", ondelete="SET NULL"), nullable=True, index=True)
    location = Column(String(255), default="")
    protocol = Column(String(20), default="RTSP", nullable=False)
    rtsp_port = Column(Integer, default=554, nullable=False)
    onvif_port = Column(Integer, default=80, nullable=False)
    http_port = Column(Integer, default=80, nullable=False)
    channel = Column(Integer, default=1, nullable=False)
    encrypted_credentials = Column(Text, default="")
    main_stream_path = Column(String(512), default="")
    sub_stream_path = Column(String(512), default="")
    custom_stream_configuration = Column(Text, default="")  # JSON string
    preferred_profile = Column(String(32), default="auto", nullable=False)
    transport = Column(String(16), default="TCP", nullable=False)
    connection_timeout = Column(Integer, default=10, nullable=False)
    auto_reconnect = Column(Boolean, default=True, nullable=False)
    enabled = Column(Boolean, default=True, nullable=False)
    resolution = Column(String(32), default="")
    codec = Column(String(32), default="")
    fps = Column(Integer, nullable=True)
    notes = Column(Text, default="")
    last_connected_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    group = relationship("CameraGroup", back_populates="cameras")
    view_assignments = relationship("SavedViewCamera", back_populates="camera", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_cameras_ip_channel", "ip_address", "channel", "rtsp_port"),
    )


class SavedView(Base):
    __tablename__ = "saved_views"

    id = Column(Integer, primary_key=True, index=True)
    view_name = Column(String(120), unique=True, nullable=False, index=True)
    layout_type = Column(String(40), default="smart", nullable=False)  # preset, focus, custom, smart
    layout_configuration = Column(Text, default="{}")  # JSON: rows, cols, count, tiles, gap, etc.
    display_preferences = Column(Text, default="{}")  # JSON: overlays, fit mode, sidebar, etc.
    is_default = Column(Boolean, default=False, nullable=False)
    keyboard_shortcut = Column(String(16), default="")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    cameras = relationship("SavedViewCamera", back_populates="view", cascade="all, delete-orphan")


class SavedViewCamera(Base):
    __tablename__ = "saved_view_cameras"

    id = Column(Integer, primary_key=True, index=True)
    view_id = Column(Integer, ForeignKey("saved_views.id", ondelete="CASCADE"), nullable=False, index=True)
    camera_id = Column(Integer, ForeignKey("cameras.id", ondelete="CASCADE"), nullable=False, index=True)
    tile_position = Column(Integer, default=0, nullable=False)
    tile_geometry = Column(Text, default="{}")  # JSON: row, col, rowSpan, colSpan
    is_pinned = Column(Boolean, default=False, nullable=False)
    stream_profile = Column(String(32), default="auto", nullable=False)
    sort_order = Column(Integer, default=0, nullable=False)

    view = relationship("SavedView", back_populates="cameras")
    camera = relationship("Camera", back_populates="view_assignments")


class SlideshowPlaylist(Base):
    __tablename__ = "slideshow_playlists"

    id = Column(Integer, primary_key=True, index=True)
    playlist_name = Column(String(120), unique=True, nullable=False, index=True)
    rotation_mode = Column(String(40), default="batch", nullable=False)
    rotation_interval = Column(Integer, default=15, nullable=False)
    cameras_per_screen = Column(Integer, default=8, nullable=False)
    transition_type = Column(String(32), default="crossfade", nullable=False)
    repeat_enabled = Column(Boolean, default=True, nullable=False)
    skip_offline = Column(Boolean, default=True, nullable=False)
    configuration = Column(Text, default="{}")  # JSON: pinned ids, source, step, etc.
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    items = relationship("SlideshowItem", back_populates="playlist", cascade="all, delete-orphan")


class SlideshowItem(Base):
    __tablename__ = "slideshow_items"

    id = Column(Integer, primary_key=True, index=True)
    playlist_id = Column(Integer, ForeignKey("slideshow_playlists.id", ondelete="CASCADE"), nullable=False, index=True)
    saved_view_id = Column(Integer, ForeignKey("saved_views.id", ondelete="SET NULL"), nullable=True)
    camera_configuration = Column(Text, default="{}")  # JSON
    duration_seconds = Column(Integer, default=15, nullable=False)
    sort_order = Column(Integer, default=0, nullable=False)

    playlist = relationship("SlideshowPlaylist", back_populates="items")


class ApplicationSetting(Base):
    __tablename__ = "application_settings"

    id = Column(Integer, primary_key=True, index=True)
    setting_key = Column(String(100), unique=True, nullable=False, index=True)
    setting_value = Column(Text, default="", nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class Operator(Base):
    __tablename__ = "operators"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(80), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    permission_level = Column(String(32), default="operator", nullable=False)  # super_admin, operator, view_only
    enabled = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class ClientPreference(Base):
    """Per-user, per-workstation independent monitoring layout & display preferences."""
    __tablename__ = "client_preferences"

    id = Column(Integer, primary_key=True, index=True)
    user_key = Column(String(100), nullable=False, index=True)
    workstation_id = Column(String(100), nullable=False, index=True)
    preferences_json = Column(Text, default="{}", nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    __table_args__ = (
        Index("ix_client_pref_user_ws", "user_key", "workstation_id", unique=True),
    )
