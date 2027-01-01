"""Camera management, testing, streaming, and bulk import API endpoints."""
from __future__ import annotations

import json
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.security import (
    encrypt_credentials,
    get_credential_username_hint,
    has_credentials,
    redact_text,
    validate_camera_address,
    validate_stream_url,
)
from app.database.session import get_db
from app.models.entities import Camera, CameraGroup
from app.schemas.schemas import (
    BulkImportRequest,
    CameraCreate,
    CameraOut,
    CameraTestRequest,
    CameraTestResult,
    CameraUpdate,
)
from app.services.health_service.monitor import health_monitor
from app.services.onvif_service.discovery import (
    MANUFACTURER_PRESETS,
    get_default_paths,
    run_camera_connection_test,
)
from app.services.streaming_service.mediamtx import mediamtx_service

router = APIRouter(prefix="/api/cameras", tags=["cameras"])


def _serialize_camera(cam: Camera) -> CameraOut:
    st = health_monitor.get_status(cam.id)
    custom_cfg = {}
    if cam.custom_stream_configuration:
        try:
            custom_cfg = json.loads(cam.custom_stream_configuration)
        except ValueError:
            custom_cfg = {}
    status_val = "disabled" if not cam.enabled else st.get("status", "offline")
    return CameraOut(
        id=cam.id,
        camera_name=cam.camera_name,
        ip_address=cam.ip_address,
        hostname=cam.hostname or "",
        manufacturer=cam.manufacturer or "Generic RTSP",
        model=cam.model or "",
        group_id=cam.group_id,
        group_name=cam.group.group_name if cam.group else None,
        location=cam.location or "",
        protocol=cam.protocol or "RTSP",
        rtsp_port=cam.rtsp_port,
        onvif_port=cam.onvif_port,
        http_port=cam.http_port,
        channel=cam.channel,
        has_credentials=has_credentials(cam.encrypted_credentials),
        username_hint=get_credential_username_hint(cam.encrypted_credentials),
        main_stream_path=cam.main_stream_path or "",
        sub_stream_path=cam.sub_stream_path or "",
        has_custom_stream_url=bool(custom_cfg.get("custom_stream_url")),
        preferred_profile=cam.preferred_profile or "auto",
        transport=cam.transport or "TCP",
        connection_timeout=cam.connection_timeout,
        auto_reconnect=cam.auto_reconnect,
        enabled=cam.enabled,
        resolution=cam.resolution or "",
        codec=cam.codec or "",
        fps=cam.fps,
        notes=cam.notes or "",
        status=status_val,
        status_message=st.get("status_message", ""),
        retry_in_seconds=st.get("retry_in_seconds"),
        last_connected_at=cam.last_connected_at,
        created_at=cam.created_at,
        updated_at=cam.updated_at,
    )


@router.get("/presets")
def list_manufacturer_presets() -> Dict[str, Any]:
    return {"presets": MANUFACTURER_PRESETS}


@router.get("", response_model=List[CameraOut])
def list_cameras(
    search: str = Query(default=""),
    group_id: int | None = Query(default=None),
    status: str = Query(default=""),
    db: Session = Depends(get_db),
):
    q = db.query(Camera)
    if group_id is not None:
        q = q.filter(Camera.group_id == group_id)
    cams = q.order_by(Camera.camera_name.asc()).all()
    results = [_serialize_camera(c) for c in cams]
    if search.strip():
        s = search.strip().lower()
        results = [
            r for r in results if s in r.camera_name.lower() or s in r.ip_address.lower()
        ]
    if status.strip() and status.strip().lower() != "all":
        st_filter = status.strip().lower()
        results = [r for r in results if r.status.lower() == st_filter]
    return results


def normalize_url(payload, address):
    if not payload.custom_stream_url:
        return
    from urllib.parse import urlsplit
    valid, reason=validate_stream_url(payload.custom_stream_url)
    if not valid:
        raise HTTPException(400, reason)
    url=urlsplit(payload.custom_stream_url)
    if url.hostname.lower()!=address.strip().lower():
        raise HTTPException(400,"Stream URL must match the specified camera address")
    payload.protocol=url.scheme.upper()
    payload.rtsp_port=url.port or 554
    payload.main_stream_path=(url.path or '/')+('?' + url.query if url.query else '')
    payload.sub_stream_path=payload.sub_stream_path or payload.main_stream_path


