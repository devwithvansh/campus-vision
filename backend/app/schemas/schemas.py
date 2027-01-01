"""Pydantic request/response schemas for Campus Vision API.

Camera passwords are NEVER included in response models.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


# -------------------- Camera Groups --------------------

class CameraGroupBase(BaseModel):
    group_name: str = Field(..., min_length=1, max_length=100)
    description: str = Field(default="", max_length=255)
    sort_order: int = 0


class CameraGroupCreate(CameraGroupBase):
    pass


class CameraGroupUpdate(BaseModel):
    group_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    description: Optional[str] = Field(default=None, max_length=255)
    sort_order: Optional[int] = None


class CameraGroupOut(CameraGroupBase):
    id: int
    camera_count: int = 0
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# -------------------- Cameras --------------------

class CameraBase(BaseModel):
    camera_name: str = Field(..., min_length=1, max_length=120)
    ip_address: str = Field(..., min_length=1, max_length=255)
    hostname: str = ""
    manufacturer: str = "Generic RTSP"
    model: str = ""
    group_id: Optional[int] = None
    location: str = ""
    protocol: str = "RTSP"
    rtsp_port: int = Field(default=554, ge=1, le=65535)
    onvif_port: int = Field(default=80, ge=1, le=65535)
    http_port: int = Field(default=80, ge=1, le=65535)
    channel: int = Field(default=1, ge=1, le=256)
    main_stream_path: str = ""
    sub_stream_path: str = ""
    custom_stream_url: Optional[str] = None
    preferred_profile: str = "auto"
    transport: str = "TCP"
    connection_timeout: int = Field(default=10, ge=2, le=120)
    auto_reconnect: bool = True
    enabled: bool = True
    notes: str = ""


class CameraCreate(CameraBase):
    username: str = ""
    password: str = ""
    resolution: str = ""
    codec: str = ""
    fps: Optional[int] = None
    allow_duplicate: bool = False


class CameraUpdate(BaseModel):
    camera_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    ip_address: Optional[str] = Field(default=None, min_length=1, max_length=255)
    hostname: Optional[str] = None
    manufacturer: Optional[str] = None
    model: Optional[str] = None
    group_id: Optional[int] = None
    location: Optional[str] = None
    protocol: Optional[str] = None
    rtsp_port: Optional[int] = Field(default=None, ge=1, le=65535)
    onvif_port: Optional[int] = Field(default=None, ge=1, le=65535)
    http_port: Optional[int] = Field(default=None, ge=1, le=65535)
    channel: Optional[int] = Field(default=None, ge=1, le=256)
    username: Optional[str] = None
    password: Optional[str] = None
    clear_credentials: bool = False
    main_stream_path: Optional[str] = None
    sub_stream_path: Optional[str] = None
    custom_stream_url: Optional[str] = None
    preferred_profile: Optional[str] = None
    transport: Optional[str] = None
    connection_timeout: Optional[int] = Field(default=None, ge=2, le=120)
    auto_reconnect: Optional[bool] = None
    enabled: Optional[bool] = None
    resolution: Optional[str] = None
    codec: Optional[str] = None
    fps: Optional[int] = None
    notes: Optional[str] = None


class CameraOut(BaseModel):
    id: int
    camera_name: str
    ip_address: str
    hostname: str = ""
    manufacturer: str = "Generic RTSP"
    model: str = ""
    group_id: Optional[int] = None
    group_name: Optional[str] = None
    location: str = ""
    protocol: str = "RTSP"
    rtsp_port: int = 554
    onvif_port: int = 80
    http_port: int = 80
    channel: int = 1
    has_credentials: bool = False
    username_hint: str = ""
    main_stream_path: str = ""
    sub_stream_path: str = ""
    has_custom_stream_url: bool = False
    preferred_profile: str = "auto"
    transport: str = "TCP"
    connection_timeout: int = 10
    auto_reconnect: bool = True
    enabled: bool = True
    resolution: str = ""
    codec: str = ""
    fps: Optional[int] = None
    notes: str = ""
    status: str = "offline"
    status_message: str = ""
    retry_in_seconds: Optional[int] = None
    last_connected_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class CameraTestRequest(BaseModel):
    ip_address: str
    camera_name: str = ""
    manufacturer: str = "Generic RTSP"
    username: str = ""
    password: str = ""
    protocol: str = "RTSP"
    rtsp_port: int = 554
    onvif_port: int = 80
    http_port: int = 80
    channel: int = 1
    main_stream_path: str = ""
    sub_stream_path: str = ""
    custom_stream_url: Optional[str] = None
    transport: str = "TCP"
    connection_timeout: int = 8


class TestStage(BaseModel):
    key: str
    label: str
    status: str  # pending, running, ok, error, skipped
    detail: str = ""


class CameraTestResult(BaseModel):
    success: bool
    status: str
    error_code: str = ""
    message: str
    detected_manufacturer: str = ""
    detected_model: str = ""
    detected_resolution: str = ""
    detected_codec: str = ""
    detected_fps: Optional[int] = None
    main_stream_path: str = ""
    sub_stream_path: str = ""
    profiles: List[Dict[str, Any]] = Field(default_factory=list)
    preview_url: Optional[str] = None
    stages: List[TestStage] = Field(default_factory=list)


class BulkImportItem(BaseModel):
    camera_name: str
    ip_address: str
    manufacturer: str = "Generic RTSP"
    group_id: Optional[int] = None
    username: str = ""
    password: str = ""
    rtsp_port: int = 554
    onvif_port: int = 80
    channel: int = 1
    main_stream_path: str = ""
    sub_stream_path: str = ""


class BulkImportRequest(BaseModel):
    cameras: List[BulkImportItem]
    skip_duplicates: bool = True


# -------------------- Saved Views --------------------

class SavedViewCameraItem(BaseModel):
    camera_id: int
    tile_position: int = 0
    tile_geometry: Dict[str, Any] = Field(default_factory=dict)
    is_pinned: bool = False
    stream_profile: str = "auto"
    sort_order: int = 0


class SavedViewCreate(BaseModel):
    view_name: str = Field(..., min_length=1, max_length=120)
    layout_type: str = "smart"
    layout_configuration: Dict[str, Any] = Field(default_factory=dict)
    display_preferences: Dict[str, Any] = Field(default_factory=dict)
    is_default: bool = False
    keyboard_shortcut: str = ""
    cameras: List[SavedViewCameraItem] = Field(default_factory=list)


class SavedViewUpdate(BaseModel):
    view_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    layout_type: Optional[str] = None
    layout_configuration: Optional[Dict[str, Any]] = None
    display_preferences: Optional[Dict[str, Any]] = None
    is_default: Optional[bool] = None
    keyboard_shortcut: Optional[str] = None
    cameras: Optional[List[SavedViewCameraItem]] = None


class SavedViewOut(BaseModel):
    id: int
    view_name: str
    layout_type: str
    layout_configuration: Dict[str, Any] = Field(default_factory=dict)
    display_preferences: Dict[str, Any] = Field(default_factory=dict)
    is_default: bool = False
    keyboard_shortcut: str = ""
    cameras: List[SavedViewCameraItem] = Field(default_factory=list)
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


# -------------------- Slideshows --------------------

class SlideshowItemSchema(BaseModel):
    saved_view_id: Optional[int] = None
    camera_configuration: Dict[str, Any] = Field(default_factory=dict)
    duration_seconds: int = 15
    sort_order: int = 0


class SlideshowCreate(BaseModel):
    playlist_name: str = Field(..., min_length=1, max_length=120)
    rotation_mode: str = "batch"
    rotation_interval: int = Field(default=15, ge=3, le=3600)
    cameras_per_screen: int = Field(default=8, ge=1, le=64)
    transition_type: str = "crossfade"
    repeat_enabled: bool = True
    skip_offline: bool = True
    configuration: Dict[str, Any] = Field(default_factory=dict)
    items: List[SlideshowItemSchema] = Field(default_factory=list)


class SlideshowUpdate(BaseModel):
    playlist_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    rotation_mode: Optional[str] = None
    rotation_interval: Optional[int] = Field(default=None, ge=3, le=3600)
    cameras_per_screen: Optional[int] = Field(default=None, ge=1, le=64)
    transition_type: Optional[str] = None
    repeat_enabled: Optional[bool] = None
    skip_offline: Optional[bool] = None
    configuration: Optional[Dict[str, Any]] = None
    items: Optional[List[SlideshowItemSchema]] = None


class SlideshowOut(BaseModel):
    id: int
    playlist_name: str
    rotation_mode: str
    rotation_interval: int
    cameras_per_screen: int
    transition_type: str
    repeat_enabled: bool
    skip_offline: bool
    configuration: Dict[str, Any] = Field(default_factory=dict)
    items: List[SlideshowItemSchema] = Field(default_factory=list)
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


# -------------------- Settings & Auth --------------------

class SettingsUpdate(BaseModel):
    settings: Dict[str, Any]


class OperatorCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=80)
    password: str = Field(..., min_length=6, max_length=128)
    permission_level: str = "admin"


class LoginRequest(BaseModel):
    username: str
    password: str
