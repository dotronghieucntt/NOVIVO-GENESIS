"""
ChromaDB Embedding Function adapter.
Uses Google Generative AI embeddings (Gemini) via chromadb.utils.embedding_functions.
Falls back to default if unavailable.
"""
import logging
from config import settings

logger = logging.getLogger(__name__)

_ef = None
_initialized = False
_client = None


def get_chroma_client():
    """
    Shared ChromaDB PersistentClient (one process-wide instance).
    Disables anonymized telemetry — posthog's `capture()` signature mismatch with
    the pinned chromadb version otherwise spams every collection call with
    "Failed to send telemetry event" errors in the logs.
    """
    global _client
    if _client is None:
        import chromadb
        from chromadb.config import Settings as ChromaSettings
        _client = chromadb.PersistentClient(
            path=settings.CHROMA_PERSIST_DIR,
            settings=ChromaSettings(anonymized_telemetry=False),
        )
    return _client


def _get_effective_gemini_key() -> str:
    """Đọc Gemini API key từ DB trước, fallback .env."""
    try:
        from database import SessionLocal
        from models.setting import SystemSetting
        db = SessionLocal()
        try:
            row = db.query(SystemSetting).filter(SystemSetting.key == "gemini_api_key").first()
            if row and row.value:
                return row.value
        finally:
            db.close()
    except Exception:
        pass
    return settings.GEMINI_API_KEY


def reset_embedding_function():
    """Reset cached embedding function — gọi sau khi Gemini key thay đổi."""
    global _ef, _initialized
    _ef = None
    _initialized = False


def get_embedding_function():
    """
    Get embedding function for ChromaDB.
    Uses ChromaDB default (SentenceTransformers / all-MiniLM-L6-v2) — no external API required.
    """
    global _ef, _initialized
    
    if _initialized:
        return _ef
    
    try:
        from chromadb.utils.embedding_functions import DefaultEmbeddingFunction
        _ef = DefaultEmbeddingFunction()
        logger.info("[ChromaDB] Using DefaultEmbeddingFunction (all-MiniLM-L6-v2, local)")
    except Exception as e:
        logger.warning(f"[ChromaDB] DefaultEmbeddingFunction unavailable: {e}")
        _ef = None
    
    _initialized = True
    return _ef
