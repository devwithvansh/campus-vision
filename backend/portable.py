"""Single entry point for the Windows distribution and its offline checks."""
import base64
import getpass
import json
import hashlib
import os
from pathlib import Path
import shutil
import socket
import sqlite3
import subprocess as sp
import sys
import tempfile
import threading
import time
import urllib.request
import webbrowser
from contextlib import closing
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

frozen = getattr(sys, 'frozen', False)
root = Path(sys.executable if frozen else __file__).resolve().parents[1]
os.environ.update(CAMPUS_VISION_ROOT=str(root), CV_HOST='127.0.0.1', NO_PROXY='127.0.0.1,localhost')
os.environ.pop('CV_MASTER_KEY', None)
os.environ.pop('CV_DATABASE_URL', None)
os.chdir(root)
command = [sys.executable] if frozen else [sys.executable, str(Path(__file__).resolve())]
data = root/'data'
db = data/'database/campus_vision.db'
key = data/'security/master.key'
mt = root/'streaming/mediamtx/mediamtx.exe'
ff = root/'streaming/ffmpeg/ffmpeg.exe'
probe = ff.with_name('ffprobe.exe')
state = root/'temporary'
portfile = state/'port'
stop = state/'stop'
log = root/'logs/launcher.log'
hidden = getattr(sp,'CREATE_NO_WINDOW',0)
for d in (state,log.parent,db.parent,key.parent,data/'backups'):
    d.mkdir(exist_ok=True,parents=True)

def cipher(password,salt):
    k=Scrypt(salt=salt,length=32,n=2**16,r=8,p=1).derive(password.encode())
    return Fernet(base64.urlsafe_b64encode(k))

def snapshot(dest):
    with closing(sqlite3.connect(db)) as source, closing(sqlite3.connect(dest)) as target:
        source.backup(target)

def archive(dest):
    if not db.exists(): raise ValueError('No database yet')
    pw=getpass.getpass('New backup passphrase (12+ characters): ')
    if len(pw)<12 or getpass.getpass('Confirm passphrase: ')!=pw: raise ValueError('Invalid passphrase')
    salt=os.urandom(16)
    with tempfile.TemporaryDirectory(dir=state) as tmp:
        snap=Path(tmp)/'snapshot'
        snapshot(snap)
        secret=key.read_bytes().strip() if key.exists() else Fernet.generate_key()
        with closing(sqlite3.connect(snap)) as conn:
            for token, in conn.execute("select encrypted_credentials from cameras where encrypted_credentials != ''"):
                Fernet(secret).decrypt(token.encode())
        with dest.open('xb') as f: f.write(salt+cipher(pw,salt).encrypt(secret+snap.read_bytes()))
    print('Encrypted backup:',dest)

def restore(src):
    if portfile.exists(): raise RuntimeError('Stop Campus Vision before restoring')
    blob=src.read_bytes()
    content=cipher(getpass.getpass('Backup passphrase: '),blob[:16]).decrypt(blob[16:])
    old=Fernet(content[:44])
    new=key.read_bytes().strip() if key.exists() else Fernet.generate_key()
    with tempfile.TemporaryDirectory(dir=state) as tmp:
        candidate=Path(tmp)/'restore.db'
        candidate.write_bytes(content[44:])
        with closing(sqlite3.connect(candidate)) as c:
            if c.execute('pragma integrity_check').fetchone()[0]!='ok' or c.execute('pragma foreign_key_check').fetchall():
                raise ValueError('Database integrity failed')
            for ident,token in c.execute("select id,encrypted_credentials from cameras where encrypted_credentials != ''").fetchall():
                val=Fernet(new).encrypt(old.decrypt(token.encode())).decode()
                c.execute('update cameras set encrypted_credentials=? where id=?',(val,ident))
            c.commit()
        if db.exists(): archive(data/'backups'/f'before-restore-{time.time_ns()}.cvb')
        if not key.exists(): key.write_bytes(new)
        with closing(sqlite3.connect(candidate)) as source, closing(sqlite3.connect(db)) as target:
            source.backup(target)
    print('Restore completed')

def get(url):
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url,timeout=4) as r: return r.read()

def wait(check,seconds=35):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        try:
            if check(): return
        except (OSError,ValueError): pass
        time.sleep(.35)
    raise RuntimeError('Readiness timeout. See logs in '+str(log.parent))

def base():
    return 'http://127.0.0.1:'+portfile.read_text().strip()

def ready():
    info=json.loads(get(base()+'/api/health'))
    return info.get('app')=='Campus Vision' and info.get('database')=='ok' and json.loads(get(base()+'/api/system/streaming-status'))['gateway_running'] and b'<html' in get(base()+'/').lower()

def gateway():
    return get('http://127.0.0.1:9997/v3/paths/list')

def start_engine():
    with log.open('ab') as out:
        return sp.Popen([mt,'mediamtx.yml'],cwd=mt.parent,stdout=out,stderr=out,creationflags=hidden)

def end(proc):
    if proc.poll() is None:
        proc.terminate()
        proc.wait(timeout=8)

