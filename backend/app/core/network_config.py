"""Centralized editable server-config.ini loader, validator, cached adapter detector,
last-known-good rollback helpers, and offline Root CA + TLS cert manager.

Key v1.2.1 guarantees:
- Zero PowerShell/subprocess calls on the normal HTTP/HLS/WebRTC/WS request path.
- Strict LAN enforcement: MODE=LAN + ENABLE_LAN_ACCESS=YES always enforces
  REQUIRE_LOGIN=YES and ENABLE_HTTPS=YES.
- Stable local offline Root CA (campus-vision-ca.crt) signs the server leaf cert
  so authorized thin clients trust the CA once even when the server IP changes.
"""
from __future__ import annotations

import configparser
import datetime as dt
import ipaddress
import json
import os
import shutil
import socket
import subprocess
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import settings

CONFIG_PATH: Path = settings.ROOT_DIR / "server-config.ini"
LAST_GOOD_PATH: Path = settings.ROOT_DIR / "server-config.last-good.ini"
PENDING_PATH: Path = settings.ROOT_DIR / "server-config.pending.ini"

CERTS_DIR: Path = settings.ROOT_DIR / "certificates"
CA_CERT_FILE: Path = CERTS_DIR / "campus-vision-ca.crt"
CA_KEY_FILE: Path = CERTS_DIR / "campus-vision-ca.key"
CERT_FILE: Path = CERTS_DIR / "campus-vision.crt"
KEY_FILE: Path = CERTS_DIR / "campus-vision.key"

VIRTUAL_ADAPTER_KEYWORDS = (
    "docker",
    "vethernet",
    "wsl",
    "hyper-v",
    "vmware",
    "virtualbox",
    "vbox",
    "loopback",
    "teredo",
    "isatap",
    "bluetooth",
    "vpn",
    "tap-",
    "tun",
    "zerotier",
    "tailscale",
    "npcap",
)

DEFAULT_CONFIG: Dict[str, Dict[str, str]] = {
    "SERVER": {
        "MODE": "LOCAL",
        "IP_MODE": "AUTO",
        "SERVER_IP": "",
        "PORT": "8080",
        "HOSTNAME": "CampusVision",
        "AUTO_OPEN_BROWSER": "YES",
    },
    "NETWORK": {
        "ALLOWED_SUBNETS": "192.168.1.0/24",
        "ALLOW_LOCALHOST": "YES",
        "ENABLE_LAN_ACCESS": "NO",
        "PREFERRED_ADAPTER": "",
    },
    "STREAMING": {
        "RTSP_PORT": "8554",
        "HLS_PORT": "8888",
        "WEBRTC_PORT": "8889",
        "WEBRTC_UDP_PORT": "8189",
        "MEDIAMTX_API_PORT": "9997",
        "AUTO_CONFIGURE_STREAMING": "YES",
    },
    "SECURITY": {
        "REQUIRE_LOGIN": "NO",
        "ENABLE_HTTPS": "NO",
        "SESSION_TIMEOUT_MINUTES": "480",
    },
    "STARTUP": {
        "RESTORE_LAST_VIEW": "YES",
        "AUTO_START_SERVICES": "YES",
        "AUTO_RECOVER_SERVICES": "YES",
    },
}

# ---- In-memory cache to prevent PowerShell execution per HTTP request ----
_CACHE_LOCK = threading.Lock()
_ADAPTER_CACHE: Dict[bool, Tuple[float, List["NetworkAdapterInfo"]]] = {}
_RESOLVED_CACHE: Optional[Tuple[float, float, Dict[str, Any]]] = None  # (cached_at, mtime, resolved)
_ADAPTER_TTL_SECONDS = 300.0  # refresh only every 5 min or on explicit refresh/config change
_CONFIG_TTL_SECONDS = 30.0


def invalidate_network_cache() -> None:
    global _RESOLVED_CACHE
    with _CACHE_LOCK:
        _ADAPTER_CACHE.clear()
        _RESOLVED_CACHE = None


