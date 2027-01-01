"""Camera protocol presets, ONVIF SOAP discovery, and real RTSP connection probing.

Security guarantees:
- Only connects to the explicit IP/hostname provided by the authorized operator.
- Never performs network scanning or password guessing.
- Never uses default credential lists.
- Never logs or returns plaintext passwords in error messages.
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import os
import re
import shutil
import socket
import subprocess
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote, urlsplit

import httpx

from app.core.config import settings
from app.core.security import redact_text, validate_camera_address, validate_stream_url
from app.schemas.schemas import CameraTestRequest, CameraTestResult, TestStage

# Manufacturer RTSP path templates (editable in UI, never hardcoded forever)
MANUFACTURER_PRESETS: Dict[str, Dict[str, str]] = {
    "Hikvision": {
        "main": "/Streaming/Channels/{ch}01",
        "sub": "/Streaming/Channels/{ch}02",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
    "Dahua": {
        "main": "/cam/realmonitor?channel={ch}&subtype=0",
        "sub": "/cam/realmonitor?channel={ch}&subtype=1",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
    "CP Plus": {
        "main": "/cam/realmonitor?channel={ch}&subtype=0",
        "sub": "/cam/realmonitor?channel={ch}&subtype=1",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
    "Axis": {
        "main": "/axis-media/media.amp?camera={ch}",
        "sub": "/axis-media/media.amp?camera={ch}&resolution=640x360",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
    "Uniview": {
        "main": "/unicast/c{ch}/s0/live",
        "sub": "/unicast/c{ch}/s1/live",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
    "Generic ONVIF": {
        "main": "/stream1",
        "sub": "/stream2",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
    "Generic RTSP": {
        "main": "/stream1",
        "sub": "/stream2",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
    "Custom IP Camera": {
        "main": "/live",
        "sub": "/live_sub",
        "default_rtsp_port": "554",
        "default_onvif_port": "80",
    },
}


def get_default_paths(manufacturer: str, channel: int = 1) -> Tuple[str, str]:
    preset = MANUFACTURER_PRESETS.get(manufacturer, MANUFACTURER_PRESETS["Generic RTSP"])
    return (
        preset["main"].format(ch=channel),
        preset["sub"].format(ch=channel),
    )


def build_rtsp_url(
    ip_address: str,
    rtsp_port: int = 554,
    path: str = "/stream1",
    username: str = "",
    password: str = "",
    protocol: str = "RTSP",
) -> str:
    scheme = "rtsps" if protocol.upper() == "RTSPS" else "rtsp"
    norm_path = path if path.startswith("/") else f"/{path}"
    auth = ""
    if username or password:
        u = quote(username, safe="")
        p = quote(password, safe="")
        auth = f"{u}:{p}@"
    host = f"[{ip_address}]" if ":" in ip_address and not ip_address.startswith("[") else ip_address
    return f"{scheme}://{auth}{host}:{rtsp_port}{norm_path}"


def _ws_security_header(username: str, password: str) -> str:
    if not username and not password:
        return ""
    nonce_raw = os.urandom(16)
    nonce_b64 = base64.b64encode(nonce_raw).decode("ascii")
    created = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    digest_raw = hashlib.sha1(nonce_raw + created.encode("utf-8") + password.encode("utf-8")).digest()
    digest_b64 = base64.b64encode(digest_raw).decode("ascii")
    return f"""
    <s:Header>
      <Security s:mustUnderstand="1" xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
        <UsernameToken>
          <Username>{username}</Username>
          <Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">{digest_b64}</Password>
          <Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">{nonce_b64}</Nonce>
          <Created xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">{created}</Created>
        </UsernameToken>
      </Security>
    </s:Header>"""


async def _onvif_soap_call(url: str, body_xml: str, username: str, password: str, timeout: float = 4.0) -> Tuple[int, str]:
    envelope = f"""<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">
  {_ws_security_header(username, password)}
  <s:Body>{body_xml}</s:Body>
