"""In-memory camera health monitoring with exponential backoff and WebSocket broadcasts."""
from __future__ import annotations

import asyncio
import logging
import random
import time
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.core.config import settings
from app.database.session import SessionLocal
from app.models.entities import Camera
from app.services.streaming_service.frames import decode
from app.services.streaming_service.mediamtx import mediamtx_service as gateway
from app.websocket.manager import ws_manager

logger = logging.getLogger(__name__)


class CameraHealthMonitor:
    def __init__(self) -> None:
        self._statuses: Dict[int, Dict[str, Any]] = {}
        self._task: Optional[asyncio.Task] = None
        self._running = False

    def get_status(self, camera_id: int) -> Dict[str, Any]:
        return self._statuses.get(
            camera_id,
            {
                "status": "offline",
                "status_message": "Not checked yet",
                "retry_in_seconds": None,
                "failures": 0,
                "next_retry_at": 0.0,
            },
        )

    def set_status(
        self,
        camera_id: int,
        status: str,
        message: str = "",
        retry_in: Optional[int] = None,
        failures: Optional[int] = None,
    ) -> None:
        prev = self._statuses.get(camera_id, {})
        fail_count = failures if failures is not None else prev.get("failures", 0)
        next_retry = time.time() + retry_in if retry_in else 0.0
        self._statuses[camera_id] = {
            "camera_id": camera_id,
            "status": status,
            "status_message": message,
            "retry_in_seconds": retry_in,
            "failures": fail_count,
            "next_retry_at": next_retry,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }

    def get_all_statuses(self) -> Dict[int, Dict[str, Any]]:
        return dict(self._statuses)

    async def check_single_camera(self, camera_id: int, automatic=False) -> Dict[str, Any]:
        db = SessionLocal()
        try:
            cam = db.query(Camera).filter(Camera.id == camera_id).first()
            if not cam:
                return {"status": "offline", "status_message": "Camera not found"}
            if not cam.enabled:
                self.set_status(cam.id, "disabled", "Camera disabled", retry_in=None, failures=0)
                await ws_manager.broadcast("camera-status", {"type": "camera_status", **self._statuses[cam.id]})
                return self._statuses[cam.id]

            if not cam.auto_reconnect and self.get_status(cam.id).get('failures') and automatic:
                return self.get_status(cam.id)
            ok = False
            err = 'No decoded frame'
            if not await gateway.is_running():
                err = 'Streaming gateway unavailable'
            else:
                for profile in ('sub','main'):
                    if await gateway.register_camera_path(cam,profile):
                        path = gateway.get_stream_path_name(cam.id,profile)
                        if await decode(gateway.find_ffmpeg(),path):
                            ok = True
                            break
            db.refresh(cam)
            if not cam.enabled:
                return self.get_status(cam.id)
            if ok:
                cam.last_connected_at = datetime.now(timezone.utc)
                db.commit()
                self.set_status(cam.id, "online", "Connected", retry_in=None, failures=0)
            else:
                prev = self.get_status(cam.id)
                fails = int(prev.get("failures", 0)) + 1
                backoff = min(60, int((2 ** min(fails, 5)) * 2 + random.uniform(0, 2)))
                self.set_status(
                    cam.id,
                    "offline",
                    f"Unreachable ({err or 'timeout'})",
                    retry_in=backoff,
                    failures=fails,
                )
            await ws_manager.broadcast("camera-status", {"type": "camera_status", **self._statuses[cam.id]})
            return self._statuses[cam.id]
        finally:
            db.close()

    async def _loop(self) -> None:
        while self._running:
            try:
                db = SessionLocal()
                try:
                    cams = db.query(Camera).all()
                    cam_ids = [c.id for c in cams if c.enabled]
                    disabled_ids = [c.id for c in cams if not c.enabled]
                finally:
                    db.close()

                for did in disabled_ids:
                    if self.get_status(did).get("status") != "disabled":
                        self.set_status(did, "disabled", "Camera disabled", retry_in=None, failures=0)

                now = time.time()
                due = [cid for cid in cam_ids if self.get_status(cid).get("next_retry_at",0)<=now]
                for offset in range(0,len(due),4):
                    await asyncio.gather(*(self.check_single_camera(cid,True) for cid in due[offset:offset+4]))

                await ws_manager.broadcast(
                    "system-status",
                    {
                        "type": "summary",
                        "total": len(cam_ids) + len(disabled_ids),
                        "online": sum(1 for cid in cam_ids if self.get_status(cid).get("status") == "online"),
                        "offline": sum(1 for cid in cam_ids if self.get_status(cid).get("status") != "online"),
                    },
                )
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.debug("Health monitor loop error: %s", exc)
            await asyncio.sleep(max(settings.HEALTH_CHECK_INTERVAL, 5))

    def start(self) -> None:
        if not self._running:
            self._running = True
            self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None


health_monitor = CameraHealthMonitor()