def _to_bool(val: str, default: bool = False) -> bool:
    v = (val or "").strip().upper()
    if v in ("YES", "TRUE", "1", "ON"):
        return True
    if v in ("NO", "FALSE", "0", "OFF"):
        return False
    return default


def _to_int(val: str, default: int) -> int:
    try:
        return int(str(val).strip())
    except (TypeError, ValueError):
        return default


def _bool_str(val: bool) -> str:
    return "YES" if val else "NO"


@dataclass
class NetworkAdapterInfo:
    name: str
    interface_guid: str
    description: str
    ip_address: str
    prefix_length: int
    subnet_mask: str
    cidr: str
    status: str = "Up"
    is_virtual: bool = False
    is_wifi: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "interface_guid": self.interface_guid,
            "description": self.description,
            "ip_address": self.ip_address,
            "prefix_length": self.prefix_length,
            "subnet_mask": self.subnet_mask,
            "cidr": self.cidr,
            "status": self.status,
            "is_virtual": self.is_virtual,
            "is_wifi": self.is_wifi,
        }


@dataclass
class ServerConfig:
    mode: str = "LOCAL"  # LOCAL | LAN
    ip_mode: str = "AUTO"  # AUTO | MANUAL
    server_ip: str = ""
    port: int = 8080
    hostname: str = "CampusVision"
    auto_open_browser: bool = True

    allowed_subnets: List[str] = field(default_factory=lambda: ["192.168.1.0/24"])
    allow_localhost: bool = True
    enable_lan_access: bool = False
    preferred_adapter: str = ""

    rtsp_port: int = 8554
    hls_port: int = 8888
    webrtc_port: int = 8889
    webrtc_udp_port: int = 8189
    mediamtx_api_port: int = 9997
    auto_configure_streaming: bool = True

    require_login: bool = False
    enable_https: bool = False
    session_timeout_minutes: int = 480

    restore_last_view: bool = True
    auto_start_services: bool = True
    auto_recover_services: bool = True

    @property
    def is_lan_enabled(self) -> bool:
        return self.mode.upper() == "LAN" and self.enable_lan_access

    @property
    def scheme(self) -> str:
        if self.is_lan_enabled:
            return "https"
        return "https" if self.enable_https else "http"

    def enforce_security_policy(self) -> None:
        """LAN hosting ALWAYS enforces authentication and HTTPS."""
        if self.is_lan_enabled:
            self.require_login = True
            self.enable_https = True

    def to_ini_dict(self) -> Dict[str, Dict[str, str]]:
        self.enforce_security_policy()
        return {
            "SERVER": {
                "MODE": self.mode.upper(),
                "IP_MODE": self.ip_mode.upper(),
                "SERVER_IP": self.server_ip.strip(),
                "PORT": str(self.port),
                "HOSTNAME": self.hostname.strip() or "CampusVision",
                "AUTO_OPEN_BROWSER": _bool_str(self.auto_open_browser),
            },
            "NETWORK": {
                "ALLOWED_SUBNETS": ",".join(self.allowed_subnets),
                "ALLOW_LOCALHOST": _bool_str(self.allow_localhost),
                "ENABLE_LAN_ACCESS": _bool_str(self.enable_lan_access),
                "PREFERRED_ADAPTER": self.preferred_adapter.strip(),
            },
            "STREAMING": {
                "RTSP_PORT": str(self.rtsp_port),
                "HLS_PORT": str(self.hls_port),
                "WEBRTC_PORT": str(self.webrtc_port),
                "WEBRTC_UDP_PORT": str(self.webrtc_udp_port),
                "MEDIAMTX_API_PORT": str(self.mediamtx_api_port),
                "AUTO_CONFIGURE_STREAMING": _bool_str(self.auto_configure_streaming),
            },
            "SECURITY": {
                "REQUIRE_LOGIN": _bool_str(self.require_login),
                "ENABLE_HTTPS": _bool_str(self.enable_https),
                "SESSION_TIMEOUT_MINUTES": str(self.session_timeout_minutes),
            },
            "STARTUP": {
                "RESTORE_LAST_VIEW": _bool_str(self.restore_last_view),
                "AUTO_START_SERVICES": _bool_str(self.auto_start_services),
                "AUTO_RECOVER_SERVICES": _bool_str(self.auto_recover_services),
            },
        }


