"""Knowledge-base document endpoints: upload, list, delete."""
import logging
import os
import shutil
import tempfile
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, UploadFile
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import FieldCondition, Filter, FilterSelector, MatchValue
from sqlalchemy import select

from backend.core.config import settings
from backend.core.database import AsyncSessionLocal
from backend.core.models import Document
from backend.rag.ingestion import ingest_documents

logger = logging.getLogger(__name__)
router = APIRouter()

ALLOWED_EXTENSIONS = (".pdf", ".txt", ".md", ".docx")
MAX_UPLOAD_BYTES = 20 * 1024 * 1024
# Payload key that links stored chunks to a Document row
DOCUMENT_KEY = "kb_document_id"


def _serialize(d: Document) -> dict:
    return {
        "id": d.id,
        "filename": d.filename,
        "collection": d.collection,
        "status": d.status,
        "chunks": d.chunks,
        "error": d.error,
        "created_at": d.created_at,
    }


async def _ingest_and_track(document_id: str, tmp_path: str, filename: str, collection: str):
    """Background job: ingest the file and record the outcome on the Document row."""
    status, chunks, error = "ready", 0, None
    try:
        result = await ingest_documents(
            tmp_path, collection, metadata={"file_name": filename, DOCUMENT_KEY: document_id}
        )
        chunks = result.get("chunks_created", 0)
        if chunks == 0:
            status, error = "failed", "No text could be extracted from this file."
    except Exception as e:  # noqa: BLE001 - surface any ingestion failure to the user
        logger.exception("Ingestion failed for %s", filename)
        status, error = "failed", str(e)[:500]
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass

    async with AsyncSessionLocal() as session:
        doc = await session.get(Document, document_id)
        if doc:
            doc.status, doc.chunks, doc.error = status, chunks, error
            await session.commit()


@router.post("/ingest", status_code=202, summary="Upload a document into the knowledge base")
async def ingest_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    collection: str | None = None,
):
    filename = Path(file.filename or "").name
    if not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise HTTPException(
            status_code=400, detail=f"Unsupported file type. Allowed: {', '.join(ALLOWED_EXTENSIONS)}"
        )

    with tempfile.NamedTemporaryFile(delete=False, suffix=Path(filename).suffix) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = tmp.name
    if os.path.getsize(tmp_path) > MAX_UPLOAD_BYTES:
        os.remove(tmp_path)
        raise HTTPException(status_code=413, detail="File too large (max 20 MB)")

    collection = collection or settings.qdrant_collection
    async with AsyncSessionLocal() as session:
        doc = Document(filename=filename, collection=collection, status="processing")
        session.add(doc)
        await session.commit()
        result = _serialize(doc)

    background_tasks.add_task(_ingest_and_track, doc.id, tmp_path, filename, collection)
    return result


@router.get("", summary="List knowledge-base documents")
async def list_documents():
    async with AsyncSessionLocal() as session:
        docs = (await session.execute(select(Document).order_by(Document.created_at.desc()))).scalars().all()
    return [_serialize(d) for d in docs]


@router.delete("/{document_id}", status_code=204, summary="Delete a document and its chunks")
async def delete_document(document_id: str):
    async with AsyncSessionLocal() as session:
        doc = await session.get(Document, document_id)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found")
        client = AsyncQdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)
        try:
            if await client.collection_exists(doc.collection):
                await client.delete(
                    collection_name=doc.collection,
                    points_selector=FilterSelector(
                        filter=Filter(
                            must=[FieldCondition(key=DOCUMENT_KEY, match=MatchValue(value=document_id))]
                        )
                    ),
                )
        finally:
            await client.close()
        await session.delete(doc)
        await session.commit()