@router.post("/test", response_model=CameraTestResult)
async def test_camera_configuration(req: CameraTestRequest):
    normalize_url(req, req.ip_address)
    return await run_camera_connection_test(req)


@router.post("", response_model=CameraOut, status_code=201)
async def create_camera(payload: CameraCreate, db: Session = Depends(get_db)):
    ok, err = validate_camera_address(payload.ip_address)
    if not ok:
        raise HTTPException(status_code=400, detail=err)

    normalize_url(payload, payload.ip_address)
    if payload.custom_stream_url:
        u_ok, u_err = validate_stream_url(payload.custom_stream_url)
        if not u_ok:
            raise HTTPException(status_code=400, detail=u_err)

    if not payload.allow_duplicate:
        existing = (
            db.query(Camera)
            .filter(
                Camera.ip_address == payload.ip_address.strip(),
                Camera.rtsp_port == payload.rtsp_port,
                Camera.channel == payload.channel,
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"A camera with IP {payload.ip_address} (port {payload.rtsp_port}, channel {payload.channel}) already exists.",
            )

    if payload.group_id is not None:
        grp = db.query(CameraGroup).filter(CameraGroup.id == payload.group_id).first()
        if not grp:
            raise HTTPException(status_code=400, detail="Selected camera group does not exist.")

    main_default, sub_default = get_default_paths(payload.manufacturer, payload.channel)
    enc_creds = (
        encrypt_credentials(payload.username, payload.password)
        if (payload.username or payload.password)
        else ""
    )
    custom_cfg = (
        json.dumps({"custom_stream_url": payload.custom_stream_url})
        if payload.custom_stream_url
        else ""
    )

    cam = Camera(
        camera_name=payload.camera_name.strip(),
        ip_address=payload.ip_address.strip(),
        hostname=payload.hostname.strip(),
        manufacturer=payload.manufacturer.strip() or "Generic RTSP",
        model=payload.model.strip(),
        group_id=payload.group_id,
        location=payload.location.strip(),
        protocol=payload.protocol.upper(),
        rtsp_port=payload.rtsp_port,
        onvif_port=payload.onvif_port,
        http_port=payload.http_port,
        channel=payload.channel,
        encrypted_credentials=enc_creds,
        main_stream_path=payload.main_stream_path.strip() or main_default,
        sub_stream_path=payload.sub_stream_path.strip() or sub_default,
        custom_stream_configuration=custom_cfg,
        preferred_profile=payload.preferred_profile,
        transport=payload.transport.upper(),
        connection_timeout=payload.connection_timeout,
        auto_reconnect=payload.auto_reconnect,
        enabled=payload.enabled,
        resolution=payload.resolution,
        codec=payload.codec,
        fps=payload.fps,
        notes=payload.notes,
    )
    db.add(cam)
    db.commit()
    db.refresh(cam)

    # Register in MediaMTX if running (best-effort)
    try:
        await mediamtx_service.register_camera_path(cam, "main")
        await mediamtx_service.register_camera_path(cam, "sub")
    except Exception:
        pass

    await health_monitor.check_single_camera(cam.id)
    return _serialize_camera(cam)


@router.get("/{camera_id}", response_model=CameraOut)
def get_camera(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    return _serialize_camera(cam)


@router.put("/{camera_id}", response_model=CameraOut)
async def update_camera(camera_id: int, payload: CameraUpdate, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")

    if payload.ip_address is not None:
        ok, err = validate_camera_address(payload.ip_address)
        if not ok:
            raise HTTPException(status_code=400, detail=err)
        cam.ip_address = payload.ip_address.strip()

    normalize_url(payload, cam.ip_address)
    if payload.custom_stream_url is not None:
        u_ok, u_err = validate_stream_url(payload.custom_stream_url)
        if not u_ok:
            raise HTTPException(status_code=400, detail=u_err)
        cam.custom_stream_configuration = (
            json.dumps({"custom_stream_url": payload.custom_stream_url})
            if payload.custom_stream_url
            else ""
        )

    for field in (
        "camera_name",
        "hostname",
        "manufacturer",
        "model",
        "group_id",
        "location",
        "protocol",
        "rtsp_port",
        "onvif_port",
        "http_port",
        "channel",
        "main_stream_path",
        "sub_stream_path",
        "preferred_profile",
        "transport",
        "connection_timeout",
        "auto_reconnect",
        "enabled",
        "resolution",
        "codec",
        "fps",
        "notes",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(cam, field, val)

    if payload.clear_credentials:
        cam.encrypted_credentials = ""
    elif payload.username is not None or payload.password is not None:
        old_user = get_credential_username_hint(cam.encrypted_credentials)
        new_user = payload.username if payload.username is not None else old_user
        new_pass = payload.password if payload.password is not None else ""
        if new_pass == "" and payload.password is None and cam.encrypted_credentials:
            from app.core.security import decrypt_credentials
            _, new_pass = decrypt_credentials(cam.encrypted_credentials)
        cam.encrypted_credentials = encrypt_credentials(new_user, new_pass)

    db.commit()
    db.refresh(cam)

    try:
        await mediamtx_service.register_camera_path(cam, "main")
        await mediamtx_service.register_camera_path(cam, "sub")
    except Exception:
        pass

    return _serialize_camera(cam)


@router.delete("/{camera_id}")
async def delete_camera(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    await mediamtx_service.remove_camera_paths(camera_id)
    db.delete(cam)
    db.commit()
    return {"deleted": True, "id": camera_id}


@router.post("/{camera_id}/test", response_model=CameraTestResult)
async def test_existing_camera(camera_id: int, db: Session = Depends(get_db)):
    from app.core.security import decrypt_credentials

    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    u, p = decrypt_credentials(cam.encrypted_credentials)
    req = CameraTestRequest(
        ip_address=cam.ip_address,
        camera_name=cam.camera_name,
        manufacturer=cam.manufacturer,
        username=u,
        password=p,
        protocol=cam.protocol,
        rtsp_port=cam.rtsp_port,
        onvif_port=cam.onvif_port,
        http_port=cam.http_port,
        channel=cam.channel,
        main_stream_path=cam.main_stream_path,
        sub_stream_path=cam.sub_stream_path,
        transport=cam.transport,
        connection_timeout=cam.connection_timeout,
    )
    res = await run_camera_connection_test(req)
    health_monitor.set_status(cam.id, res.status, redact_text(res.message))
    return res


@router.post("/{camera_id}/reconnect")
async def reconnect_camera(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    await mediamtx_service.register_camera_path(cam, "main")
    await mediamtx_service.register_camera_path(cam, "sub")
    st = await health_monitor.check_single_camera(camera_id)
    return {"camera_id": camera_id, **st}


@router.post("/{camera_id}/enable", response_model=CameraOut)
def enable_camera(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    cam.enabled = True
    db.commit()
    db.refresh(cam)
    health_monitor.set_status(cam.id, "connecting", "Enabled — connecting...")
    return _serialize_camera(cam)


@router.post("/{camera_id}/disable", response_model=CameraOut)
async def disable_camera(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    await mediamtx_service.remove_camera_paths(camera_id)
    cam.enabled = False
    db.commit()
    db.refresh(cam)
    health_monitor.set_status(cam.id, "disabled", "Camera disabled")
    return _serialize_camera(cam)


@router.get("/{camera_id}/profiles")
def get_camera_profiles(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    return {
        "camera_id": cam.id,
        "profiles": [
            {"id": "main", "label": "Main Stream", "path": cam.main_stream_path, "resolution": cam.resolution or "Native"},
            {"id": "sub", "label": "Substream", "path": cam.sub_stream_path, "resolution": "Optimized"},
        ],
    }


@router.get("/{camera_id}/stream")
async def get_camera_stream(
    camera_id: int,
    request: Request,
    profile: str = Query(default="main"),
    db: Session = Depends(get_db),
):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    if not cam.enabled:
        raise HTTPException(409,"Camera disabled")
    prof = "sub" if profile == "sub" else "main"
    host = "127.0.0.1"
    registered = await mediamtx_service.register_camera_path(cam, prof)
    urls = mediamtx_service.build_client_stream_urls(cam.id, prof, host=host)
    if registered:
        from app.services.streaming_service.frames import browser_path, decode
        original=urls['path']
        if not await decode(mediamtx_service.find_ffmpeg(),original):
            if prof=='sub':
                return await get_camera_stream(camera_id,request,'main',db)
            raise HTTPException(503,'No video frames')
        output=await browser_path(original)
        for k in ('webrtc_url','hls_url','rtsp_gateway_url','path'):
            urls[k]=urls[k].replace(original,output)
    return {
        "camera_id": cam.id,
        "gateway_running": await mediamtx_service.is_running(),
        "registered": registered,
        **urls,
    }


@router.get("/{camera_id}/status")
def get_camera_status(camera_id: int, db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    return health_monitor.get_status(camera_id)


@router.post("/{camera_id}/stream/start")
async def start_camera_stream(camera_id: int, profile: str = "main", db: Session = Depends(get_db)):
    cam = db.query(Camera).filter(Camera.id == camera_id).first()
    if not cam:
        raise HTTPException(status_code=404, detail="Camera not found")
    ok = await mediamtx_service.register_camera_path(cam, profile)
    return {"started": ok, "camera_id": camera_id, "profile": profile}


@router.post("/{camera_id}/stream/stop")
async def stop_camera_stream(camera_id: int):
    await mediamtx_service.remove_camera_paths(camera_id)
    return {"stopped": True, "camera_id": camera_id}


@router.post("/import")
async def bulk_import_cameras(payload: BulkImportRequest, db: Session = Depends(get_db)):
    imported = 0
    skipped = 0
    errors: List[Dict[str, str]] = []
    for item in payload.cameras:
        ok, err = validate_camera_address(item.ip_address)
        if not ok:
            errors.append({"ip_address": item.ip_address, "error": err})
            continue
        existing = (
            db.query(Camera)
            .filter(
                Camera.ip_address == item.ip_address.strip(),
                Camera.rtsp_port == item.rtsp_port,
                Camera.channel == item.channel,
            )
            .first()
        )
        if existing:
            if payload.skip_duplicates:
                skipped += 1
                continue
        main_d, sub_d = get_default_paths(item.manufacturer, item.channel)
        enc = encrypt_credentials(item.username, item.password) if (item.username or item.password) else ""
        cam = Camera(
            camera_name=item.camera_name.strip() or f"Camera {item.ip_address.strip()}",
            ip_address=item.ip_address.strip(),
            manufacturer=item.manufacturer or "Generic RTSP",
            group_id=item.group_id,
            rtsp_port=item.rtsp_port,
            onvif_port=item.onvif_port,
            channel=item.channel,
            encrypted_credentials=enc,
            main_stream_path=item.main_stream_path or main_d,
            sub_stream_path=item.sub_stream_path or sub_d,
        )
        db.add(cam)
        imported += 1
    db.commit()
    return {"imported": imported, "skipped": skipped, "errors": errors}

@router.post("/import/preview")
async def spreadsheet(request: Request):
    from io import BytesIO, StringIO
    import csv, zipfile
    from openpyxl import load_workbook
    raw=await request.body()
    if len(raw)>2_000_000: raise HTTPException(413,"Maximum 2 MB")
    try:
        if raw.startswith(b"PK"):
            if sum(i.file_size for i in zipfile.ZipFile(BytesIO(raw)).infolist())>16000000: raise ValueError()
            book=load_workbook(BytesIO(raw),read_only=True,data_only=True)
            rows=book.active.iter_rows(max_col=2,values_only=True)
        else:
            rows=csv.reader(StringIO(raw.decode("utf-8-sig")))
        result=[]
        for i,row in enumerate(rows):
            if i>1000: raise ValueError()
            if not row or not row[0]: continue
            ip=str(row[0]).strip()
            if i==0 and ip.lower().replace('_',' ') in ('ip','ip address'): continue
            if not validate_camera_address(ip)[0]: raise ValueError()
            result.append(ip+', '+(str(row[1] or '') if len(row)>1 else '').replace(',',' ').replace(chr(10),' '))
        return result
    except Exception:
        raise HTTPException(422,"Expected up to 1000 rows of IP address, camera name")
