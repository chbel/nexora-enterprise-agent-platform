"""Conversation thread endpoints."""
from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from backend.core.database import AsyncSessionLocal
from backend.core.models import Message, Thread

router = APIRouter()


@router.get("", summary="List conversation threads, most recent first")
async def list_threads(user_id: str | None = None, limit: int = 50):
    query = select(Thread).order_by(Thread.updated_at.desc()).limit(limit)
    if user_id:
        query = query.where(Thread.user_id == user_id)
    async with AsyncSessionLocal() as session:
        threads = (await session.execute(query)).scalars().all()
    return [
        {"id": t.id, "title": t.title, "created_at": t.created_at, "updated_at": t.updated_at}
        for t in threads
    ]


@router.get("/{thread_id}/messages", summary="Messages of a thread in order")
async def get_messages(thread_id: str):
    async with AsyncSessionLocal() as session:
        rows = (
            await session.execute(
                select(Message).where(Message.thread_id == thread_id).order_by(Message.created_at)
            )
        ).scalars().all()
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "citations": m.citations or [],
            "confidence": m.confidence,
            "created_at": m.created_at,
        }
        for m in rows
    ]


@router.delete("/{thread_id}", status_code=204, summary="Delete a thread and its messages")
async def delete_thread(thread_id: str):
    async with AsyncSessionLocal() as session:
        thread = await session.get(Thread, thread_id)
        if thread is None:
            raise HTTPException(status_code=404, detail="Thread not found")
        await session.delete(thread)
        await session.commit()
