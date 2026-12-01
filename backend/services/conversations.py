"""Conversation persistence and a single entry point for running one agent turn."""
import logging
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone

from sqlalchemy import select

from backend.agents.state import AgentState
from backend.core.database import AsyncSessionLocal
from backend.core.models import Message, Thread

logger = logging.getLogger(__name__)

HISTORY_TURNS = 6  # previous messages given to the agent as context


async def get_history(thread_id: str, limit: int = HISTORY_TURNS) -> str:
    """Return the last `limit` messages of a thread as plain text."""
    async with AsyncSessionLocal() as session:
        rows = (
            await session.execute(
                select(Message)
                .where(Message.thread_id == thread_id)
                .order_by(Message.created_at.desc())
                .limit(limit)
            )
        ).scalars().all()
    lines = [f"{m.role.capitalize()}: {m.content[:1500]}" for m in reversed(rows)]
    return "\n".join(lines)


async def save_exchange(
    thread_id: str,
    user_id: str,
    question: str,
    answer: str,
    citations: list[dict],
    confidence: float | None,
) -> str:
    """Store the user question and the assistant answer; create the thread if needed."""
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as session:
        thread = await session.get(Thread, thread_id)
        if thread is None:
            title = " ".join(question.split())[:80] or "New conversation"
            thread = Thread(id=thread_id, user_id=user_id, title=title, created_at=now)
            session.add(thread)
        thread.updated_at = now
        session.add(Message(thread_id=thread_id, role="user", content=question, created_at=now))
        answer_msg = Message(
            thread_id=thread_id,
            role="assistant",
            content=answer,
            citations=citations,
            confidence=confidence,
            created_at=datetime.now(timezone.utc),
        )
        session.add(answer_msg)
        await session.commit()
        return answer_msg.id


def friendly_error(exc: Exception) -> str:
    """Turn provider errors into a message an end user can act on."""
    text = str(exc)
    if "free-models-per-day" in text:
        return ("The free AI model's daily request limit has been reached. "
                "It resets at midnight UTC, or add credits on OpenRouter to raise the limit.")
    if "429" in text:
        return "The AI model is busy right now (rate limited). Please try again in a minute."
    if "401" in text:
        return "The AI provider rejected the API key. Check the key in the .env file."
    return f"Something went wrong while answering: {text[:300]}"


def summarize_update(node: str, output: dict) -> dict:
    """Pick the fields of a node's output that describe what that node did."""
    if node == "memory_retrieval":
        return {"sources": output.get("citations", [])}
    if node == "planner":
        return {"plan": output.get("plan", [])}
    if node == "executor":
        tools = [t.get("tool") for t in output.get("tool_results", []) if t.get("tool")]
        return {"tools": list(dict.fromkeys(tools))}
    if node == "critic":
        return {
            "confidence": output.get("confidence_score", 0.0),
            "critique": output.get("critique", ""),
            "needs_revision": output.get("needs_revision", False),
        }
    return {"error": output.get("error")}


async def run_agent_turn(
    graph,
    thread_id: str,
    task: str,
    user_id: str = "anonymous",
    on_update: Callable[[str, dict], Awaitable[None]] | None = None,
) -> dict:
    """Run the agent graph for one user message, persist it, and return the result."""
    history = await get_history(thread_id)
    initial_state = AgentState(
        task=task, task_id=str(uuid.uuid4()), user_id=user_id, history=history
    )
    config = {"configurable": {"thread_id": thread_id}}

    final: dict = {}
    async for chunk in graph.astream(initial_state.model_dump(), config=config, stream_mode="updates"):
        for node, output in chunk.items():
            if not isinstance(output, dict):
                continue
            final.update(output)
            if on_update:
                await on_update(node, summarize_update(node, output))

    answer = final.get("final_answer") or "I could not produce an answer for this request."
    citations = final.get("citations", [])
    confidence = final.get("confidence_score")
    message_id = await save_exchange(thread_id, user_id, task, answer, citations, confidence)
    return {
        "thread_id": thread_id,
        "message_id": message_id,
        "answer": answer,
        "citations": citations,
        "confidence": confidence or 0.0,
        "tool_results": final.get("tool_results", []),
    }
