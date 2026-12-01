"""
Agent REST routes — synchronous invoke and thread management.
WebSocket streaming is in backend/main.py directly.
"""
import uuid
import logging
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel
from backend.services.conversations import run_agent_turn

logger = logging.getLogger(__name__)
router = APIRouter()


class AgentInvokeRequest(BaseModel):
    task: str
    user_id: str = "anonymous"
    thread_id: str | None = None
    metadata: dict = {}


class AgentInvokeResponse(BaseModel):
    thread_id: str
    answer: str
    confidence: float
    citations: list[dict]
    tool_results: list[dict]


@router.post("/invoke", response_model=AgentInvokeResponse, summary="Synchronous agent invocation")
async def invoke_agent(request: AgentInvokeRequest, http_request: Request):
    """Invoke the multi-agent pipeline synchronously.
    For real-time streaming, use WebSocket /ws/agent/{thread_id}.
    """
    thread_id = request.thread_id or str(uuid.uuid4())
    graph = http_request.app.state.agent_graph
    try:
        result = await run_agent_turn(graph, thread_id, request.task, request.user_id)
    except Exception as e:
        logger.error(f"Agent invoke failed: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))
    return AgentInvokeResponse(
        thread_id=thread_id,
        answer=result["answer"],
        confidence=result["confidence"],
        citations=result["citations"],
        tool_results=result["tool_results"],
    )


