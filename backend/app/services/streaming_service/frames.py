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
            return f'http://127.0.0.1:{settings.MEDIAMTX_HLS_PORT}/{name}/index.m3u8'
    finally:
        t=asyncio.create_task(expire(120 if success else 0))
        tasks.add(t)
        t.add_done_callback(tasks.discard)
