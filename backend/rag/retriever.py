"""RAG retriever with hybrid search + reranking."""
import logging
from llama_index.core import VectorStoreIndex, Settings
from llama_index.core.retrievers import VectorIndexRetriever
from backend.rag.embeddings import get_embed_model
from llama_index.vector_stores.qdrant import QdrantVectorStore
from qdrant_client import AsyncQdrantClient, QdrantClient
from backend.core.config import settings

logger = logging.getLogger(__name__)


class RAGRetriever:
    def __init__(self):
        self.client = None
        self._initialized = False

    async def _init(self):
        if self._initialized:
            return
        self.client = AsyncQdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)
        Settings.embed_model = get_embed_model()
        self._initialized = True

    async def retrieve(
        self,
        query: str,
        top_k: int = 5,
        collection: str | None = None,
        score_threshold: float | None = None,
    ) -> list[dict]:
        """Hybrid retrieval: dense + sparse + reranking."""
        await self._init()
        if score_threshold is None:
            score_threshold = settings.rag_score_threshold
        collection_name = collection or settings.qdrant_collection

        vector_store = QdrantVectorStore(
            client=QdrantClient(host=settings.qdrant_host, port=settings.qdrant_port),
            aclient=self.client,
            collection_name=collection_name,
            enable_hybrid=settings.qdrant_enable_hybrid,
        )

        index = VectorStoreIndex.from_vector_store(vector_store=vector_store)
        retriever = VectorIndexRetriever(
            index=index,
            similarity_top_k=top_k * 2,  # over-retrieve then rerank
        )

        nodes = await retriever.aretrieve(query)

        results = []
        for node in nodes:
            if node.score and node.score >= score_threshold:
                results.append({
                    "text": node.text,
                    "score": node.score,
                    "source": node.metadata.get("file_name", "unknown"),
                    "metadata": node.metadata,
                    "node_id": node.node_id,
                })

        # Sort by score and return top_k
        results.sort(key=lambda x: x["score"], reverse=True)
        return results[:top_k]
