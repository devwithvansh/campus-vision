"""SQLAlchemy database session management (SQLite default, PostgreSQL ready)."""
from __future__ import annotations

from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

settings.ensure_directories()

_is_sqlite = settings.DATABASE_URL.startswith("sqlite")
_connect_args = {"check_same_thread": False, "timeout": 30} if _is_sqlite else {}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=_connect_args,
    pool_pre_ping=True,
    future=True,
)

if _is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.execute("PRAGMA busy_timeout=30000")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_database() -> None:
    """Create tables if not present and seed default settings (never fake cameras)."""
    from app.models import entities  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _seed_defaults()


def _seed_defaults() -> None:
    from app.models.entities import ApplicationSetting, CameraGroup

    db = SessionLocal()
    try:
        # Default camera groups (empty cameras - production DB has zero fake cameras)
        if db.query(CameraGroup).count() == 0:
            default_groups = [
                ("Main Gate", "Primary campus entrance and exit gates", 0),
                ("Parking", "Campus parking zones and bays", 1),
                ("Perimeter", "Boundary and secondary gates", 2),
                ("Buildings", "Academic and administration blocks", 3),
                ("Roads", "Internal campus roads and service lanes", 4),
            ]
            for name, desc, order in default_groups:
                db.add(CameraGroup(group_name=name, description=desc, sort_order=order))

        # Default application settings
        default_settings = {
            "app_name": "CAMPUS VISION",
            "organization_name": "Campus Security Control Room",
            "theme": "dark",
            "tile_gap": "6",
            "tile_radius": "8",
            "tile_borders": "true",
            "show_camera_names": "true",
            "show_ip_addresses": "false",
            "show_timestamps": "true",
            "show_live_indicators": "true",
            "show_resolution": "false",
            "show_fps": "false",
            "auto_hide_controls": "true",
            "overlay_opacity": "85",
            "video_fit_mode": "fit",
            "default_stream_quality": "auto",
            "preferred_protocol": "webrtc",
            "connection_timeout": "10",
            "auto_reconnect": "true",
            "max_retry_delay": "60",
            "prefer_substream_in_grid": "true",
            "prefer_main_in_fullscreen": "true",
            "default_rotation_interval": "15",
            "default_cameras_per_screen": "8",
            "default_rotation_mode": "batch",
            "default_transition": "crossfade",
            "skip_offline_cameras": "true",
            "pause_on_interaction": "true",
            "loop_slideshow": "true",
            "date_format": "DD MMM YYYY",
            "time_format": "24h",
            "restore_previous_session": "true",
            "demo_mode": "false",
            "demo_camera_count": "24",
            "sidebar_open": "false",
        }
        existing_keys = {
            row.setting_key for row in db.query(ApplicationSetting.setting_key).all()
        }
        for key, value in default_settings.items():
            if key not in existing_keys:
                db.add(ApplicationSetting(setting_key=key, setting_value=value))
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
