"""Single entry point for the Windows distribution, LAN hosting, and offline checks."""
import base64
import getpass
import hashlib
import json
import os
import shutil
import socket
import sqlite3
import subprocess as sp
import sys
import tempfile
import threading
import time
import urllib.request
import ssl
import webbrowser
from contextlib import closing
from pathlib import Path

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

frozen = getattr(sys, 'frozen', False)
root = Path(sys.executable if frozen else __file__).resolve().parents[1]
if not frozen:
    sys.path.insert(0, str(root / 'backend'))
os.environ.update(CAMPUS_VISION_ROOT=str(root), NO_PROXY='127.0.0.1,localhost')
os.environ.pop('CV_MASTER_KEY', None)
os.environ.pop('CV_DATABASE_URL', None)
os.chdir(root)

from app.core.network_config import (
    CONFIG_PATH,
    ServerConfig,
    detect_network_adapters,
    ensure_self_signed_cert,
    load_server_config,
    resolve_server_binding,
    save_server_config,
    validate_ip_string,
    validate_subnet_list,
)

command = [sys.executable] if frozen else [sys.executable, str(Path(__file__).resolve())]
data = root / 'data'
db = data / 'database/campus_vision.db'
key = data / 'security/master.key'
mt = root / 'streaming/mediamtx/mediamtx.exe'
ff = root / 'streaming/ffmpeg/ffmpeg.exe'
probe = ff.with_name('ffprobe.exe')
state = root / 'temporary'
portfile = state / 'port'
stop = state / 'stop'
runtime_mtx_yml = state / 'mediamtx.runtime.yml'
log = root / 'logs/launcher.log'
hidden = getattr(sp, 'CREATE_NO_WINDOW', 0)

for d in (state, log.parent, db.parent, key.parent, data / 'backups', root / 'certificates'):
    d.mkdir(exist_ok=True, parents=True)


def cipher(password, salt):
    k = Scrypt(salt=salt, length=32, n=2**16, r=8, p=1).derive(password.encode())
    return Fernet(base64.urlsafe_b64encode(k))


def snapshot(dest):
    with closing(sqlite3.connect(db)) as source, closing(sqlite3.connect(dest)) as target:
        source.backup(target)


def archive(dest):
    if not db.exists():
        raise ValueError('No database yet')
    pw = getpass.getpass('New backup passphrase (12+ characters): ')
    if len(pw) < 12 or getpass.getpass('Confirm passphrase: ') != pw:
        raise ValueError('Invalid passphrase')
    salt = os.urandom(16)
    with tempfile.TemporaryDirectory(dir=state) as tmp:
        snap = Path(tmp) / 'snapshot'
        snapshot(snap)
        secret = key.read_bytes().strip() if key.exists() else Fernet.generate_key()
        with closing(sqlite3.connect(snap)) as conn:
            for (token,) in conn.execute("select encrypted_credentials from cameras where encrypted_credentials != ''"):
                Fernet(secret).decrypt(token.encode())
        with dest.open('xb') as f:
            f.write(salt + cipher(pw, salt).encrypt(secret + snap.read_bytes()))
    print('Encrypted backup:', dest)


def restore(src):
    if portfile.exists():
        raise RuntimeError('Stop Campus Vision before restoring')
    blob = src.read_bytes()
    content = cipher(getpass.getpass('Backup passphrase: '), blob[:16]).decrypt(blob[16:])
    old = Fernet(content[:44])
    new = key.read_bytes().strip() if key.exists() else Fernet.generate_key()
    with tempfile.TemporaryDirectory(dir=state) as tmp:
        candidate = Path(tmp) / 'restore.db'
        candidate.write_bytes(content[44:])
        with closing(sqlite3.connect(candidate)) as c:
            if c.execute('pragma integrity_check').fetchone()[0] != 'ok' or c.execute('pragma foreign_key_check').fetchall():
                raise ValueError('Database integrity failed')
            for ident, token in c.execute("select id,encrypted_credentials from cameras where encrypted_credentials != ''").fetchall():
                val = Fernet(new).encrypt(old.decrypt(token.encode())).decode()
                c.execute('update cameras set encrypted_credentials=? where id=?', (val, ident))
            c.commit()
        if db.exists():
            archive(data / 'backups' / f'before-restore-{time.time_ns()}.cvb')
        if not key.exists():
            key.write_bytes(new)
        with closing(sqlite3.connect(candidate)) as source, closing(sqlite3.connect(db)) as target:
            source.backup(target)
    print('Restore completed')


