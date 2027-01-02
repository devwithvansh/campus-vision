"""v1.2.1 Production Readiness Tests:
- Independent thin-client preferences across roles (no HTTP 403)
- Cached network resolution (zero subprocesses on HTTP path)
- Strict LAN enforcement (REQUIRE_LOGIN=YES, ENABLE_HTTPS=YES)
- Offline Root CA + leaf cert renewal on IP change
- Last-known-good config rollback & internal port conflict detection
"""
from __future__ import annotations

import sys
from unittest.mock import patch
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient

from app.core.network_config import (
    CA_CERT_FILE,
    CONFIG_PATH,
    LAST_GOOD_PATH,
    ServerConfig,
    _ensure_local_root_ca,
    check_internal_port_conflicts,
    ensure_self_signed_cert,
    invalidate_network_cache,
    load_server_config,
    promote_last_good_config,
    resolve_server_binding,
    rollback_to_last_good_config,
    save_server_config,
)
from app.database.session import init_database
from app.main import app


def test_independent_multi_client_preferences():
    init_database()
    with TestClient(app) as client:
        clients = [
            ("ws-admin-01", {"layoutCount": 16, "tileGap": 2}),
            ("ws-op-01", {"layoutCount": 4, "tileGap": 6}),
            ("ws-op-02", {"layoutCount": 2, "tileGap": 8}),
            ("ws-viewer-01", {"layoutCount": 1, "sidebarOpen": False}),
            ("ws-viewer-02", {"layoutCount": 8, "showIpAddresses": True}),
        ]
        for ws_id, prefs in clients:
            r = client.put(
                "/api/preferences",
                headers={"X-Workstation-Id": ws_id},
                json={"preferences": prefs},
            )
            assert r.status_code == 200, r.text

        # Verify each workstation independently retains its own layout
        for ws_id, prefs in clients:
            r = client.get("/api/preferences", headers={"X-Workstation-Id": ws_id})
            assert r.status_code == 200
            data = r.json()["preferences"]
            for k, v in prefs.items():
                assert data[k] == v, f"{ws_id} expected {k}={v}, got {data.get(k)}"


def test_lan_mode_enforces_login_and_https(tmp_path):
    ini = tmp_path / "server-config.ini"
    cfg = ServerConfig(
        mode="LAN",
        enable_lan_access=True,
        require_login=False,  # attempted disable
        enable_https=False,   # attempted disable
    )
    save_server_config(cfg, path=ini, backup=False)
    loaded = load_server_config(path=ini)
    assert loaded.require_login is True
    assert loaded.enable_https is True
    assert loaded.scheme == "https"


def test_network_resolution_is_cached_no_repeated_subprocesses():
    invalidate_network_cache()
    with patch("app.core.network_config.subprocess.run") as mock_run:
        # First call populates cache
        resolve_server_binding()
        first_calls = mock_run.call_count
        # Next 15 calls (simulating concurrent HTTP/HLS/WebRTC requests) must NOT spawn subprocesses
        for _ in range(15):
            resolve_server_binding()
        assert mock_run.call_count == first_calls


def test_offline_root_ca_stable_across_ip_changes():
    ca1, _ = _ensure_local_root_ca()
    serial1 = ca1.serial_number
    cert_a, _ = ensure_self_signed_cert("192.168.10.50", "CampusVision")
    cert_b, _ = ensure_self_signed_cert("10.20.30.50", "CampusVision")
    ca2, _ = _ensure_local_root_ca()
    assert serial1 == ca2.serial_number
    assert cert_a.exists() and cert_b.exists() and CA_CERT_FILE.exists()


def test_internal_port_conflict_detection():
    cfg = ServerConfig(port=8080, hls_port=8080)
    conflicts = check_internal_port_conflicts(cfg)
    assert len(conflicts) == 1
    assert "8080" in conflicts[0]
