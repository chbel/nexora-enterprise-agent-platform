"""Embedding model factory: selects the embedding provider from settings."""
from llama_index.core.base.embeddings.base import BaseEmbedding

from backend.core.config import settings


def get_embed_model() -> BaseEmbedding:
    """Return the embedding model for the configured provider (EMBEDDING_PROVIDER)."""
    provider = settings.embedding_provider.lower()

    if provider == "openrouter":
        from llama_index.embeddings.openai_like import OpenAILikeEmbedding

        return OpenAILikeEmbedding(
            model_name=settings.openrouter_embedding_model,
            api_key=settings.openrouter_api_key,
            api_base=settings.openrouter_base_url,
        )

    if provider == "openai":
        from llama_index.embeddings.openai import OpenAIEmbedding

        return OpenAIEmbedding(
            model="text-embedding-3-large",
            api_key=settings.openai_api_key,
            dimensions=3072,
        )

    raise ValueError(
        f"Unsupported EMBEDDING_PROVIDER: {settings.embedding_provider!r} (use 'openai' or 'openrouter')"
    )
