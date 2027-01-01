"""Security, authenticated credential encryption, password hashing, and input validation.

- Camera credentials are encrypted at rest using Fernet (AES-128-CBC + HMAC-SHA256)
  with a dedicated key stored outside the SQLite database file.
- Credentials are never logged, never returned to the frontend after saving, and
  redacted from error messages.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import time
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urlsplit, urlunsplit

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

_fernet_instance: Optional[Fernet] = None


def _get_or_create_key(path) -> bytes:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        raw = path.read_bytes().strip()
        if raw:
            return raw
    key = Fernet.generate_key()
    path.write_bytes(key)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return key


def get_fernet() -> Fernet:
    global _fernet_instance
    if _fernet_instance is None:
        env_key = os.environ.get("CV_MASTER_KEY")
        key = env_key.encode("utf-8") if env_key else _get_or_create_key(settings.KEY_FILE)
        _fernet_instance = Fernet(key)
    return _fernet_instance


def encrypt_credentials(username: str, password: str) -> str:
    """Encrypt camera username/password JSON payload using Fernet."""
    payload = json.dumps({"u": username or "", "p": password or ""}).encode("utf-8")
    return get_fernet().encrypt(payload).decode("utf-8")


def decrypt_credentials(token: Optional[str]) -> Tuple[str, str]:
    """Decrypt stored camera credentials. Returns (username, password)."""
    if not token:
        return ("", "")
    try:
        raw = get_fernet().decrypt(token.encode("utf-8"))
        data = json.loads(raw.decode("utf-8"))
        return (str(data.get("u", "")), str(data.get("p", "")))
    except (InvalidToken, ValueError, TypeError):
        return ("", "")


def has_credentials(token: Optional[str]) -> bool:
    u, p = decrypt_credentials(token)
    return bool(u or p)


def get_credential_username_hint(token: Optional[str]) -> str:
    """Return username only (never password) for edit forms."""
    u, _ = decrypt_credentials(token)
    return u


def redact_url(url: Optional[str]) -> str:
    """Redact user:pass from RTSP/HTTP URLs before logging or returning errors."""
    if not url:
        return ""
    try:
        parts = urlsplit(url)
        if parts.username or parts.password:
            host = parts.hostname or ""
            if parts.port:
                host = f"{host}:{parts.port}"
            netloc = f"***:***@{host}"
            return urlunsplit((parts.scheme, netloc, parts.path, parts.query, parts.fragment))
    except Exception:
        pass
    return re.sub(r"://[^/@\s]+@", "://***:***@", url)


def redact_text(text: str) -> str:
    """Redact inline URL credentials from any error message or log line."""
    if not text:
        return ""
    return re.sub(r"(rtsp|rtsps|http|https)://[^/@\s]+@", r"\1://***:***@", text, flags=re.IGNORECASE)


def hash_password(password: str) -> str:
    """Hash operator password with PBKDF2-HMAC-SHA256."""
    salt = secrets.token_hex(16)
    iterations = 200_000
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
    return f"pbkdf2_sha256${iterations}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iters_s, salt, hex_dk = stored_hash.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), int(iters_s)
        )
        return hmac.compare_digest(dk.hex(), hex_dk)
    except Exception:
        return False


def _get_auth_secret() -> bytes:
    path = settings.AUTH_SECRET_FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        raw = path.read_bytes().strip()
        if raw:
            return raw
    secret = secrets.token_bytes(32)
    path.write_bytes(base64.urlsafe_b64encode(secret))
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return base64.urlsafe_b64encode(secret)


def create_access_token(data: Dict[str, Any], expires_in: int = 86400 * 7) -> str:
    payload = {**data, "exp": int(time.time()) + expires_in}
    body = base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8")).decode("utf-8").rstrip("=")
    sig = hmac.new(_get_auth_secret(), body.encode("utf-8"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("utf-8").rstrip("=")
    return f"{body}.{sig_b64}"


def verify_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        body, sig_b64 = token.split(".", 1)
        expected = hmac.new(_get_auth_secret(), body.encode("utf-8"), hashlib.sha256).digest()
        expected_b64 = base64.urlsafe_b64encode(expected).decode("utf-8").rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padded = body + "=" * (-len(body) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def validate_camera_address(address: str) -> Tuple[bool, str]:
    """Validate operator-supplied camera IP address or hostname.

    Prevents malformed input and enforces CV_ALLOWED_CIDRS when configured.
    """
    addr = (address or "").strip()
    if not addr:
        return False, "Camera IP address or hostname is required."

    # Check if IP address
    try:
        ip_obj = ipaddress.ip_address(addr)
        if ip_obj.is_multicast or ip_obj.is_unspecified:
            return False, "Multicast or unspecified IP addresses are not allowed."
        if settings.ALLOWED_CIDRS:
            allowed = any(ip_obj in ipaddress.ip_network(c, strict=False) for c in settings.ALLOWED_CIDRS)
            if not allowed:
                return False, f"IP address {addr} is outside the administrator-configured network ranges."
        return True, ""
    except ValueError:
        pass

    # Otherwise validate hostname format
    if len(addr) > 253 or not re.match(
        r"^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$",
        addr,
    ):
        return False, "Enter a valid IPv4 address, IPv6 address, or hostname."

    if settings.ALLOWED_CIDRS:
        import socket
        try:
            addresses = socket.getaddrinfo(addr,None)
        except OSError:
            return False, "Cannot resolve camera hostname"
        if not addresses or not all(validate_camera_address(a[4][0])[0] for a in addresses):
            return False, "Camera hostname outside permitted networks"
    return True, ""


def validate_stream_url(url: str) -> Tuple[bool, str]:
    """Validate optional custom RTSP/HTTP stream URL."""
    if not url:
        return True, ""
    try:
        parts = urlsplit(url.strip())
    except Exception:
        return False, "Invalid stream URL format."
    if parts.scheme.lower() not in ("rtsp","rtsps") or not parts.hostname:
        return False, "Use an RTSP or RTSPS camera URL"
    if parts.username is not None or parts.password is not None:
        return False, "Supply credentials in the separate encrypted fields"
    try:
        _ = parts.port
    except ValueError:
        return False, "Invalid RTSP port"
    return validate_camera_address(parts.hostname)
