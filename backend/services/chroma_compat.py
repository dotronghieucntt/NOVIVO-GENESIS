"""ChromaDB compatibility helpers for renamed NOVIVO GENESIS collections."""

import logging

logger = logging.getLogger(__name__)


def get_collection_with_legacy_fallback(client, *, name: str, legacy_name: str | None = None, **kwargs):
    """Return the renamed collection, or the legacy collection when it has existing data.

    The project was renamed to NOVIVO GENESIS in 2026. To avoid losing access to
    existing ChromaDB data, services ask for the new collection name while this
    helper falls back to the old collection if it already contains documents and
    the new collection is still empty.
    """
    collection = client.get_or_create_collection(name=name, **kwargs)
    if not legacy_name or legacy_name == name:
        return collection

    try:
        if collection.count() > 0:
            return collection
    except Exception:
        return collection

    try:
        legacy_collection = client.get_collection(
            name=legacy_name,
            embedding_function=kwargs.get("embedding_function"),
        )
        if legacy_collection.count() > 0:
            logger.info(
                "Using legacy ChromaDB collection '%s' for NOVIVO GENESIS collection '%s'",
                legacy_name,
                name,
            )
            return legacy_collection
    except Exception:
        pass

    return collection