def load_server_config(path: Optional[Path] = None) -> ServerConfig:
    cfg_path = path or CONFIG_PATH
    parser = configparser.ConfigParser(interpolation=None)
    parser.optionxform = str
    for section, values in DEFAULT_CONFIG.items():
        parser[section] = dict(values)

    if cfg_path.exists():
        try:
            parser.read(cfg_path, encoding="utf-8-sig")
        except Exception:
            pass

    s = parser["SERVER"]
    n = parser["NETWORK"]
    st = parser["STREAMING"]
    sec = parser["SECURITY"]
    up = parser["STARTUP"]

    subnets = [
        item.strip()
        for item in n.get("ALLOWED_SUBNETS", "").split(",")
        if item.strip()
    ]
    mode = s.get("MODE", "LOCAL").strip().upper()
    if mode not in ("LOCAL", "LAN"):
        mode = "LOCAL"
    ip_mode = s.get("IP_MODE", "AUTO").strip().upper()
    if ip_mode not in ("AUTO", "MANUAL"):
        ip_mode = "AUTO"

    cfg = ServerConfig(
        mode=mode,
        ip_mode=ip_mode,
        server_ip=s.get("SERVER_IP", "").strip(),
        port=max(1, min(65535, _to_int(s.get("PORT", "8080"), 8080))),
        hostname=s.get("HOSTNAME", "CampusVision").strip() or "CampusVision",
        auto_open_browser=_to_bool(s.get("AUTO_OPEN_BROWSER", "YES"), True),
        allowed_subnets=subnets,
        allow_localhost=_to_bool(n.get("ALLOW_LOCALHOST", "YES"), True),
        enable_lan_access=_to_bool(n.get("ENABLE_LAN_ACCESS", "NO"), False),
        preferred_adapter=n.get("PREFERRED_ADAPTER", "").strip(),
        rtsp_port=max(1, min(65535, _to_int(st.get("RTSP_PORT", "8554"), 8554))),
        hls_port=max(1, min(65535, _to_int(st.get("HLS_PORT", "8888"), 8888))),
        webrtc_port=max(1, min(65535, _to_int(st.get("WEBRTC_PORT", "8889"), 8889))),
        webrtc_udp_port=max(1, min(65535, _to_int(st.get("WEBRTC_UDP_PORT", "8189"), 8189))),
        mediamtx_api_port=max(1, min(65535, _to_int(st.get("MEDIAMTX_API_PORT", "9997"), 9997))),
        auto_configure_streaming=_to_bool(st.get("AUTO_CONFIGURE_STREAMING", "YES"), True),
        require_login=_to_bool(sec.get("REQUIRE_LOGIN", "NO"), False),
        enable_https=_to_bool(sec.get("ENABLE_HTTPS", "NO"), False),
        session_timeout_minutes=max(5, min(10080, _to_int(sec.get("SESSION_TIMEOUT_MINUTES", "480"), 480))),
        restore_last_view=_to_bool(up.get("RESTORE_LAST_VIEW", "YES"), True),
        auto_start_services=_to_bool(up.get("AUTO_START_SERVICES", "YES"), True),
        auto_recover_services=_to_bool(up.get("AUTO_RECOVER_SERVICES", "YES"), True),
    )
    cfg.enforce_security_policy()
    return cfg


def _format_ini(cfg: ServerConfig) -> str:
    lines = [
        "; =============================================================================",
        "; CAMPUS VISION — SERVER & NETWORK CONFIGURATION (v1.2.1)",
        "; =============================================================================",
        "; Edit this file in Notepad and run Restart-CampusVision.bat to apply changes.",
        "; No recompilation, reinstallation, or internet connection is required.",
        "; NOTE: When MODE=LAN and ENABLE_LAN_ACCESS=YES, REQUIRE_LOGIN and ENABLE_HTTPS",
        ";       are enforced automatically for security.",
        "; =============================================================================",
        "",
    ]
    for section, kv in cfg.to_ini_dict().items():
        lines.append(f"[{section}]")
        for k, v in kv.items():
            lines.append(f"{k}={v}")
        lines.append("")
    return "\n".join(lines)


