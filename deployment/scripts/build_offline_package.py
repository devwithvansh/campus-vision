"""Automated offline portable Windows package builder for Campus Vision."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VERSION = "1.0.0"
OUT_DIR = ROOT / "offline-packages"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def build_frontend() -> Path:
    print("[03/15] Building production frontend...")
    fe_dir = ROOT / "frontend"
    npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
    subprocess.check_call([npm_cmd, "run", "build"], cwd=str(fe_dir))
    dist = fe_dir / "dist"
    if not (dist / "index.html").exists():
        raise RuntimeError("Frontend build failed: dist/index.html missing.")
    return dist


def build_backend_exe() -> Path:
    print("[04/15] Packaging standalone backend with PyInstaller...")
    be_dir = ROOT / "backend"
    spec = be_dir / "CampusVision-Server.spec"
    subprocess.check_call([sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", str(spec)], cwd=str(be_dir))
    exe_dir = be_dir / "dist" / "CampusVision-Server"
    if not (exe_dir / "CampusVision-Server.exe").exists():
        raise RuntimeError("PyInstaller build failed: CampusVision-Server.exe missing.")
    return exe_dir


def stage_package(mode: str) -> Path:
    stage = ROOT / "temporary" / f"stage_{mode}"
    if stage.exists():
        shutil.rmtree(stage)
    stage.mkdir(parents=True, exist_ok=True)

    fe_dist = build_frontend()
    be_exe_dir = build_backend_exe()

    # Application directory
    app_dir = stage / "application"
    shutil.copytree(be_exe_dir, app_dir)
    shutil.copytree(fe_dist, app_dir / "frontend")

    # Streaming engine directory
    print("[07/15] Bundling MediaMTX & FFmpeg templates...")
    shutil.copytree(ROOT / "streaming", stage / "streaming", dirs_exist_ok=True)

    # Root launcher scripts
    print("[11/15] Copying Windows launcher scripts...")
    for script in (
        "Start-CampusVision.bat",
        "Stop-CampusVision.bat",
        "Restart-CampusVision.bat",
        "Verify-Installation.bat",
        "Backup-Configuration.bat",
        "Restore-Configuration.bat",
        "Create-Desktop-Shortcut.bat",
        "Enable-AutoStart.bat",
        "Disable-AutoStart.bat",
    ):
        src = ROOT / script
        if src.exists():
            shutil.copy2(src, stage / script)

    # Empty clean data dirs for fresh; include DB for migration
    for d in ("data/database", "data/configuration", "data/security", "data/backups", "data/saved-views", "logs", "temporary"):
        (stage / d).mkdir(parents=True, exist_ok=True)

    if mode == "migration":
        print("[09/15] Including existing database & configuration...")
        src_data = ROOT / "data"
        if (src_data / "database").exists():
            shutil.copytree(src_data / "database", stage / "data" / "database", dirs_exist_ok=True)
        if (src_data / "configuration").exists():
            shutil.copytree(src_data / "configuration", stage / "data" / "configuration", dirs_exist_ok=True)

    # Documentation
    if (ROOT / "docs").exists():
        shutil.copytree(ROOT / "docs", stage / "documentation", dirs_exist_ok=True)
    if (ROOT / "README.md").exists():
        shutil.copy2(ROOT / "README.md", stage / "README.md")

    # READ-ME-FIRST.txt
    (stage / "READ-ME-FIRST.txt").write_text(
        "CAMPUS VISION - PORTABLE OFFLINE INSTALLATION\n"
        "==============================================\n\n"
        "1. Extract this folder anywhere (e.g. D:\\CampusVision\\).\n"
        "2. Double-click Start-CampusVision.bat\n"
        "3. The browser opens automatically to http://127.0.0.1:8080\n"
        "4. No Python, Node.js, or internet connection required.\n",
        encoding="utf-8",
    )

    # Manifest
    print("[14/15] Creating distribution manifest...")
    files_meta = []
    for p in stage.rglob("*"):
        if p.is_file():
            files_meta.append({"path": p.relative_to(stage).as_posix(), "size": p.stat().st_size})
    (stage / "manifest.json").write_text(
        json.dumps(
            {
                "app": "Campus Vision",
                "version": VERSION,
                "mode": mode,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "file_count": len(files_meta),
                "files": files_meta,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    return stage


def compress_package(stage: Path, mode: str) -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    label = {"fresh": "Fresh", "migration": "Migration", "update": "Update"}.get(mode, mode.title())
    zip_path = OUT_DIR / f"CampusVision-{label}-v{VERSION}-x64.zip"
    print(f"[15/15] Compressing final ZIP package -> {zip_path.name} ...")
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for p in stage.rglob("*"):
            if p.is_file():
                zf.write(p, arcname=f"CampusVision/{p.relative_to(stage).as_posix()}")

    digest = sha256_file(zip_path)
    (OUT_DIR / "checksums.txt").write_text(f"{digest}  {zip_path.name}\n", encoding="utf-8")
    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"\n[SUCCESS] Package created: {zip_path}")
    print(f"          Size: {size_mb:.2f} MB")
    print(f"          SHA-256: {digest}")
    return zip_path


def verify_packages() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    zips = list(OUT_DIR.glob("*.zip"))
    if not zips:
        print("[INFO] No offline ZIP packages found in offline-packages/.")
        return
    for z in zips:
        with zipfile.ZipFile(z, "r") as zf:
            bad = zf.testzip()
            names = set(zf.namelist())
            has_exe = "CampusVision/application/CampusVision-Server.exe" in names
            has_fe = "CampusVision/application/frontend/index.html" in names
            has_bat = "CampusVision/Start-CampusVision.bat" in names
            print(f"[CHECK] {z.name} | CRC={'PASS' if bad is None else 'FAIL'} | EXE={has_exe} | FE={has_fe} | BAT={has_bat}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["fresh", "migration", "update", "verify"], required=True)
    args = parser.parse_args()
    if args.mode == "verify":
        verify_packages()
    else:
        stage = stage_package(args.mode)
        compress_package(stage, args.mode)


if __name__ == "__main__":
    main()
