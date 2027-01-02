"""Tests for server-config.ini, LAN access control, HTTPS certs, auth roles, and same-origin URLs."""
from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.network_config import (
    ServerConfig,
    ensure_self_signed_cert,
    is_client_ip_allowed,
    is_host_allowed,
    load_server_config,
    resolve_server_binding,
    save_server_config,
    validate_ip_string,
    validate_subnet_list,
)
from app.services.streaming_service.mediamtx import mediamtx_service


def test_server_config_roundtrip(tmp_path):
    ini = tmp_path / "server-config.ini"
    cfg = ServerConfig(
        mode="LAN",
        ip_mode="MANUAL",
        server_ip="192.168.1.100",
        port=9000,
        allowed_subnets=["192.168.1.0/24", "10.20.30.0/24"],
        enable_lan_access=True,
        require_login=True,
        enable_https=True,
    )
    save_server_config(cfg, path=ini, backup=False)
    loaded = load_server_config(path=ini)
    assert loaded.mode == "LAN"
    assert loaded.ip_mode == "MANUAL"
    assert loaded.server_ip == "192.168.1.100"
    assert loaded.port == 9000
    assert loaded.enable_lan_access is True
    assert loaded.require_login is True
    assert loaded.enable_https is True
    assert loaded.allowed_subnets == ["192.168.1.0/24", "10.20.30.0/24"]


def test_ip_and_subnet_validation():
    assert validate_ip_string("192.168.1.100")[0] is True
    assert validate_ip_string("0.0.0.0")[0] is False
    assert validate_ip_string("999.1.1.1")[0] is False
    assert validate_subnet_list(["192.168.1.0/24"])[0] is True
    assert validate_subnet_list(["bad-cidr"])[0] is False


def test_subnet_and_host_enforcement():
    local_cfg = ServerConfig(mode="LOCAL", enable_lan_access=False)
    assert is_client_ip_allowed("127.0.0.1", local_cfg) is True
    assert is_client_ip_allowed("192.168.1.50", local_cfg) is False
    assert is_host_allowed("127.0.0.1", local_cfg) is True
    assert is_host_allowed("192.168.1.100", local_cfg) is False

    lan_cfg = ServerConfig(
        mode="LAN",
        enable_lan_access=True,
        allowed_subnets=["192.168.1.0/24"],
        allow_localhost=True,
    )
    assert is_client_ip_allowed("192.168.1.55", lan_cfg) is True
    assert is_client_ip_allowed("10.0.0.5", lan_cfg) is False
    assert is_host_allowed("192.168.1.100", lan_cfg, advertised_ip="192.168.1.100") is True


def test_invalid_manual_ip_falls_back_to_localhost():
    cfg = ServerConfig(mode="LAN", ip_mode="MANUAL", server_ip="203.0.113.250", enable_lan_access=True)
    res = resolve_server_binding(cfg)
    assert res["mode"] == "LOCAL"
    assert res["bind_host"] == "127.0.0.1"
    assert any("not assigned" in w for w in res["warnings"])


def test_same_origin_stream_urls():
    urls = mediamtx_service.build_client_stream_urls(7, "sub", host="192.168.1.100")
    assert urls["webrtc_url"] == "/media/webrtc/cam_7_sub/whep"
    assert urls["hls_url"] == "/media/hls/cam_7_sub/index.m3u8"
    assert "127.0.0.1:8888" not in urls["hls_url"]


def test_self_signed_cert_generation():
    cert, key = ensure_self_signed_cert("192.168.1.100", "CampusVision")
    assert cert.exists() and key.exists()
    assert b"BEGIN CERTIFICATE" in cert.read_bytes()