def run_service():
    import uvicorn
    from app.main import app
    stop.unlink(missing_ok=True)
    # Refuse to attach cameras to a different gateway.
    for port in (9997,8554,8888,8889):
        with socket.socket() as s: s.bind(('127.0.0.1',port))
    engine=start_engine()
    server=None
    try:
        wait(lambda:engine.poll() is None and gateway(),12)
        with socket.socket() as sock:
            try: sock.bind(('127.0.0.1',8080))
            except OSError: sock.bind(('127.0.0.1',0))
            portfile.write_text(str(sock.getsockname()[1]))
            failures=0
            while not stop.exists():
                if engine.poll() is not None:
                    failures+=1
                    if failures>5: raise RuntimeError('Repeated gateway failure')
                    time.sleep(min(8,failures))
                    engine=start_engine()
                if server is None or not worker.is_alive():
                    if server is not None: failures+=1
                    if failures>5: raise RuntimeError('Repeated backend failure')
                    server=uvicorn.Server(uvicorn.Config(app,access_log=False,timeout_graceful_shutdown=5))
                    worker=threading.Thread(target=server.run,kwargs={'sockets':[sock.dup()]},daemon=True)
                    worker.start()
                time.sleep(.6)
            if server:
                server.should_exit=True
                worker.join(10)
    finally:
        end(engine)
        portfile.unlink(missing_ok=True)
        stop.unlink(missing_ok=True)

def start():
    if portfile.exists():
        try:
            if ready(): return
        except (OSError,ValueError): pass
        raise RuntimeError('Existing instance unavailable. Check logs and stop it first.')
    if (root/'migration.cvb').exists() and not db.exists(): restore(root/'migration.cvb')
    for file in (ff,probe,mt,mt.with_name('mediamtx.yml')):
        if not file.is_file(): raise FileNotFoundError(file)
    if log.exists() and log.stat().st_size>5000000: log.replace(log.with_suffix('.old'))
    with log.open('ab') as out:
        p=sp.Popen(command+['serve'],stdout=out,stderr=out,stdin=sp.DEVNULL,creationflags=hidden)
    def check():
        if p.poll() is not None: raise RuntimeError('Startup failed. See '+str(log))
        return ready()
    wait(check)

def shutdown():
    if portfile.exists():
        stop.touch()
        wait(lambda:not portfile.exists(),20)

def publish(webcam=False):
    source=['-f','dshow','-i','video='+os.environ.get('CV_WEBCAM','HP TrueVision HD Camera')] if webcam else ['-re','-f','lavfi','-i','testsrc2=size=640x360:rate=15']
    url='rtsp://127.0.0.1:8554/'+('webcam' if webcam else 'verification')
    p=sp.Popen([ff,'-nostdin','-loglevel','error',*source,'-an','-c:v','libx264','-pix_fmt','yuv420p','-preset','ultrafast','-tune','zerolatency','-g','15','-rtsp_transport','tcp','-f','rtsp',url])
    try:
        time.sleep(2)
        if p.poll() is not None: raise RuntimeError('FFmpeg could not start the source')
        sp.run([probe,'-v','error','-rtsp_transport','tcp','-show_streams',url],check=True,timeout=18,stdout=sp.DEVNULL)
        path=url.split('/')[-1]
        wait(lambda:b'#EXTM3U' in get('http://127.0.0.1:8888/'+path+'/index.m3u8'),18)
        sp.run([ff,'-v','error','-rtsp_transport','tcp','-i',url,'-frames:v','1','-f','null','-'],check=True,timeout=18)
        if webcam:
            print('Publishing',url,'while this window is open. Close with Ctrl+C.')
            webbrowser.open(base()+'/?webcam=1')
            p.wait()
    finally: end(p)

def verify_files():
    manifest=json.loads((root/'manifest.json').read_text())
    for file,h in manifest['files'].items():
        with (root/file).open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=h: raise ValueError(file)
    return manifest

def upgrade():
    # Side-by-side cutover. The old program and original database remain intact.
    target=verify_files()
    if target['mode']!='update': raise ValueError('Extract an Update package into a new directory')
    old=Path(input('Existing CampusVision directory: ').strip().strip('"')).resolve()
    exe=old/'application/CampusVision-Server.exe'
    if root==old or old in root.parents or root in old.parents or db.exists() or not exe.exists():
        raise ValueError('Expected separate old and new installation directories')
    previous=json.loads((old/'manifest.json').read_text())
    if tuple(map(int,previous['version'].split('.')))>tuple(map(int,target['version'].split('.'))):
        raise ValueError('Downgrade refused')
    if (old/'temporary/port').exists(): sp.run([exe,'stop'],cwd=old,check=True,timeout=40)
    if (old/'temporary/server.pid').exists(): raise ValueError('Stop the old application before updating')
    if not (old/'data/database/campus_vision.db').exists(): raise ValueError('No previous database')
    try:
        shutil.copytree(old/'data',data,dirs_exist_ok=True)
        start()
        publish()
    except Exception:
        shutdown()
        data.rename(root/('failed-update-'+str(time.time_ns())))
        if previous['version']==target['version']: sp.run([exe,'silent'],cwd=old,timeout=60)
        else: os.startfile(str(old/'Start-CampusVision.bat'))
        raise
    print('Update verified. Keep the new directory and re-create any shortcuts.')
    webbrowser.open(base())

def main(action):
    if action=='update': return upgrade()
    if action=='serve': return run_service()
    if action=='stop': return shutdown()
    if action=='backup': return archive(data/'backups'/f'CampusVision-{time.time_ns()}.cvb')
    if action=='export': return archive(Path(sys.argv[2]))
    if action=='restore':
        path=Path(input('Full path to .cvb file: ').strip().strip('"'))
        if not path.is_file(): raise FileNotFoundError(path)
        shutdown()
        restore(path)
    if action=='restart': shutdown()
    if action=='verify':
        verify_files()
        running=portfile.exists()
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
    if action=='webcam': return publish(True)
    print('Ready:',base())
    if action!='silent': webbrowser.open(base())

if __name__=='__main__': main(sys.argv[1] if len(sys.argv)>1 else 'start')
