"""Decode through a local gateway. Camera credentials stay out of process arguments."""
import asyncio
import secrets
import subprocess
from pathlib import Path
import httpx
from app.core.config import settings

slots = asyncio.Semaphore(4)
tasks = set()

async def decode(binary, path, timeout=12):
    if not binary:
        return False
    def check():
        try:
            frame = subprocess.run([str(binary), '-nostdin','-v','error','-rtsp_transport','tcp',
                '-i',f'rtsp://127.0.0.1:{settings.MEDIAMTX_RTSP_PORT}/{path}',
                '-an','-frames:v','1','-vf','scale=16:16','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
                stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=timeout)
            return frame.returncode==0 and len(frame.stdout)==768
        except (OSError,subprocess.TimeoutExpired):
            return False
    async with slots:
        return await asyncio.to_thread(check)

async def preview(source, transport, timeout):
    from .mediamtx import mediamtx_service as gateway
    name='preview_'+secrets.token_hex(12)
    url=gateway.api_url+'/v3/config/paths/'
    async def expire(delay):
        try:
            await asyncio.sleep(delay)
        finally:
            try:
                async with httpx.AsyncClient(trust_env=False) as client:
                    await client.delete(url+'delete/'+name+'_avc')
                    await client.delete(url+'delete/'+name)
            except httpx.HTTPError:
                pass
    try:
        async with httpx.AsyncClient(trust_env=False) as client:
            res=await client.post(url+'add/'+name,json={'source':source,'sourceOnDemand':True,
                'rtspTransport':transport.lower(),'sourceOnDemandCloseAfter':'3s'})
            res.raise_for_status()
    except httpx.HTTPError:
        return None
    success=False
    try:
        success=await decode(gateway.find_ffmpeg(),name,timeout+5)
        if success:
            target=await browser_path(name)
            return f'http://127.0.0.1:{settings.MEDIAMTX_HLS_PORT}/{target}/index.m3u8'
    finally:
        t=asyncio.create_task(expire(120 if success else 0))
        tasks.add(t)
        t.add_done_callback(tasks.discard)


async def browser_path(name):
    """Use one on-demand transcoder for HEVC viewers of this profile."""
    from .mediamtx import mediamtx_service as gateway
    async with httpx.AsyncClient(trust_env=False,timeout=3) as client:
        path=await client.get(gateway.api_url+'/v3/paths/get/'+name)
        if path.status_code!=200 or 'H265' not in (path.json().get('tracks') or []):
            return name
        target=name+'_avc'
        api=gateway.api_url+'/v3/config/paths/'
        if (await client.get(api+'get/'+target)).is_success: return target
        # The executable and arguments are fixed locally. Never pass a camera URL to a shell.
        if not name.replace('_','').isalnum(): raise ValueError('Bad internal path')
        exe='../ffmpeg/ffmpeg.exe' if (settings.FFMPEG_DIR/'ffmpeg.exe').exists() else 'ffmpeg'
        local=f'rtsp://127.0.0.1:{settings.MEDIAMTX_RTSP_PORT}/'
        command=(f'{exe} -nostdin -loglevel error -rtsp_transport tcp -i {local}{name} '
                 f'-an -c:v libx264 -pix_fmt yuv420p -preset veryfast -tune zerolatency -g 25 '
                 f'-rtsp_transport tcp -f rtsp {local}{target}')
        res=await client.post(api+'add/'+target,json={'source':'publisher','runOnDemand':command,
            'runOnDemandRestart':True,'runOnDemandCloseAfter':'5s'})
        if not res.is_success and not (await client.get(api+'get/'+target)).is_success:
            raise RuntimeError('Cannot create AVC profile')
        return target
