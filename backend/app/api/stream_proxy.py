"""Same-origin reverse proxy for browser-facing HLS and WebRTC WHEP signaling.

Thin clients connect ONLY to the central Campus Vision HTTP/HTTPS port.
MediaMTX API (9997), RTSP (8554), HLS (8888), and WebRTC signaling (8889)
stay strictly on loopback (127.0.0.1) behind this authenticated proxy.
"""
from __future__ import annotations

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import StreamingResponse

from app.core.auth import auth_is_required, extract_session_user
from app.core.network_config import load_server_config

router = APIRouter(prefix="/media", tags=["media-proxy"])


def _check_media_auth(request: Request) -> None:
    if auth_is_required() and not extract_session_user(request):
        raise HTTPException(status_code=401, detail="Authentication required")


def _safe_path_segment(name: str) -> bool:
    return bool(name) and all(c.isalnum() or c in ("_", "-", ".") for c in name) and ".." not in name


@router.api_route("/hls/{stream_path}/{file_path:path}", methods=["GET", "HEAD", "OPTIONS"])
async def proxy_hls(stream_path: str, file_path: str, request: Request):
    _check_media_auth(request)
    if not _safe_path_segment(stream_path) or ".." in file_path:
        raise HTTPException(status_code=400, detail="Invalid stream path")
    cfg = load_server_config()
    target_url = f"http://127.0.0.1:{cfg.hls_port}/{stream_path}/{file_path}"
    if request.url.query:
        target_url += f"?{request.url.query}"

    headers = {}
    if "range" in request.headers:
        headers["range"] = request.headers["range"]

    async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
        try:
            resp = await client.request(request.method, target_url, headers=headers)
        except httpx.HTTPError:
            raise HTTPException(status_code=502, detail="Streaming gateway unavailable")

    out_headers = {}
    for h in ("content-type", "cache-control", "accept-ranges", "content-range"):
        if h in resp.headers:
            out_headers[h] = resp.headers[h]
    return Response(content=resp.content, status_code=resp.status_code, headers=out_headers)


@router.api_route(
    "/webrtc/{stream_path}/whep{rest:path}",
    methods=["POST", "PATCH", "DELETE", "OPTIONS"],
)
async def proxy_webrtc_whep(stream_path: str, rest: str, request: Request):
    _check_media_auth(request)
    if not _safe_path_segment(stream_path) or ".." in rest:
        raise HTTPException(status_code=400, detail="Invalid stream path")
    cfg = load_server_config()
    target_url = f"http://127.0.0.1:{cfg.webrtc_port}/{stream_path}/whep{rest}"
    body = await request.body()
    headers = {}
    for h in ("content-type", "accept", "if-match"):
        if h in request.headers:
            headers[h] = request.headers[h]

    async with httpx.AsyncClient(trust_env=False, timeout=15.0) as client:
        try:
            resp = await client.request(request.method, target_url, content=body, headers=headers)
        except httpx.HTTPError:
            raise HTTPException(status_code=502, detail="WebRTC signaling gateway unavailable")

    out_headers = {}
    for h in ("content-type", "etag", "link", "accept-patch"):
        if h in resp.headers:
            out_headers[h] = resp.headers[h]
    if "location" in resp.headers:
        loc = resp.headers["location"]
        if loc.startswith(f"/{stream_path}/whep"):
            out_headers["location"] = f"/media/webrtc{loc}"
        else:
            out_headers["location"] = loc
    return Response(content=resp.content, status_code=resp.status_code, headers=out_headers)