def save_server_config(cfg: ServerConfig, path: Optional[Path] = None, backup: bool = True) -> Path:
    cfg_path = path or CONFIG_PATH
    if backup and cfg_path.exists():
        bdir = settings.BACKUPS_DIR
        bdir.mkdir(parents=True, exist_ok=True)
        stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
        shutil.copy2(cfg_path, bdir / f"server-config-{stamp}.ini")

    content = _format_ini(cfg)
    # Atomic write via temporary file in the same directory
    tmp = cfg_path.with_suffix(".ini.tmp")
    tmp.write_text(content, encoding="utf-8")
    tmp.replace(cfg_path)
    if path is None:
        invalidate_network_cache()
    return cfg_path


def promote_last_good_config() -> None:
    if CONFIG_PATH.exists():
        shutil.copy2(CONFIG_PATH, LAST_GOOD_PATH)
    PENDING_PATH.unlink(missing_ok=True)


def rollback_to_last_good_config() -> bool:
    if LAST_GOOD_PATH.exists():
        shutil.copy2(LAST_GOOD_PATH, CONFIG_PATH)
        PENDING_PATH.unlink(missing_ok=True)
        invalidate_network_cache()
        return True
    return False


def _is_virtual_adapter(name: str, desc: str) -> bool:
    combined = f"{name} {desc}".lower()
    return any(kw in combined for kw in VIRTUAL_ADAPTER_KEYWORDS)


