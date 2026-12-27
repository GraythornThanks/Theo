"""A note version identifies a client edit, including retries of offline writes."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlmodel import Session

from ..config import Settings
from ..deps import get_session, get_settings, require_auth
from ..models import Note
from ..schemas.note import NoteMutation, NotePayload
from ..services import AuthContext, normalize_string_list, serialize_note
from .media import store_note_image

router = APIRouter(prefix="/api/notes", tags=["notes"])


def save_note(session: Session, settings: Settings, user_id: str, body: NotePayload) -> Note:
    note = session.get(Note, (user_id, body.id)) or Note(user_id=user_id, id=body.id)
    note.text = body.text
    note.images = [store_note_image(image, settings) for image in body.images]
    note.tags = normalize_string_list(body.tags)
    note.pinned = body.pinned
    note.item = body.item.model_dump(mode="json") if body.item else None
    note.created_at = body.createdAt.isoformat()
    note.updated_at = body.updatedAt.isoformat()
    note.version = body.version
    session.add(note)
    return note


def check_version(note: Note | None, body: NoteMutation):
    expected = body.ifCurrent.version if body.ifCurrent else None
    if (note.version if note else None) != expected:
        raise HTTPException(409, detail={
            "code": "EDIT_CONFLICT", "message": "这条随手记已有变化，请选择保留的版本",
            "current": serialize_note(note) if note else None,
        })


@router.put("/{note_id}")
def put_note(
    note_id: str, body: NotePayload, auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session), settings: Settings = Depends(get_settings),
):
    if note_id != body.id:
        raise HTTPException(422, "随手记 ID 不一致")
    session.execute(text("BEGIN IMMEDIATE"))
    current = session.get(Note, (auth.user_id, note_id))
    if current and current.version == body.version:
        return {"ok": True, "note": serialize_note(current)}
    check_version(current, body)
    note = save_note(session, settings, auth.user_id, body)
    session.commit()
    return {"ok": True, "note": serialize_note(note)}


@router.delete("/{note_id}")
def delete_note(
    note_id: str, body: NoteMutation, auth: AuthContext = Depends(require_auth),
    session: Session = Depends(get_session),
):
    session.execute(text("BEGIN IMMEDIATE"))
    current = session.get(Note, (auth.user_id, note_id))
    if current:
        check_version(current, body)
        session.delete(current)
        session.commit()
    return {"ok": True}
