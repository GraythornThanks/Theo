from __future__ import annotations

import base64
import binascii
import hashlib
import re
from pathlib import Path
from tempfile import NamedTemporaryFile

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from sqlmodel import Session

from ..config import Settings
from ..deps import get_optional_auth, get_session, get_settings, require_auth
from ..services import AuthContext
from .invite import menu_recipes, shared_event

router = APIRouter(prefix="/api/media", tags=["media"])

_SAFE_FILENAME_RE = re.compile(r"^([0-9a-f]{64})\.(jpg|png|webp)$")
_DATA_URL_RE = re.compile(r"^data:image/(?:jpeg|jpg|png|webp);base64,(.+)$", re.IGNORECASE | re.DOTALL)

_EXT_TO_MEDIA_TYPE = {
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}


def _detect_image_ext(raw: bytes) -> str | None:
    if len(raw) >= 3 and raw[:3] == b"\xff\xd8\xff":
        return "jpg"
    if len(raw) >= 8 and raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "webp"
    return None


def store_image(raw: bytes, ext: str, settings: Settings) -> str:
    filename = f"{hashlib.sha256(raw).hexdigest()}.{ext}"
    target = settings.resolved_media_dir / filename
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
            tmp.write(raw)
        Path(tmp.name).replace(target)
    return filename


def store_note_image(image: str, settings: Settings) -> str:
    if image.startswith("/api/media/"):
        return image
    try:
        raw = base64.b64decode(image.split(",", 1)[1], validate=True)
    except (binascii.Error, IndexError):
        raise HTTPException(422, "图片数据无效") from None
    ext = _detect_image_ext(raw)
    if not ext or len(raw) > settings.max_media_bytes:
        raise HTTPException(422, "无法保存这张图片")
    return "/api/media/" + store_image(raw, ext, settings)


@router.post("")
async def upload_media(
    request: Request,
    _auth: AuthContext = Depends(require_auth),
    settings: Settings = Depends(get_settings),
) -> JSONResponse:
    content_type = (request.headers.get("content-type") or "").lower()
    raw: bytes = b""

    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file")
        if upload is None or not hasattr(upload, "read"):
            return JSONResponse(status_code=400, content={"ok": False, "message": "缺少上传文件字段 file"})
        raw = await upload.read()
    else:
        try:
            body = await request.json()
        except Exception:
            return JSONResponse(status_code=400, content={"ok": False, "message": "无效的请求格式"})
        data_url = str((body or {}).get("dataUrl") or "").strip()
        match = _DATA_URL_RE.match(data_url)
        if not match:
            return JSONResponse(status_code=400, content={"ok": False, "message": "仅支持 JPEG、PNG 或 WebP 图片格式"})
        try:
            raw = base64.b64decode(match.group(1), validate=True)
        except (binascii.Error, ValueError):
            return JSONResponse(status_code=400, content={"ok": False, "message": "图片 Base64 数据无效"})

    if not raw:
        return JSONResponse(status_code=400, content={"ok": False, "message": "上传的图片为空"})
    if len(raw) > settings.max_media_bytes:
        return JSONResponse(status_code=413, content={"ok": False, "message": "图片体积超过 5MB 上限"})

    ext = _detect_image_ext(raw)
    if not ext:
        return JSONResponse(status_code=400, content={"ok": False, "message": "仅支持 JPEG、PNG 或 WebP 图片格式"})

    filename = store_image(raw, ext, settings)
    return JSONResponse(
        status_code=200,
        content={
            "ok": True,
            "filename": filename,
            "url": f"/api/media/{filename}",
            "sizeBytes": len(raw),
            "sha256": filename.split(".")[0],
        },
    )


@router.get("/{filename}")
def get_media(
    filename: str,
    eventId: str = "",
    invite_token: str = Header(default="", alias="X-Invite-Token"),
    auth: AuthContext | None = Depends(get_optional_auth),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
):
    if not auth:
        shared_event(session, eventId, invite_token)
        if not menu_recipes(session, cover_image=f"/api/media/{filename}"):
            raise HTTPException(404, "图片不存在")
    match = _SAFE_FILENAME_RE.fullmatch(filename)
    if not match:
        return JSONResponse(status_code=404, content={"ok": False, "message": "图片不存在"})

    ext = match.group(2)
    target = (settings.resolved_media_dir / filename).resolve()
    if target.parent != settings.resolved_media_dir or not target.is_file():
        return JSONResponse(status_code=404, content={"ok": False, "message": "图片不存在"})

    return FileResponse(
        path=target,
        media_type=_EXT_TO_MEDIA_TYPE[ext],
    )
