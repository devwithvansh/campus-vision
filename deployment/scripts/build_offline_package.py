"""Build on Windows. Only the build host needs network access on first use."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'offline-packages'
CACHE = ROOT / '.build-cache'
VERSION = '1.2.2'
REQUIRED_UI_FILES = (
    'application/frontend/index.html',
    'application/frontend/logo.svg',
    'application/frontend/ridge.svg',
    'application/frontend/checkpoint.webp',
)
ARCHIVES = {
    'mediamtx': (
        'https://github.com/bluenviron/mediamtx/releases/download/v1.12.3/mediamtx_v1.12.3_windows_amd64.zip',
        'd87b5080e5d2f2061b0ea6f4b64945d88ecf8053021b6a121a05b53adb57d3bb',
        ['mediamtx.exe'],
    ),
    'ffmpeg': (
        'https://github.com/GyanD/codexffmpeg/releases/download/7.1.1/ffmpeg-7.1.1-essentials_build.zip',
        '04861d3339c5ebe38b56c19a15cf2c0cc97f5de4fa8910e4d47e5e6404e4a2d4',
        ['ffmpeg.exe', 'ffprobe.exe'],
    ),
}


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def git_commit_sha():
    try:
        return subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=str(ROOT), text=True).strip()
    except Exception:
        return 'unknown'


def validate_ui_bundle(root: Path):
    for rel in REQUIRED_UI_FILES:
        p = root / rel
        if not p.is_file() or p.stat().st_size == 0:
            raise ValueError(f'Missing required UI asset in package: {rel}')
    html = (root / 'application/frontend/index.html').read_text(encoding='utf-8', errors='ignore')
    if 'chakra' not in html.lower():
        raise ValueError('Packaged index.html does not contain Chakra SRE Campus View branding!')
    assets = root / 'application/frontend/assets'
    if not any(assets.glob('*.js')):
        raise ValueError('Missing compiled JS bundle in application/frontend/assets/')
    if not any(assets.glob('*.css')):
        raise ValueError('Missing compiled CSS bundle in application/frontend/assets/')
    if not any(assets.glob('*.woff2')):
        raise ValueError('Missing bundled local .woff2 fonts in application/frontend/assets/')


def engines(stage):
    CACHE.mkdir(exist_ok=True)
    for name, (url, sha, files) in ARCHIVES.items():
        src = CACHE / url.split('/')[-1]
        if not src.exists() or digest(src) != sha:
            print('Fetching', name, flush=True)
            urllib.request.urlretrieve(url, src)
        if digest(src) != sha:
            raise ValueError('Archive checksum mismatch: ' + name)
        target = stage / 'streaming' / name
        target.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(src) as z:
            for item in files + ['LICENSE']:
                (entry,) = [n for n in z.namelist() if Path(n).name == item]
                (target / item).write_bytes(z.read(entry))
        (target / 'SOURCE.txt').write_text(url + '\nSHA256 ' + sha)
    shutil.copy2(ROOT / 'streaming/mediamtx/mediamtx.yml', stage / 'streaming/mediamtx')


def run(*args, cwd=ROOT):
    subprocess.run(list(map(str, args)), check=True, cwd=cwd)


def verify(archive):
    with tempfile.TemporaryDirectory(prefix='Campus Vision verification ') as tmp:
        with zipfile.ZipFile(archive) as z:
            if z.testzip():
                raise ValueError('ZIP CRC failure')
            z.extractall(tmp)
        root = Path(tmp) / 'CampusVision'
        manifest = json.loads((root / 'manifest.json').read_text())
        mutable = manifest.get('mutable_files', ['server-config.ini'])
        for file, checksum in manifest['files'].items():
            if file in mutable:
                continue
            if digest(root / file) != checksum:
                raise ValueError(file)
        assert (root / 'server-config.ini').is_file(), 'Missing editable server-config.ini'
        validate_ui_bundle(root)
        run(root / 'application/CampusVision-Server.exe', 'verify', cwd=root)
        print('Verified extracted ZIP (UI + streaming + API):', archive)


def build(mode):
    OUT.mkdir(exist_ok=True)
    if mode == 'verify':
        archives = list(OUT.glob('*.zip'))
        if not archives:
            raise FileNotFoundError('No packages to verify')
        for archive in archives:
            verify(archive)
        return
    # Always perform a completely clean frontend production build (never reuse stale dist)
    dist_dir = ROOT / 'frontend' / 'dist'
    if dist_dir.exists():
        shutil.rmtree(dist_dir)
    run('npm.cmd', 'ci', '--prefer-offline', '--no-audit', cwd=ROOT / 'frontend')
    for script in ('test', 'build'):
        run('npm.cmd', 'run', script, cwd=ROOT / 'frontend')
    run(sys.executable, '-m', 'PyInstaller', '--noconfirm', '--clean', 'CampusVision-Server.spec', cwd=ROOT / 'backend')
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        root = Path(tmp) / 'CampusVision'
        engines(root)
        app = root / 'application'
        shutil.copytree(ROOT / 'backend/dist/CampusVision-Server', app)
        shutil.copytree(ROOT / 'frontend/dist', app / 'frontend')
        validate_ui_bundle(root)
        for file in ROOT.glob('*.bat'):
            if file.name != 'Build-Offline-Package.bat':
                shutil.copy2(file, root)
        shutil.copy2(ROOT / 'server-config.ini', root / 'server-config.ini')
        for doc_txt in (
            'NETWORK-SETUP.txt',
            'THIN-CLIENT-SETUP.txt',
            'OFFLINE-INSTALLATION-GUIDE.txt',
            'CHANGE-SERVER-IP.txt',
            'TROUBLESHOOTING.txt',
        ):
            if (ROOT / doc_txt).exists():
                shutil.copy2(ROOT / doc_txt, root / doc_txt)
        (root / 'certificates').mkdir(exist_ok=True)
        shutil.copytree(ROOT / 'docs', root / 'docs')
        shutil.copy2(ROOT / 'docs/OFFLINE.md', root / 'READ-ME-FIRST.txt')
        if mode == 'migration':
            run(sys.executable, ROOT / 'backend/portable.py', 'export', root / 'migration.cvb')
        mutable = ['server-config.ini']
        manifest = dict(
            version=VERSION,
            mode=mode,
            source_commit=git_commit_sha(),
            mutable_files=mutable,
            files={
                p.relative_to(root).as_posix(): digest(p)
                for p in root.rglob('*')
                if p.is_file() and p.relative_to(root).as_posix() not in mutable
            },
        )
        (root / 'manifest.json').write_text(json.dumps(manifest, indent=2))
        name = f'CampusVision-{mode.title()}-LAN-v{VERSION}-x64.zip'
        archive = Path(tmp) / name
        with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=4) as z:
            for p in root.rglob('*'):
                if p.is_file():
                    z.write(p, p.relative_to(tmp))
        verify(archive)
        dest = OUT / name
        archive.replace(dest)
        dest.with_suffix('.sha256').write_text(digest(dest) + '  ' + name + '\n')
        print('READY:', dest, dest.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--mode', choices=['fresh', 'migration', 'update', 'verify'], required=True)
    build(parser.parse_args().mode)
