"""Run against a disposable extracted distribution only, never an operator database."""
from pathlib import Path
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()
assert not (root/'data/database/campus_vision.db').exists(), 'Expected a new disposable package'
exe=root/'application/CampusVision-Server.exe'
ff=root/'streaming/ffmpeg/ffmpeg.exe'

def command(action):
    subprocess.run([exe,action],cwd=root,check=True,timeout=90)

def verify_feed(browser,base,encoder):
    publisher=subprocess.Popen([ff,'-nostdin','-v','error','-re','-f','lavfi','-i','testsrc2=size=640x360:rate=15',
        '-c:v',encoder,'-pix_fmt','yuv420p','-preset','ultrafast','-g','15','-tune','zerolatency',
        '-rtsp_transport','tcp','-f','rtsp','rtsp://127.0.0.1:8554/verification'])
    try:
        time.sleep(3)
        assert publisher.poll() is None
        page=browser.new_page(viewport={'width':1366,'height':768})
        errors=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.on('response',lambda r: print('Media response',r.status,r.url) if r.status>=400 or 'whep' in r.url or 'index.m3u8' in r.url else None)
        page.goto(base)
        api=page.request
        payload=dict(ip_address='127.0.0.1',rtsp_port=8554,main_stream_path='/verification',
                     sub_stream_path='/verification',camera_name='Generated pattern '+encoder)
        tested=api.post(base+'/api/cameras/test',data=payload,timeout=40000).json()
        assert tested.get('success') and tested.get('preview_url'),tested
        created=api.post(base+'/api/cameras',data=payload,timeout=50000)
        assert created.status==201,created.text()
        cam=created.json()
        assert cam['status']=='online',cam
        page.reload()
        page.wait_for_function("""()=>{const v=document.querySelector('video');return v&&v.videoWidth===640&&v.getVideoPlaybackQuality().totalVideoFrames>12}""",timeout=55000)
        assert not errors, errors
        print('PASS',encoder,'decoded frames in browser',page.locator('video').first.evaluate('v=>v.getVideoPlaybackQuality().totalVideoFrames'))
        assert api.delete(base+'/api/cameras/'+str(cam['id'])).ok
        page.close()
    finally:
        publisher.terminate()
        publisher.wait(timeout=10)

try:
    command('silent')
    base='http://127.0.0.1:'+(root/'temporary/port').read_text().strip()
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='msedge')
        for encoder in ('libx264','libx265'):
            verify_feed(browser,base,encoder)
        browser.close()
finally:
    command('stop')
