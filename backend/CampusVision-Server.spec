# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller specification for CampusVision-Server.exe (onedir, portable Windows x64)."""

import os
from pathlib import Path

block_cipher = None
backend_dir = Path(SPECPATH)

a = Analysis(
    [str(backend_dir / "portable.py")],
    pathex=[str(backend_dir)],
    binaries=[],
    datas=[
        (str(backend_dir / 'alembic.ini'), '.'),
        (str(backend_dir / 'migrations'), 'migrations'),
    ],
    hiddenimports=[
        'uvicorn.logging',
        'uvicorn.loops',
        'uvicorn.loops.auto',
        'uvicorn.protocols',
        'uvicorn.protocols.http',
        'uvicorn.protocols.http.auto',
        'uvicorn.protocols.websockets',
        'uvicorn.protocols.websockets.auto',
        'uvicorn.lifespan',
        'uvicorn.lifespan.on',
        'sqlalchemy.dialects.sqlite',
        'websockets',
        'cryptography.fernet',
        'cryptography.x509',
        'configparser',
        'multipart',
        'httpx',
        'yaml',
        'openpyxl',
        'app.api.cameras',
        'app.api.groups',
        'app.api.views',
        'app.api.slideshows',
        'app.api.system',
        'app.api.stream_proxy',
        'app.api.auth_routes',
        'app.api.client_preferences',
        'app.api.network',
        'app.core.network_config',
        'app.core.auth',
        'app.models.entities',
        'app.database.session',
        'app.services.onvif_service.discovery',
        'app.services.streaming_service.mediamtx',
        'app.services.health_service.monitor',
        'app.services.camera_service.demo_data',
        'app.websocket.manager',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['tkinter', 'matplotlib', 'numpy', 'pandas', 'torch', 'tensorflow'],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='CampusVision-Server',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name='CampusVision-Server',
)
