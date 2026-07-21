"""ChromaDB compatibility helpers for renamed NOVIVO GENESIS collections."""

import logging

logger = logging.getLogger(__name__)


def _copy_legacy_collection(legacy_collection, target_collection, *, batch_size: int = 500) -> bool:
    total = legacy_collection.count()
    if total <= 0:
        return False

    for offset in range(0, total, batch_size):
        batch = legacy_collection.get(
            limit=batch_size,
            offset=offset,
            include=["documents", "metadatas", "embeddings"],
        )
        ids = batch.get("ids") or []
        if not ids:
            continue

        payload = {"ids": ids}
        for key in ("documents", "metadatas", "embeddings"):
            values = batch.get(key)
            if values is not None:
                payload[key] = values
        target_collection.add(**payload)

    return True


def get_collection_with_legacy_fallback(client, *, name: str, legacy_name: str | None = None, **kwargs):
    """Return the renamed collection while preserving existing legacy data.

    If a legacy collection exists and the renamed collection is empty, copy legacy
    documents into the renamed collection. If copying fails for any reason, fall
    back to the legacy collection so existing data stays available.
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
        if legacy_collection.count() <= 0:
            return collection
        try:
            if _copy_legacy_collection(legacy_collection, collection):
                logger.info(
                    "Migrated legacy ChromaDB collection '%s' into NOVIVO GENESIS collection '%s'",
                    legacy_name,
                    name,
                )
                return collection
        except Exception as exc:
            logger.warning(
                "Could not migrate legacy ChromaDB collection '%s' into '%s': %s; using legacy collection",
                legacy_name,
                name,
                exc,
            )
            return legacy_collection
    except Exception:
        pass

    return collection
