"""Application configuration using Pydantic Settings."""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # App
    app_name: str = "Enterprise Agentic AI Platform"
    environment: str = "development"
    log_level: str = "INFO"
    max_agent_iterations: int = 10
    # Maximum executor passes per question (1 = no critic-driven retries)
    max_revisions: int = 3

    # LLM
    # "anthropic" (default) or "openrouter" (OpenAI-compatible, offers free models)
    llm_provider: str = "anthropic"
    anthropic_api_key: str = ""
    openrouter_api_key: str = ""
    openrouter_model: str = "nvidia/nemotron-3.5-super-vl:free"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    # Embeddings for RAG: "openai" (default) or "openrouter" (free models available)
    embedding_provider: str = "openai"
    openrouter_embedding_model: str = "nvidia/nemotron-3.5-embed-1b:free"
    openai_api_key: str = ""
    primary_model: str = "claude-sonnet-4-5"
    fallback_model: str = "gpt-4o"

    # Observability
    langsmith_api_key: str = ""
    langsmith_project: str = "enterprise-agentic-ai"
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_host: str = "https://cloud.langfuse.com"

    # Database
    database_url: str
    redis_url: str = "redis://localhost:6379/0"

    # Qdrant
    qdrant_host: str = "localhost"
    qdrant_port: int = 6333
    qdrant_collection: str = "enterprise_knowledge"
    # Hybrid (dense + sparse) search requires the optional `fastembed` package
    qdrant_enable_hybrid: bool = False
    # Minimum similarity for retrieved chunks (depends on the embedding model)
    rag_score_threshold: float = 0.7

    # Auth
    secret_key: str
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    # MCP Servers
    postgres_mcp_port: int = 8001
    document_mcp_port: int = 8002
    notification_mcp_port: int = 8003
    postgres_mcp_host: str = "localhost"
    document_mcp_host: str = "localhost"
    notification_mcp_host: str = "localhost"

    # External integrations
    github_token: str = ""
    notion_token: str = ""
    slack_bot_token: str = ""
    exa_api_key: str = ""

    # AWS
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    aws_region: str = "ap-south-1"
    s3_bucket: str = "enterprise-ai-docs"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
