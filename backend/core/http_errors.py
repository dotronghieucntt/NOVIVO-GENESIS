"""Turn a service-layer ValueError into the right HTTP status.

Routers widely used `except ValueError as e: raise HTTPException(404, str(e))`,
but the service layer raises ValueError for two unrelated situations:

  * the row does not exist                     -> 404 is right
  * the caller sent a value the model rejects  -> 404 is a lie

The second case produced answers like `404: 'xyz' is not a valid TechniqueTang`,
so editing a technique with a bad dropdown value told the user the technique did
not exist. Classify on the message the service already wrote, the same way the
global ValueError handler in main.py does.
"""
from fastapi import HTTPException

_NOT_FOUND_HINTS = (
    "not found",
    "không tìm thấy",
    "khong tim thay",
    "does not exist",
    "chưa có",
)


def from_value_error(exc: Exception) -> HTTPException:
    msg = str(exc)
    low = msg.lower()
    if any(h in low for h in _NOT_FOUND_HINTS):
        return HTTPException(status_code=404, detail=msg)
    return HTTPException(status_code=422, detail=msg)