</s:Envelope>"""
    headers = {"Content-Type": "application/soap+xml; charset=utf-8"}
    async with httpx.AsyncClient(trust_env=False,timeout=timeout, verify=False) as client:
        resp = await client.post(url, content=envelope.encode("utf-8"), headers=headers)
        return resp.status_code, resp.text


async def probe_onvif(
    ip_address: str, onvif_port: int, username: str, password: str, timeout: float = 4.0
) -> Dict[str, Any]:
    """Attempt real ONVIF GetDeviceInformation + GetProfiles + GetStreamUri."""
    result: Dict[str, Any] = {"supported": False, "auth_failed": False, "profiles": []}
    device_url = f"http://{ip_address}:{onvif_port}/onvif/device_service"
    try:
        status, text = await _onvif_soap_call(
            device_url,
            '<GetDeviceInformation xmlns="http://www.onvif.org/ver10/device/wsdl"/>',
            username,
            password,
            timeout=timeout,
        )
        if status in (401, 403):
            result["auth_failed"] = True
            return result
        if status == 200:
            result["supported"] = True
            for tag, key in (("Manufacturer", "manufacturer"), ("Model", "model")):
                m = re.search(rf"<[^>]*{tag}[^>]*>([^<]+)</", text)
                if m:
                    result[key] = m.group(1).strip()

            # Try GetProfiles on media service
            media_url = f"http://{ip_address}:{onvif_port}/onvif/media_service"
            p_status, p_text = await _onvif_soap_call(
                media_url,
                '<GetProfiles xmlns="http://www.onvif.org/ver10/media/wsdl"/>',
                username,
                password,
                timeout=timeout,
            )
            if p_status == 200:
                tokens = re.findall(r'Profiles[^>]+token="([^"]+)"', p_text)
                for idx, tok in enumerate(tokens[:4]):
                    u_status, u_text = await _onvif_soap_call(
                        media_url,
                        f'<GetStreamUri xmlns="http://www.onvif.org/ver10/media/wsdl">'
                        f'<StreamSetup><Stream xmlns="http://www.onvif.org/ver10/schema">RTP-Unicast</Stream>'
                        f'<Transport xmlns="http://www.onvif.org/ver10/schema"><Protocol>RTSP</Protocol></Transport></StreamSetup>'
                        f'<ProfileToken>{tok}</ProfileToken></GetStreamUri>',
                        username,
                        password,
                        timeout=timeout,
                    )
                    uri = ""
                    if u_status == 200:
                        um = re.search(r"<[^>]*Uri[^>]*>([^<]+)</", u_text)
                        if um:
                            uri = um.group(1).strip()
                    result["profiles"].append({
                        "token": tok,
                        "name": "Main Stream" if idx == 0 else f"Profile {idx + 1}",
                        "uri_path": urlsplit(uri).path + (f"?{urlsplit(uri).query}" if urlsplit(uri).query else "") if uri else "",
                    })
    except Exception:
        pass
    return result


def check_tcp_port(host: str, port: int, timeout: float = 3.0) -> Tuple[bool, str]:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True, ""
    except socket.timeout:
        return False, "timeout"
    except ConnectionRefusedError:
        return False, "refused"
    except OSError as exc:
        return False, redact_text(str(exc))


def rtsp_describe_probe(
    ip_address: str,
    rtsp_port: int,
    path: str,
    username: str = "",
    password: str = "",
    timeout: float = 4.0,
) -> Dict[str, Any]:
    """Perform a lightweight real RTSP OPTIONS/DESCRIBE check without credentials in logs."""
    norm_path = path if path.startswith("/") else f"/{path}"
    target = f"rtsp://{ip_address}:{rtsp_port}{norm_path}"
    req = (
        f"DESCRIBE {target} RTSP/1.0\r\n"
        f"CSeq: 1\r\n"
        f"Accept: application/sdp\r\n"
        f"User-Agent: CampusVision/1.0\r\n\r\n"
    )
    try:
        with socket.create_connection((ip_address, rtsp_port), timeout=timeout) as sock:
            sock.settimeout(timeout)
            sock.sendall(req.encode("ascii"))
            data = sock.recv(4096).decode("utf-8", errors="ignore")
            if not data:
                return {"ok": False, "code": 0, "error": "empty_response"}
            first_line = data.splitlines()[0]
            m = re.search(r"RTSP/\d\.\d\s+(\d{3})", first_line)
            code = int(m.group(1)) if m else 0
            if code == 401:
                if username or password:
                    # Send basic auth header attempt
                    creds = base64.b64encode(f"{username}:{password}".encode("utf-8")).decode("ascii")
                    req_auth = (
                        f"DESCRIBE {target} RTSP/1.0\r\n"
                        f"CSeq: 2\r\n"
                        f"Authorization: Basic {creds}\r\n"
                        f"Accept: application/sdp\r\n"
                        f"User-Agent: CampusVision/1.0\r\n\r\n"
                    )
                    sock.sendall(req_auth.encode("ascii"))
                    data2 = sock.recv(4096).decode("utf-8", errors="ignore")
                    first2 = data2.splitlines()[0] if data2 else ""
                    m2 = re.search(r"RTSP/\d\.\d\s+(\d{3})", first2)
                    code2 = int(m2.group(1)) if m2 else 0
                    if code2 == 200:
                        return _parse_sdp_info(data2)
                    if code2 == 401:
                        return {"ok": False, "code": 401, "error": "auth_failed"}
                    if code2 == 404:
                        return {"ok": False, "code": 404, "error": "not_found"}
                    return {"ok": False, "code": code2, "error": "auth_required"}
                return {"ok": False, "code": 401, "error": "auth_required"}
            if code == 200:
                return _parse_sdp_info(data)
            if code == 404:
                return {"ok": False, "code": 404, "error": "not_found"}
            return {"ok": False, "code": code, "error": f"rtsp_{code}"}
    except socket.timeout:
        return {"ok": False, "code": 0, "error": "timeout"}
    except OSError as exc:
        return {"ok": False, "code": 0, "error": redact_text(str(exc))}


def _parse_sdp_info(sdp: str) -> Dict[str, Any]:
    codec = ""
    if re.search(r"H265|HEVC", sdp, re.IGNORECASE):
        codec = "H.265"
    elif re.search(r"H264", sdp, re.IGNORECASE):
        codec = "H.264"
    elif re.search(r"JPEG", sdp, re.IGNORECASE):
        codec = "MJPEG"
    fps = None
    m_fps = re.search(r"a=framerate:([\d.]+)", sdp, re.IGNORECASE)
    if m_fps:
        try:
            fps = int(float(m_fps.group(1)))
        except ValueError:
            pass
    return {"ok": True, "code": 200, "codec": codec, "fps": fps}


def find_ffprobe_binary() -> Optional[str]:
    bundled = settings.FFMPEG_DIR / "ffprobe.exe"
    if bundled.exists():
        return str(bundled)
    return shutil.which("ffprobe")


async def run_camera_connection_test(req: CameraTestRequest) -> CameraTestResult:
    """Execute a real multi-stage connection test against the specified camera."""
    stages: List[TestStage] = []
    addr = req.ip_address.strip()

    # Stage 1: Validate address
    ok, err = validate_camera_address(addr)
    if not ok:
        stages.append(TestStage(key="validate", label="Validating camera address", status="error", detail=err))
        return CameraTestResult(
            success=False,
            status="invalid_address",
            error_code="INVALID_ADDRESS",
            message=err,
            stages=stages,
        )
    if req.custom_stream_url:
        u_ok, u_err = validate_stream_url(req.custom_stream_url)
        if not u_ok:
            stages.append(TestStage(key="validate", label="Validating camera address", status="error", detail=u_err))
            return CameraTestResult(
                success=False,
                status="invalid_url",
                error_code="INVALID_URL",
                message=u_err,
                stages=stages,
            )
    stages.append(TestStage(key="validate", label="Validating camera address", status="ok", detail=addr))

    timeout = min(max(float(req.connection_timeout or 8), 2.0), 15.0)
    main_path, sub_path = get_default_paths(req.manufacturer, req.channel)
    if req.main_stream_path:
        main_path = req.main_stream_path
    if req.sub_stream_path:
        sub_path = req.sub_stream_path

    # Stage 2: TCP reachability check
    rtsp_ok, rtsp_err = await asyncio.to_thread(check_tcp_port, addr, req.rtsp_port, min(timeout, 4.0))
    onvif_port_ok, _ = await asyncio.to_thread(check_tcp_port, addr, req.onvif_port, min(timeout, 3.0))

    if not rtsp_ok and not onvif_port_ok:
        detail = "Connection timed out" if rtsp_err == "timeout" else f"Port {req.rtsp_port} unreachable ({rtsp_err})"
        stages.append(TestStage(key="connect", label="Connecting to camera", status="error", detail=detail))
        return CameraTestResult(
            success=False,
            status="offline",
            error_code="CAMERA_UNREACHABLE",
            message=f"Camera unreachable at {addr}:{req.rtsp_port}. Verify the IP address, power, and campus network connectivity.",
            main_stream_path=main_path,
            sub_stream_path=sub_path,
            stages=stages,
        )
    stages.append(TestStage(
        key="connect",
        label="Connecting to camera",
        status="ok",
        detail=f"RTSP port {req.rtsp_port}: {'open' if rtsp_ok else 'closed'}, ONVIF port {req.onvif_port}: {'open' if onvif_port_ok else 'closed'}",
    ))

    # Stage 3: ONVIF discovery (if port open)
    detected_mfg = req.manufacturer
    detected_model = ""
    profiles: List[Dict[str, Any]] = []
    if onvif_port_ok:
        onvif_res = await probe_onvif(addr, req.onvif_port, req.username, req.password, timeout=min(timeout, 4.0))
        if onvif_res.get("auth_failed"):
            stages.append(TestStage(key="auth", label="Authenticating", status="error", detail="Invalid ONVIF credentials"))
            return CameraTestResult(
                success=False,
                status="auth_error",
                error_code="AUTH_FAILED",
                message="Authentication failed. Check the camera username and password.",
                stages=stages,
            )
        if onvif_res.get("supported"):
            detected_mfg = onvif_res.get("manufacturer") or detected_mfg
            detected_model = onvif_res.get("model") or ""
            profiles = onvif_res.get("profiles") or []
            if profiles and profiles[0].get("uri_path") and not req.main_stream_path:
                main_path = profiles[0]["uri_path"]
            if len(profiles) > 1 and profiles[1].get("uri_path") and not req.sub_stream_path:
                sub_path = profiles[1]["uri_path"]
            stages.append(TestStage(key="onvif", label="Retrieving stream configuration", status="ok", detail=f"ONVIF detected ({len(profiles)} profiles)"))
        else:
            stages.append(TestStage(key="onvif", label="Retrieving stream configuration", status="skipped", detail="ONVIF not active; using configured RTSP path"))
    else:
        stages.append(TestStage(key="onvif", label="Retrieving stream configuration", status="skipped", detail="ONVIF port closed; using configured RTSP path"))

    # Stage 4: RTSP DESCRIBE probe
    if not rtsp_ok:
        stages.append(TestStage(key="stream", label="Establishing video connection", status="error", detail=f"RTSP port {req.rtsp_port} is closed"))
        return CameraTestResult(
            success=False,
            status="stream_error",
            error_code="NO_VALID_STREAM",
            message=f"Camera responded on port {req.onvif_port} but RTSP port {req.rtsp_port} is closed.",
            detected_manufacturer=detected_mfg,
            detected_model=detected_model,
            main_stream_path=main_path,
            sub_stream_path=sub_path,
            profiles=profiles,
            stages=stages,
        )

    from app.services.streaming_service.frames import preview
    source = build_rtsp_url(addr,req.rtsp_port,main_path,req.username,req.password,req.protocol)
    live = await preview(source,req.transport,timeout)
    if live:
        stages.append(TestStage(key="stream",label="Decoded video frame",status="ok"))
        return CameraTestResult(success=True,status="online",message="Video frame verified",
            detected_manufacturer=detected_mfg,detected_model=detected_model,
            main_stream_path=main_path,sub_stream_path=sub_path,profiles=profiles,
            preview_url=live,stages=stages)

    probe = await asyncio.to_thread(
        rtsp_describe_probe, addr, req.rtsp_port, main_path, req.username, req.password, min(timeout, 4.0)
    )
    if probe.get("ok"):
        return CameraTestResult(success=False,status="stream_error",error_code="NO_FRAME",
            message="RTSP responded but no video frame decoded. Check MediaMTX, FFmpeg and the stream profile.",stages=stages)

    err_key = probe.get("error", "")
    if err_key in ("auth_failed", "auth_required"):
        stages.append(TestStage(key="auth", label="Authenticating", status="error", detail="Camera requires valid credentials"))
        return CameraTestResult(
            success=False,
            status="auth_error",
            error_code="AUTH_FAILED",
            message="Authentication failed. Enter the authorized username and password for this camera.",
            detected_manufacturer=detected_mfg,
            main_stream_path=main_path,
            sub_stream_path=sub_path,
            stages=stages,
        )

    if err_key == "not_found":
        stages.append(TestStage(key="stream", label="Establishing video connection", status="error", detail=f"Stream path not found: {main_path}"))
        return CameraTestResult(
            success=False,
            status="stream_error",
            error_code="INVALID_STREAM_PATH",
            message=f"Camera reached, but stream path '{main_path}' was not found. Use Advanced Setup to adjust the path.",
            detected_manufacturer=detected_mfg,
            main_stream_path=main_path,
            sub_stream_path=sub_path,
            stages=stages,
        )

    stages.append(TestStage(key="stream", label="Establishing video connection", status="error", detail=f"RTSP error: {err_key}"))
    return CameraTestResult(
        success=False,
        status="stream_error",
        error_code="STREAM_ERROR",
        message=f"Connected to {addr}:{req.rtsp_port}, but failed to establish RTSP stream ({err_key}).",
        detected_manufacturer=detected_mfg,
        main_stream_path=main_path,
        sub_stream_path=sub_path,
        stages=stages,
    )