def get(url):
    ctx = ssl._create_unverified_context() if url.startswith('https://') else None
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}),
        *([] if ctx is None else [urllib.request.HTTPSHandler(context=ctx)]),
    )
    with opener.open(url, timeout=4) as r:
        return r.read()


def wait(check, seconds=35):
    end_t = time.monotonic() + seconds
    while time.monotonic() < end_t:
        try:
            if check():
                return
        except (OSError, ValueError):
            pass
        time.sleep(0.35)
    raise RuntimeError('Readiness timeout. See logs in ' + str(log.parent))


def base():
    cfg = load_server_config()
    p = portfile.read_text().strip() if portfile.exists() else str(cfg.port)
    return f'{cfg.scheme}://127.0.0.1:{p}'


def ready():
    info = json.loads(get(base() + '/api/health'))
    cfg = load_server_config()
    mtx_ok = b'items' in get(f'http://127.0.0.1:{cfg.mediamtx_api_port}/v3/paths/list')
    return info.get('app') == 'Campus Vision' and info.get('database') == 'ok' and mtx_ok and b'<html' in get(base() + '/').lower()


def gateway():
    cfg = load_server_config()
    return get(f'http://127.0.0.1:{cfg.mediamtx_api_port}/v3/paths/list')


def write_runtime_mediamtx_config(cfg: ServerConfig, advertised_ip: str) -> Path:
    hosts = ['127.0.0.1']
    if advertised_ip and advertised_ip not in hosts:
        hosts.append(advertised_ip)
    udp_host = advertised_ip if cfg.is_lan_enabled and advertised_ip else '127.0.0.1'
    hosts_yaml = ', '.join(hosts)
    mtx_log = (root / 'logs' / 'mediamtx.log').as_posix()
    content = (
        f"logLevel: warn\n"
        f"logDestinations: [file]\n"
        f"logFile: \"{mtx_log}\"\n"
        f"api: yes\n"
        f"apiAddress: 127.0.0.1:{cfg.mediamtx_api_port}\n"
        f"rtsp: yes\n"
        f"rtspAddress: 127.0.0.1:{cfg.rtsp_port}\n"
        f"rtspTransports: [tcp, udp]\n"
        f"hls: yes\n"
        f"hlsAddress: 127.0.0.1:{cfg.hls_port}\n"
        f"hlsVariant: lowLatency\n"
        f"hlsSegmentCount: 7\n"
        f"hlsSegmentDuration: 1s\n"
        f"hlsPartDuration: 200ms\n"
        f"webrtc: yes\n"
        f"webrtcAddress: 127.0.0.1:{cfg.webrtc_port}\n"
        f"webrtcICEServers2: []\n"
        f"webrtcAdditionalHosts: [{hosts_yaml}]\n"
        f"webrtcIPsFromInterfaces: no\n"
        f"webrtcLocalUDPAddress: {udp_host}:{cfg.webrtc_udp_port}\n"
        f"rtmp: no\n"
        f"srt: no\n"
        f"paths:\n"
        f"  webcam:\n"
        f"    source: publisher\n"
        f"  verification:\n"
        f"    source: publisher\n"
        f"authInternalUsers:\n"
        f"  - user: any\n"
        f"    ips: ['127.0.0.1', '::1']\n"
        f"    permissions:\n"
        f"      - action: api\n"
        f"      - action: read\n"
        f"      - action: publish\n"
    )
    runtime_mtx_yml.write_text(content, encoding='utf-8')
    return runtime_mtx_yml


def start_engine(cfg: ServerConfig, advertised_ip: str):
    cfg_file = write_runtime_mediamtx_config(cfg, advertised_ip)
    with log.open('ab') as out:
        return sp.Popen([mt, str(cfg_file)], cwd=mt.parent, stdout=out, stderr=out, creationflags=hidden)


def end(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=8)
        except sp.TimeoutExpired:
            proc.kill()


