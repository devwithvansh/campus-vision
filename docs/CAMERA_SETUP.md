# Camera Setup Guide

1. Click **+ Add Camera** in the top navigation bar.
2. Enter the camera **IP address** (e.g., `192.168.1.101`).
3. Enter a **Camera name**, **Username**, and **Password** (if required by the camera), and choose a **Camera group**.
4. Click **Test Connection**. Campus Vision probes the camera IP, checks ONVIF profiles when available, verifies RTSP stream reachability, and displays real stage-by-stage results.
5. For non-standard RTSP paths, ports, or transport (TCP/UDP), switch to the **Advanced Setup** tab.
6. Click **+ Add Camera** to save permanently. Passwords are encrypted at rest and never returned to the browser.

## Common Manufacturer RTSP Paths
- **Hikvision**: Main `/Streaming/Channels/101` | Sub `/Streaming/Channels/102`
- **Dahua / CP Plus**: Main `/cam/realmonitor?channel=1&subtype=0` | Sub `/cam/realmonitor?channel=1&subtype=1`
- **Axis**: Main `/axis-media/media.amp?camera=1`
- **Uniview**: Main `/unicast/c1/s0/live` | Sub `/unicast/c1/s1/live`
