"""Demo Mode dataset generator (completely separate from production database).

Used only when the operator explicitly toggles Demo Mode to test layouts,
slideshows, selection, zoom, and UI without physical cameras connected.
"""
from __future__ import annotations

from typing import Any, Dict, List

DEMO_CAMERAS_BASE: List[Dict[str, Any]] = [
    {"name": "Main Gate Entry", "ip": "192.168.1.101", "group": "Main Gate", "mfg": "Hikvision", "res": "1920×1080", "scene": "gate_entry"},
    {"name": "Main Gate Exit", "ip": "192.168.1.102", "group": "Main Gate", "mfg": "Hikvision", "res": "1920×1080", "scene": "gate_exit"},
    {"name": "North Gate", "ip": "192.168.1.103", "group": "Perimeter", "mfg": "Dahua", "res": "2560×1440", "scene": "north_gate"},
    {"name": "Parking A", "ip": "192.168.1.104", "group": "Parking", "mfg": "CP Plus", "res": "1920×1080", "scene": "parking_a"},
    {"name": "Admin Block", "ip": "192.168.1.105", "group": "Buildings", "mfg": "Axis", "res": "1920×1080", "scene": "admin_block"},
    {"name": "Service Road", "ip": "192.168.1.106", "group": "Roads", "mfg": "Dahua", "res": "1920×1080", "scene": "service_road"},
    {"name": "Parking B", "ip": "192.168.1.107", "group": "Parking", "mfg": "CP Plus", "res": "1920×1080", "scene": "parking_b"},
    {"name": "South Gate", "ip": "192.168.1.108", "group": "Perimeter", "mfg": "Hikvision", "res": "2560×1440", "scene": "south_gate"},
    {"name": "West Gate Entry", "ip": "192.168.1.109", "group": "Perimeter", "mfg": "Hikvision", "res": "1920×1080", "scene": "gate_entry"},
    {"name": "East Gate Exit", "ip": "192.168.1.110", "group": "Perimeter", "mfg": "Dahua", "res": "1920×1080", "scene": "gate_exit"},
    {"name": "Residential Gate 01", "ip": "192.168.1.111", "group": "Main Gate", "mfg": "Uniview", "res": "1920×1080", "scene": "north_gate"},
    {"name": "Residential Gate 02", "ip": "192.168.1.112", "group": "Main Gate", "mfg": "Uniview", "res": "1920×1080", "scene": "south_gate"},
    {"name": "Parking Zone C", "ip": "192.168.1.113", "group": "Parking", "mfg": "CP Plus", "res": "1920×1080", "scene": "parking_a"},
    {"name": "Parking Zone D", "ip": "192.168.1.114", "group": "Parking", "mfg": "CP Plus", "res": "1920×1080", "scene": "parking_b"},
    {"name": "Science Block Entrance", "ip": "192.168.1.115", "group": "Buildings", "mfg": "Axis", "res": "2560×1440", "scene": "admin_block"},
    {"name": "Library Approach", "ip": "192.168.1.116", "group": "Roads", "mfg": "Hikvision", "res": "1920×1080", "scene": "service_road"},
    {"name": "Perimeter North-East", "ip": "192.168.1.117", "group": "Perimeter", "mfg": "Dahua", "res": "1920×1080", "scene": "north_gate"},
    {"name": "Perimeter South-West", "ip": "192.168.1.118", "group": "Perimeter", "mfg": "Dahua", "res": "1920×1080", "scene": "south_gate"},
    {"name": "Bus Bay Entry", "ip": "192.168.1.119", "group": "Roads", "mfg": "Hikvision", "res": "1920×1080", "scene": "gate_entry"},
    {"name": "Bus Bay Exit", "ip": "192.168.1.120", "group": "Roads", "mfg": "Hikvision", "res": "1920×1080", "scene": "gate_exit"},
    {"name": "Hostel Road 01", "ip": "192.168.1.121", "group": "Roads", "mfg": "CP Plus", "res": "1920×1080", "scene": "service_road"},
    {"name": "Auditorium Drop-off", "ip": "192.168.1.122", "group": "Buildings", "mfg": "Axis", "res": "1920×1080", "scene": "admin_block"},
    {"name": "Staff Parking", "ip": "192.168.1.123", "group": "Parking", "mfg": "Hikvision", "res": "2560×1440", "scene": "parking_a"},
    {"name": "Visitor Gate", "ip": "192.168.1.124", "group": "Main Gate", "mfg": "Hikvision", "res": "1920×1080", "scene": "gate_entry"},
]


def generate_demo_cameras(count: int = 24) -> List[Dict[str, Any]]:
    count = max(1, min(64, int(count)))
    items: List[Dict[str, Any]] = []
    for idx in range(count):
        base = DEMO_CAMERAS_BASE[idx % len(DEMO_CAMERAS_BASE)]
        suffix = "" if idx < len(DEMO_CAMERAS_BASE) else f" {idx + 1}"
        items.append({
            "id": -(idx + 1),  # negative IDs clearly separate demo from real DB cameras
            "camera_name": f"{base['name']}{suffix}",
            "ip_address": f"192.168.1.{101 + idx}",
            "manufacturer": base["mfg"],
            "group_name": base["group"],
            "resolution": base["res"],
            "codec": "H.264",
            "fps": 25,
            "status": "online",
            "enabled": True,
            "is_demo": True,
            "scene": base["scene"],
        })
    return items