def run_service():
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    os.environ.update(
        CV_HOST=resolved['bind_host'],
        CV_PORT=str(resolved['port']),
        CV_MEDIAMTX_RTSP_PORT=str(cfg.rtsp_port),
        CV_MEDIAMTX_HLS_PORT=str(cfg.hls_port),
        CV_MEDIAMTX_WEBRTC_PORT=str(cfg.webrtc_port),
        CV_MEDIAMTX_API_PORT=str(cfg.mediamtx_api_port),
        CV_MEDIAMTX_API_URL=f'http://127.0.0.1:{cfg.mediamtx_api_port}',
    )
    import uvicorn
    from app.main import app

    stop.unlink(missing_ok=True)
    for port in (cfg.mediamtx_api_port, cfg.rtsp_port, cfg.hls_port, cfg.webrtc_port):
        with socket.socket() as s:
            s.bind(('127.0.0.1', port))

    ssl_kwargs = {}
    if cfg.enable_https:
        cert_p, key_p = ensure_self_signed_cert(resolved['advertised_ip'], cfg.hostname)
        ssl_kwargs = {'ssl_certfile': str(cert_p), 'ssl_keyfile': str(key_p)}

    engine = start_engine(cfg, resolved['advertised_ip'])
    server = None
    try:
        wait(lambda: engine.poll() is None and gateway(), 12)
        with socket.socket() as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((resolved['bind_host'], resolved['port']))
            except OSError:
                sock.bind(('127.0.0.1', 0))
            portfile.write_text(str(sock.getsockname()[1]))
            failures = 0
            while not stop.exists():
                if engine.poll() is not None:
                    failures += 1
                    if failures > 5:
                        raise RuntimeError('Repeated gateway failure')
                    time.sleep(min(8, failures))
                    engine = start_engine(cfg, resolved['advertised_ip'])
                if server is None or not worker.is_alive():
                    if server is not None:
                        failures += 1
                    if failures > 5:
                        raise RuntimeError('Repeated backend failure')
                    server = uvicorn.Server(
                        uvicorn.Config(
                            app,
                            access_log=False,
                            timeout_graceful_shutdown=5,
                            **ssl_kwargs,
                        )
                    )
                    worker = threading.Thread(target=server.run, kwargs={'sockets': [sock.dup()]}, daemon=True)
                    worker.start()
                time.sleep(0.6)
            if server:
                server.should_exit = True
                worker.join(10)
    finally:
        end(engine)
        portfile.unlink(missing_ok=True)
        stop.unlink(missing_ok=True)


def start():
    if portfile.exists():
        try:
            if ready():
                return
        except (OSError, ValueError):
            pass
        # Auto-clean stale port file left behind after a crash or PC restart
        stale_port = None
        try:
            stale_port = int(portfile.read_text().strip())
        except (OSError, ValueError):
            pass
        if stale_port is not None:
            cfg = load_server_config()
            resolved = resolve_server_binding(cfg)
            with socket.socket() as probe_sock:
                try:
                    probe_sock.bind((resolved['bind_host'], stale_port))
                except OSError:
                    raise RuntimeError('Existing instance unavailable. Check logs and stop it first.')
        portfile.unlink(missing_ok=True)
        stop.unlink(missing_ok=True)
    if (root / 'migration.cvb').exists() and not db.exists():
        restore(root / 'migration.cvb')
    for file in (ff, probe, mt):
        if not file.is_file():
            raise FileNotFoundError(file)
    if log.exists() and log.stat().st_size > 5000000:
        log.replace(log.with_suffix('.old'))
    with log.open('ab') as out:
        p = sp.Popen(command + ['serve'], stdout=out, stderr=out, stdin=sp.DEVNULL, creationflags=hidden)

    def check():
        if p.poll() is not None:
            raise RuntimeError('Startup failed. See ' + str(log))
        return ready()

    wait(check)


def shutdown():
    if portfile.exists():
        stop.touch()
        wait(lambda: not portfile.exists(), 20)