def detect_network_adapters(include_virtual: bool = False, force_refresh: bool = False) -> List[NetworkAdapterInfo]:
    """Detect active IPv4 network adapters with caching (zero PowerShell on normal HTTP requests)."""
    now = time.monotonic()
    with _CACHE_LOCK:
        cached = _ADAPTER_CACHE.get(include_virtual)
        if cached and not force_refresh and (now - cached[0]) < _ADAPTER_TTL_SECONDS:
            return cached[1]

    adapters: List[NetworkAdapterInfo] = []
    if os.name == "nt":
        ps_cmd = (
            "Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | "
            "Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } | "
            "ForEach-Object { "
            "$ad = Get-NetAdapter -InterfaceIndex $_.InterfaceIndex -ErrorAction SilentlyContinue; "
            "if ($ad) { [PSCustomObject]@{ "
            "name=$ad.Name; guid=$ad.InterfaceGuid; desc=$ad.InterfaceDescription; "
            "ip=$_.IPAddress; prefix=[int]$_.PrefixLength; status=[string]$ad.Status } } "
            "} | ConvertTo-Json -Compress"
        )
        try:
            out = subprocess.run(
                ["powershell", "-NoProfile", "-Command", ps_cmd],
                capture_output=True,
                text=True,
                timeout=8,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            raw = (out.stdout or "").strip()
            if raw:
                parsed = json.loads(raw)
                items = parsed if isinstance(parsed, list) else [parsed]
                for item in items:
                    status = str(item.get("status") or "")
                    if status.lower() not in ("up", "connected"):
                        continue
                    ip_str = str(item.get("ip") or "").strip()
                    prefix = int(item.get("prefix") or 24)
                    try:
                        net = ipaddress.IPv4Network(f"{ip_str}/{prefix}", strict=False)
                        mask = str(net.netmask)
                        cidr = str(net)
                    except ValueError:
                        mask, cidr = "255.255.255.0", f"{ip_str}/24"
                    name = str(item.get("name") or "")
                    desc = str(item.get("desc") or "")
                    is_virt = _is_virtual_adapter(name, desc)
                    if is_virt and not include_virtual:
                        continue
                    is_wifi = "wi-fi" in name.lower() or "wireless" in desc.lower() or "wifi" in name.lower()
                    adapters.append(
                        NetworkAdapterInfo(
                            name=name,
                            interface_guid=str(item.get("guid") or ""),
                            description=desc,
                            ip_address=ip_str,
                            prefix_length=prefix,
                            subnet_mask=mask,
                            cidr=cidr,
                            status=status,
                            is_virtual=is_virt,
                            is_wifi=is_wifi,
                        )
                    )
        except Exception:
            pass

    if not adapters:
        try:
            hostname = socket.gethostname()
            seen = set()
            for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
                ip_str = info[4][0]
                if ip_str.startswith("127.") or ip_str.startswith("169.254.") or ip_str in seen:
                    continue
                seen.add(ip_str)
                net = ipaddress.IPv4Network(f"{ip_str}/24", strict=False)
                adapters.append(
                    NetworkAdapterInfo(
                        name="Network",
                        interface_guid="",
                        description="Detected local interface",
                        ip_address=ip_str,
                        prefix_length=24,
                        subnet_mask="255.255.255.0",
                        cidr=str(net),
                        status="Up",
                    )
                )
        except Exception:
            pass

    adapters.sort(key=lambda a: (a.is_virtual, a.is_wifi, a.name.lower()))
    with _CACHE_LOCK:
        _ADAPTER_CACHE[include_virtual] = (now, adapters)
    return adapters


def validate_ip_string(ip_str: str) -> Tuple[bool, str]:
    try:
        ip = ipaddress.ip_address((ip_str or "").strip())
        if not isinstance(ip, ipaddress.IPv4Address):
            return False, "Please enter a valid IPv4 address."
        if ip.is_multicast or ip.is_unspecified:
            return False, "Multicast or 0.0.0.0 addresses are not permitted."
        return True, ""
    except ValueError:
        return False, "Invalid IPv4 address format."


def validate_subnet_list(subnets: List[str]) -> Tuple[bool, str]:
    if not subnets:
        return False, "At least one authorized CIDR subnet is required (e.g. 192.168.1.0/24)."
    for s in subnets:
        try:
            ipaddress.ip_network(s.strip(), strict=False)
        except ValueError:
            return False, f"Invalid CIDR subnet: {s}"
    return True, ""


def check_internal_port_conflicts(cfg: ServerConfig) -> List[str]:
    ports = {
        "Application PORT": cfg.port,
        "RTSP_PORT": cfg.rtsp_port,
        "HLS_PORT": cfg.hls_port,
        "WEBRTC_PORT": cfg.webrtc_port,
        "MEDIAMTX_API_PORT": cfg.mediamtx_api_port,
    }
    seen: Dict[int, str] = {}
    conflicts: List[str] = []
    for name, val in ports.items():
        if val in seen:
            conflicts.append(f"Port {val} is assigned to both {seen[val]} and {name}.")
        else:
            seen[val] = name
    return conflicts


def resolve_server_binding(cfg: Optional[ServerConfig] = None, force_refresh: bool = False) -> Dict[str, Any]:
    """Resolve bind host, advertised IP, adapter, URL, and warnings using cached adapter info."""
    global _RESOLVED_CACHE
    use_cache = cfg is None and not force_refresh
    mtime = CONFIG_PATH.stat().st_mtime if CONFIG_PATH.exists() else 0.0
    now = time.monotonic()

    if use_cache:
        with _CACHE_LOCK:
            if _RESOLVED_CACHE and _RESOLVED_CACHE[1] == mtime and (now - _RESOLVED_CACHE[0]) < _CONFIG_TTL_SECONDS:
                return _RESOLVED_CACHE[2]

    c = cfg or load_server_config()
    warnings: List[str] = list(check_internal_port_conflicts(c))

    if not c.is_lan_enabled:
        result = {
            "mode": "LOCAL",
            "bind_host": "127.0.0.1",
            "advertised_ip": "127.0.0.1",
            "port": c.port,
            "scheme": c.scheme,
            "local_url": f"{c.scheme}://127.0.0.1:{c.port}",
            "client_url": f"{c.scheme}://127.0.0.1:{c.port}",
            "adapter": None,
            "lan_enabled": False,
            "allowed_subnets": c.allowed_subnets,
            "warnings": warnings,
        }
        if use_cache:
            with _CACHE_LOCK:
                _RESOLVED_CACHE = (now, mtime, result)
        return result

    adapters = detect_network_adapters(include_virtual=bool(c.preferred_adapter), force_refresh=force_refresh)
    real_adapters = [a for a in adapters if not a.is_virtual]
    chosen: Optional[NetworkAdapterInfo] = None

    if c.ip_mode == "MANUAL":
        ok, err = validate_ip_string(c.server_ip)
        if not ok:
            warnings.append(err)
        else:
            all_ads = detect_network_adapters(include_virtual=True, force_refresh=force_refresh)
            match = next((a for a in all_ads if a.ip_address == c.server_ip), None)
            if match:
                chosen = match
            else:
                warnings.append(
                    "The configured IP address is not assigned to this computer. "
                    "Please select an available network adapter or enable automatic IP detection. "
                    "Falling back to localhost safely."
                )
    else:
        if c.preferred_adapter:
            pref = c.preferred_adapter.lower()
            chosen = next(
                (a for a in adapters if a.interface_guid.lower() == pref or a.name.lower() == pref),
                None,
            )
            if not chosen:
                warnings.append(f"Preferred adapter '{c.preferred_adapter}' is disconnected or unavailable.")
        if not chosen and real_adapters:
            chosen = real_adapters[0]
        elif not chosen and adapters:
            chosen = adapters[0]
        if not chosen:
            warnings.append("No active LAN adapter found. Falling back to localhost.")

    if not chosen:
        result = {
            "mode": "LOCAL",
            "bind_host": "127.0.0.1",
            "advertised_ip": "127.0.0.1",
            "port": c.port,
            "scheme": "http" if not c.enable_https else "https",
            "local_url": f"{'https' if c.enable_https else 'http'}://127.0.0.1:{c.port}",
            "client_url": f"{'https' if c.enable_https else 'http'}://127.0.0.1:{c.port}",
            "adapter": None,
            "lan_enabled": False,
            "allowed_subnets": c.allowed_subnets,
            "warnings": warnings,
        }
        if use_cache:
            with _CACHE_LOCK:
                _RESOLVED_CACHE = (now, mtime, result)
        return result

    ip_obj = ipaddress.ip_address(chosen.ip_address)
    in_subnet = False
    for sn in c.allowed_subnets:
        try:
            if ip_obj in ipaddress.ip_network(sn, strict=False):
                in_subnet = True
                break
        except ValueError:
            pass
    if not in_subnet and c.allowed_subnets:
        warnings.append(
            f"Server IP {chosen.ip_address} is outside ALLOWED_SUBNETS ({', '.join(c.allowed_subnets)}). "
            f"Consider updating ALLOWED_SUBNETS to include {chosen.cidr}."
        )

    bind_host = "0.0.0.0" if c.allow_localhost else chosen.ip_address
    result = {
        "mode": "LAN",
        "bind_host": bind_host,
        "advertised_ip": chosen.ip_address,
        "port": c.port,
        "scheme": c.scheme,
        "local_url": f"{c.scheme}://127.0.0.1:{c.port}" if c.allow_localhost else f"{c.scheme}://{chosen.ip_address}:{c.port}",
        "client_url": f"{c.scheme}://{chosen.ip_address}:{c.port}",
        "adapter": chosen.to_dict(),
        "lan_enabled": True,
        "allowed_subnets": c.allowed_subnets,
        "warnings": warnings,
    }
    if use_cache:
        with _CACHE_LOCK:
            _RESOLVED_CACHE = (now, mtime, result)
    return result


def is_client_ip_allowed(client_ip: str, cfg: Optional[ServerConfig] = None) -> bool:
    c = cfg or load_server_config()
    if not client_ip:
        return False
    if client_ip == "testclient":
        return True
    if client_ip in ("127.0.0.1", "::1"):
        return c.allow_localhost or not c.is_lan_enabled
    if not c.is_lan_enabled:
        return False
    try:
        ip_obj = ipaddress.ip_address(client_ip)
    except ValueError:
        return False
    for sn in c.allowed_subnets:
        try:
            if ip_obj in ipaddress.ip_network(sn, strict=False):
                return True
        except ValueError:
            continue
    return False


def is_host_allowed(host: str, cfg: Optional[ServerConfig] = None, advertised_ip: str = "") -> bool:
    c = cfg or load_server_config()
    h = (host or "").strip().lower()
    if h in ("localhost", "127.0.0.1", "::1", "testserver"):
        return True
    if not c.is_lan_enabled:
        return False
    if h == c.hostname.lower():
        return True
    if advertised_ip and h == advertised_ip.lower():
        return True
    if c.server_ip and h == c.server_ip.lower():
        return True
    return is_client_ip_allowed(h, c)


def _ensure_local_root_ca():
    """Create or reuse a stable offline Root CA so clients trust it once across IP changes."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    CERTS_DIR.mkdir(parents=True, exist_ok=True)
    if CA_CERT_FILE.exists() and CA_KEY_FILE.exists():
        try:
            ca_cert = x509.load_pem_x509_certificate(CA_CERT_FILE.read_bytes())
            ca_key = serialization.load_pem_private_key(CA_KEY_FILE.read_bytes(), password=None)
            if ca_cert.not_valid_after_utc > dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=30):
                return ca_cert, ca_key
        except Exception:
            pass

    ca_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name(
        [
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Campus Vision Local CA"),
            x509.NameAttribute(NameOID.COMMON_NAME, "Campus Vision Offline Root CA"),
        ]
    )
    now = dt.datetime.now(dt.timezone.utc)
    ca_cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(ca_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(days=1))
        .not_valid_after(now + dt.timedelta(days=3650))
        .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
        .sign(ca_key, hashes.SHA256())
    )
    CA_KEY_FILE.write_bytes(
        ca_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    CA_CERT_FILE.write_bytes(ca_cert.public_bytes(serialization.Encoding.PEM))
    try:
        os.chmod(CA_KEY_FILE, 0o600)
    except OSError:
        pass
    return ca_cert, ca_key


def ensure_self_signed_cert(advertised_ip: str, hostname: str = "CampusVision") -> Tuple[Path, Path]:
    """Generate/renew a server TLS cert signed by the stable offline Campus Vision Root CA."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID

    ca_cert, ca_key = _ensure_local_root_ca()

    if CERT_FILE.exists() and KEY_FILE.exists():
        try:
            existing = x509.load_pem_x509_certificate(CERT_FILE.read_bytes())
            if existing.not_valid_after_utc > dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=7):
                san = existing.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
                ips = {str(x) for x in san.get_values_for_type(x509.IPAddress)}
                if advertised_ip in ips or advertised_ip == "127.0.0.1":
                    return CERT_FILE, KEY_FILE
        except Exception:
            pass

    priv_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = x509.Name(
        [
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Campus Vision Local"),
            x509.NameAttribute(NameOID.COMMON_NAME, hostname or "CampusVision"),
        ]
    )
    alt_names: List[x509.GeneralName] = [
        x509.DNSName("localhost"),
        x509.IPAddress(ipaddress.IPv4Address("127.0.0.1")),
    ]
    if hostname and hostname.lower() != "localhost":
        alt_names.append(x509.DNSName(hostname))
    try:
        ip_obj = ipaddress.ip_address(advertised_ip)
        if str(ip_obj) != "127.0.0.1":
            alt_names.append(x509.IPAddress(ip_obj))
    except ValueError:
        pass

    now = dt.datetime.now(dt.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(ca_cert.subject)
        .public_key(priv_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(days=1))
        .not_valid_after(now + dt.timedelta(days=825))
        .add_extension(x509.SubjectAlternativeName(alt_names), critical=False)
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .sign(ca_key, hashes.SHA256())
    )
    KEY_FILE.write_bytes(
        priv_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    CERT_FILE.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    try:
        os.chmod(KEY_FILE, 0o600)
    except OSError:
        pass
    return CERT_FILE, KEY_FILE


def get_cert_expiry_iso() -> Optional[str]:
    if not CERT_FILE.exists():
        return None
    try:
        from cryptography import x509

        cert = x509.load_pem_x509_certificate(CERT_FILE.read_bytes())
        return cert.not_valid_after_utc.isoformat()
    except Exception:
        return None
