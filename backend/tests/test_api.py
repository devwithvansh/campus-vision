"""Backend integration tests for Campus Vision API."""
from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient

from app.core.security import decrypt_credentials, encrypt_credentials, redact_url, validate_camera_address
from app.database.session import init_database
from app.main import app


def test_credential_encryption_and_redaction():
    token = encrypt_credentials("admin", "SuperSecret123!")
    assert "SuperSecret123" not in token
    assert decrypt_credentials(token) == ("admin", "SuperSecret123!")
    assert redact_url("rtsp://admin:pass123@192.168.1.101:554/stream1") == "rtsp://***:***@192.168.1.101:554/stream1"


def test_address_validation():
    assert validate_camera_address("192.168.1.101")[0] is True
    assert validate_camera_address("cam-north.local")[0] is True
    assert validate_camera_address("")[0] is False
    assert validate_camera_address("224.0.0.1")[0] is False


def test_full_api_lifecycle():
    init_database()
    with TestClient(app) as client:
        # Health
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        # Groups seeded
        g = client.get("/api/groups")
        assert g.status_code == 200
        groups = g.json()
        assert len(groups) >= 1
        gid = groups[0]["id"]

        # Create camera
        cam_payload = {
            "camera_name": "Test Gate Cam",
            "ip_address": "192.168.99.201",
            "manufacturer": "Hikvision",
            "group_id": gid,
            "username": "admin",
            "password": "MySecretPassword",
            "rtsp_port": 554,
            "channel": 1,
        }
        c = client.post("/api/cameras", json=cam_payload)
        assert c.status_code == 201, c.text
        created = c.json()
        cam_id = created["id"]
        assert "password" not in created
        assert "MySecretPassword" not in str(created)
        assert created["has_credentials"] is True

        # Duplicate prevented
        dup = client.post("/api/cameras", json=cam_payload)
        assert dup.status_code == 409

        # Update camera
        u = client.put(f"/api/cameras/{cam_id}", json={"camera_name": "Test Gate Cam Updated"})
        assert u.status_code == 200
        assert u.json()["camera_name"] == "Test Gate Cam Updated"

        # Saved View CRUD
        v = client.post(
            "/api/views",
            json={
                "view_name": "Pytest View",
                "layout_type": "custom",
                "layout_configuration": {"rows": 2, "cols": 2},
                "cameras": [{"camera_id": cam_id, "tile_position": 0, "sort_order": 0}],
            },
        )
        assert v.status_code == 201
        view_id = v.json()["id"]
        assert client.delete(f"/api/views/{view_id}").status_code == 200

        # Demo cameras isolated from DB
        d = client.get("/api/demo/cameras?count=8")
        assert d.status_code == 200
        assert len(d.json()["cameras"]) == 8

        # Settings GET/PUT
        s = client.put("/api/settings", json={"settings": {"tile_gap": "4"}})
        assert s.status_code == 200
        assert s.json()["tile_gap"] == "4"

        # Delete test camera so production DB stays clean
        assert client.delete(f"/api/cameras/{cam_id}").status_code == 200


def test_import_preview_and_local_boundary():
    from io import BytesIO
    from openpyxl import Workbook
    with TestClient(app) as client:
        assert client.get('/api/cameras', headers={'origin':'https://other.invalid'}).status_code==403
        book=Workbook()
        book.active.append(['IP address','Camera name'])
        book.active.append(['192.168.1.22','North'])
        buffer=BytesIO()
        book.save(buffer)
        for raw in (buffer.getvalue(),b'192.168.1.22,North'):
            assert client.post('/api/cameras/import/preview',content=raw).json()==['192.168.1.22, North']
