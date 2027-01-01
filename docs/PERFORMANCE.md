# Performance & Hardware Sizing

- Prefer **Substreams** in multi-camera grids (8, 12, 16, 24+ tiles) to minimize CPU decoding and LAN bandwidth.
- Switch to **Main Stream** when expanding an individual camera tile.
- Hardware decoding (Intel QuickSync / NVIDIA NVDEC / AMD) is used automatically by supported Chromium/Edge browsers when available.
- MediaMTX shares upstream camera connections across multiple viewers and closes idle on-demand streams automatically.
