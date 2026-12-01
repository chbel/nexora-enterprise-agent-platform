"""Chat model factory: selects the LLM provider from settings."""
from langchain_core.language_models import BaseChatModel

from backend.core.config import settings


def get_chat_model() -> BaseChatModel:
    """Return the chat model for the configured provider (LLM_PROVIDER)."""
    provider = settings.llm_provider.lower()

    if provider == "openrouter":
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(
            model=settings.openrouter_model,
            api_key=settings.openrouter_api_key,
            base_url=settings.openrouter_base_url,
            temperature=0,
            max_tokens=4096,
        )

    if provider == "anthropic":
        from langchain_anthropic import ChatAnthropic

        return ChatAnthropic(
            model=settings.primary_model,
            api_key=settings.anthropic_api_key,
            temperature=0,
            max_tokens=4096,
        )

    raise ValueError(f"Unsupported LLM_PROVIDER: {settings.llm_provider!r} (use 'anthropic' or 'openrouter')")