def publish(webcam=False):
    cfg = load_server_config()
    source = (
        ['-f', 'dshow', '-i', 'video=' + os.environ.get('CV_WEBCAM', 'HP TrueVision HD Camera')]
        if webcam
        else ['-re', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=15']
    )
    url = f'rtsp://127.0.0.1:{cfg.rtsp_port}/' + ('webcam' if webcam else 'verification')
    p = sp.Popen(
        [
            ff, '-nostdin', '-loglevel', 'error', *source, '-an',
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast',
            '-tune', 'zerolatency', '-g', '15', '-rtsp_transport', 'tcp', '-f', 'rtsp', url,
        ]
    )
    try:
        time.sleep(2)
        if p.poll() is not None:
            raise RuntimeError('FFmpeg could not start the source')
        sp.run([probe, '-v', 'error', '-rtsp_transport', 'tcp', '-show_streams', url], check=True, timeout=18, stdout=sp.DEVNULL)
        path = url.split('/')[-1]
        wait(lambda: b'#EXTM3U' in get(f'http://127.0.0.1:{cfg.hls_port}/{path}/index.m3u8'), 18)
        sp.run([ff, '-v', 'error', '-rtsp_transport', 'tcp', '-i', url, '-frames:v', '1', '-f', 'null', '-'], check=True, timeout=18)
        if webcam:
            print('Publishing', url, 'while this window is open. Close with Ctrl+C.')
            webbrowser.open(base() + '/?webcam=1')
            p.wait()
    finally:
        end(p)


def verify_files():
    manifest = json.loads((root / 'manifest.json').read_text())
    mutable = manifest.get('mutable_files', ['server-config.ini'])
    for file, h in manifest['files'].items():
        if file in mutable:
            continue
        with (root / file).open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != h:
                raise ValueError(file)
    return manifest


def upgrade():
    target = verify_files()
    if target['mode'] != 'update':
        raise ValueError('Extract an Update package into a new directory')
    old = Path(input('Existing CampusVision directory: ').strip().strip('"')).resolve()
    exe = old / 'application/CampusVision-Server.exe'
    if root == old or old in root.parents or root in old.parents or db.exists() or not exe.exists():
        raise ValueError('Expected separate old and new installation directories')
    previous = json.loads((old / 'manifest.json').read_text())
    if tuple(map(int, previous['version'].split('.'))) > tuple(map(int, target['version'].split('.'))):
        raise ValueError('Downgrade refused')
    if (old / 'temporary/port').exists():
        sp.run([exe, 'stop'], cwd=old, check=True, timeout=40)
    if (old / 'temporary/server.pid').exists():
        raise ValueError('Stop the old application before updating')
    if not (old / 'data/database/campus_vision.db').exists():
        raise ValueError('No previous database')
    try:
        shutil.copytree(old / 'data', data, dirs_exist_ok=True)
        # Preserve existing editable server-config.ini and TLS certs
        if (old / 'server-config.ini').exists():
            shutil.copy2(old / 'server-config.ini', root / 'server-config.ini')
        if (old / 'certificates').exists():
            shutil.copytree(old / 'certificates', root / 'certificates', dirs_exist_ok=True)
        start()
        publish()
    except Exception:
        shutdown()
        data.rename(root / ('failed-update-' + str(time.time_ns())))
        if previous['version'] == target['version']:
            sp.run([exe, 'silent'], cwd=old, timeout=60)
        else:
            os.startfile(str(old / 'Start-CampusVision.bat'))
        raise
    print('Update verified. Existing database, credentials, and server-config.ini preserved.')
    webbrowser.open(base())


def configure_firewall():
    cfg = load_server_config()
    if os.name != 'nt':
        print('[INFO] Windows Firewall rules are only applicable on Windows.')
        return
    subnets = ','.join(cfg.allowed_subnets) if cfg.allowed_subnets else 'LocalSubnet'
    tcp_rule = 'Campus Vision Web Server'
    udp_rule = 'Campus Vision WebRTC UDP'
    print('==================================================')
    print('       CAMPUS VISION FIREWALL CONFIGURATION')
    print('==================================================')
    print(f'Web Port (TCP)     : {cfg.port}')
    print(f'WebRTC Media (UDP) : {cfg.webrtc_udp_port}')
    print(f'Allowed Subnets    : {subnets}')
    print('Internal ports (9997, 8554, 8888, 8889) remain private.')
    print('--------------------------------------------------')
    ans = input('Apply scoped inbound rules now? [Y/N]: ').strip().lower()
    if ans != 'y':
        return
    for name in (tcp_rule, udp_rule):
        sp.run(['netsh', 'advfirewall', 'firewall', 'delete', 'rule', f'name={name}'], capture_output=True)
    sp.run([
        'netsh', 'advfirewall', 'firewall', 'add', 'rule',
        f'name={tcp_rule}', 'dir=in', 'action=allow', 'protocol=TCP',
        f'localport={cfg.port}', f'remoteip={subnets}', 'profile=private,domain',
    ], check=False)
    sp.run([
        'netsh', 'advfirewall', 'firewall', 'add', 'rule',
        f'name={udp_rule}', 'dir=in', 'action=allow', 'protocol=UDP',
        f'localport={cfg.webrtc_udp_port}', f'remoteip={subnets}', 'profile=private,domain',
    ], check=False)
    print('[OK] Firewall rules updated (Admin prompt required if not elevated).')


def test_network():
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    print('==================================================')
    print('          CAMPUS VISION NETWORK TEST')
    print('==================================================')
    adapters = detect_network_adapters()
    print(f"[{'PASS' if adapters else 'WARN'}] Active network adapters found: {len(adapters)}")
    print(f"[{'PASS' if not resolved['warnings'] else 'WARN'}] Server IP: {resolved['advertised_ip']} (mode={resolved['mode']})")
    for w in resolved['warnings']:
        print('   WARNING:', w)
    try:
        health = json.loads(get(base() + '/api/health'))
        print(f"[PASS] Backend running (version {health.get('version')})")
        print(f"[{'PASS' if health.get('database') == 'ok' else 'FAIL'}] Database connected")
    except Exception:
        print('[FAIL] Backend not responding (run Start-CampusVision.bat)')
    try:
        mtx = json.loads(get(f'http://127.0.0.1:{cfg.mediamtx_api_port}/v3/paths/list'))
        print(f"[PASS] Streaming gateway running ({len(mtx.get('items', []))} active paths)")
    except Exception:
        print('[FAIL] Streaming gateway not running')
    print(f"[{'PASS' if ff.is_file() else 'FAIL'}] FFmpeg available")
    print(f"[{'PASS' if probe.is_file() else 'FAIL'}] FFprobe available")
    print(f"\nLocal Access : {resolved['local_url']}")
    print(f"LAN Access   : {resolved['client_url']}")
    print('Internet     : Not Connected — Not Required')
    print('==================================================')


def interactive_network_menu():
    while True:
        cfg = load_server_config()
        resolved = resolve_server_binding(cfg)
        ad_name = resolved['adapter']['name'] if resolved.get('adapter') else 'None (Localhost)'
        print('\n==================================================')
        print('                  CAMPUS VISION')
        print('              NETWORK CONFIGURATION')
        print('==================================================')
        print(f"Current Hosting Mode   : {resolved['mode']}")
        print(f"Current Server IP      : {resolved['advertised_ip']}")
        print(f"Current Port           : {cfg.port}")
        print(f"Current Adapter        : {ad_name}")
        print(f"IP Configuration       : {cfg.ip_mode}")
        print(f"Allowed Network        : {','.join(cfg.allowed_subnets)}")
        print(f"Require Login          : {'YES' if cfg.require_login else 'NO'}")
        print(f"HTTPS Enabled          : {'YES' if cfg.enable_https else 'NO'}")
        print(f"Client Access URL      : {resolved['client_url']}")
        print('==================================================')
        print('[1] Enable Automatic IP Detection')
        print('[2] Set Server IP Manually')
        print('[3] Change Application Port')
        print('[4] Select Network Adapter')
        print('[5] Configure Allowed LAN Subnets')
        print('[6] Enable LAN Hosting')
        print('[7] Enable Localhost Only')
        print('[8] Display Available IP Addresses')
        print('[9] Test Server Configuration')
        print('[10] Configure Windows Firewall')
        print('[11] Display Client Access URL')
        print('[12] Toggle Require Login / HTTPS')
        print('[13] Save Changes and Restart Application')
        print('[14] Exit')
        choice = input('\nEnter your choice: ').strip()

        if choice == '1':
            cfg.ip_mode = 'AUTO'
            cfg.server_ip = ''
            save_server_config(cfg)
            print('[OK] Automatic IP detection enabled.')
        elif choice == '2':
            ip_val = input('Enter Server IPv4 address: ').strip()
            ok, err = validate_ip_string(ip_val)
            if not ok:
                print('[ERROR]', err)
                continue
            cfg.ip_mode = 'MANUAL'
            cfg.server_ip = ip_val
            save_server_config(cfg)
            print(f'[OK] Manual IP set to {ip_val}.')
        elif choice == '3':
            raw = input('Enter Application Port (1-65535): ').strip()
            try:
                p = int(raw)
                if not (1 <= p <= 65535):
                    raise ValueError
                cfg.port = p
                save_server_config(cfg)
                print(f'[OK] Port set to {p}.')
            except ValueError:
                print('[ERROR] Invalid port number.')
        elif choice == '4':
            ads = detect_network_adapters(include_virtual=True)
            for idx, a in enumerate(ads, 1):
                print(f'[{idx}] {a.name} — {a.ip_address} ({a.cidr}) {"[virtual]" if a.is_virtual else ""}')
            sel = input('Select adapter number: ').strip()
            try:
                chosen = ads[int(sel) - 1]
                cfg.preferred_adapter = chosen.name
                cfg.ip_mode = 'AUTO'
                save_server_config(cfg)
                print(f'[OK] Selected adapter: {chosen.name}')
            except Exception:
                print('[ERROR] Invalid selection.')
        elif choice == '5':
            raw = input('Enter allowed CIDR subnets (comma-separated, e.g. 192.168.1.0/24): ').strip()
            subs = [s.strip() for s in raw.split(',') if s.strip()]
            ok, err = validate_subnet_list(subs)
            if not ok:
                print('[ERROR]', err)
                continue
            cfg.allowed_subnets = subs
            save_server_config(cfg)
            print('[OK] Allowed subnets updated.')
        elif choice == '6':
            cfg.mode = 'LAN'
            cfg.enable_lan_access = True
            cfg.require_login = True
            save_server_config(cfg)
            print('[OK] LAN Hosting enabled (REQUIRE_LOGIN set to YES for security).')
        elif choice == '7':
            cfg.mode = 'LOCAL'
            cfg.enable_lan_access = False
            save_server_config(cfg)
            print('[OK] Switched to Localhost-Only mode.')
        elif choice == '8':
            for a in detect_network_adapters(include_virtual=True):
                print(f'  {a.name:20s} {a.ip_address:16s} {a.cidr:18s} {a.status}')
        elif choice == '9':
            test_network()
        elif choice == '10':
            configure_firewall()
        elif choice == '11':
            print('\nClient Access URL:', resolved['client_url'])
        elif choice == '12':
            rl = input(f'Require Login? [Y/N] (current {"Y" if cfg.require_login else "N"}): ').strip().lower()
            if rl in ('y', 'n'):
                cfg.require_login = rl == 'y'
            eh = input(f'Enable Offline HTTPS? [Y/N] (current {"Y" if cfg.enable_https else "N"}): ').strip().lower()
            if eh in ('y', 'n'):
                cfg.enable_https = eh == 'y'
            save_server_config(cfg)
            print('[OK] Security settings saved.')
        elif choice == '13':
            print(f'\nTarget Access URL: {resolved["client_url"]}')
            ans = input('Restart Campus Vision now? [Y/N]: ').strip().lower()
            if ans == 'y':
                shutdown()
                start()
                print('[OK] Restarted successfully at', resolved['client_url'])
        elif choice == '14':
            return


def print_startup_summary():
    cfg = load_server_config()
    resolved = resolve_server_binding(cfg)
    print('\n==================================================')
    print('                  CAMPUS VISION')
    print('          CENTRALIZED CAMERA MONITORING')
    print('==================================================')
    print(f"[OK] Config file      : {CONFIG_PATH.name}")
    print(f"[OK] Hosting mode     : {resolved['mode']}")
    print(f"[OK] Local access     : {resolved['local_url']}")
    if resolved['lan_enabled']:
        print(f"[OK] LAN client URL   : {resolved['client_url']}")
        print(f"[OK] Allowed subnets  : {', '.join(cfg.allowed_subnets)}")
    for w in resolved['warnings']:
        print(f"[WARN] {w}")
    print('==================================================\n')


def main(action):
    if action == 'update':
        return upgrade()
    if action == 'serve':
        return run_service()
    if action == 'stop':
        return shutdown()
    if action == 'network':
        return interactive_network_menu()
    if action == 'firewall':
        return configure_firewall()
    if action == 'test-network':
        return test_network()
    if action == 'backup':
        return archive(data / 'backups' / f'CampusVision-{time.time_ns()}.cvb')
    if action == 'export':
        return archive(Path(sys.argv[2]))
    if action == 'restore':
        path = Path(input('Full path to .cvb file: ').strip().strip('"'))
        if not path.is_file():
            raise FileNotFoundError(path)
        shutdown()
        restore(path)
    if action == 'restart':
        shutdown()
    if action == 'verify':
        verify_files()
        running = portfile.exists()
        try:
            start()
            publish()
            print('PASS: packaged API, UI, database, RTSP, HLS and frame decode')
        finally:
            if not running:
                shutdown()
                time.sleep(1)
        return
    start()
    print_startup_summary()
    if action == 'webcam':
        return publish(True)
    cfg = load_server_config()
    if action != 'silent' and cfg.auto_open_browser:
        webbrowser.open(base())


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'start')
