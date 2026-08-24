"""One place that turns a raw AI-provider exception into a useful HTTP error.

Routers used to inline their own string sniffing, and none of them covered the
most common real-world case: a missing or rejected API key. That surfaced to the
user as a 500 carrying a raw Google error blob ("400 INVALID_ARGUMENT. {'error':
{'code': 400, 'message': 'API key not valid...'}}") - unreadable, and it looked
like an app crash rather than a settings problem.
"""
from __future__ import annotations

from fastapi import HTTPException

_SETTINGS_HINT = "Vào Cài đặt > AI để kiểm tra lại API key."


def ai_http_error(exc: Exception, what: str = "gọi AI") -> HTTPException:
    """Map a provider exception to (status, human message).

    `what` names the failed operation, e.g. "tạo chủ đề".
    """
    err = str(exc)
    low = err.lower()

    if "no api key was provided" in low or "api key not valid" in low or "api_key_invalid" in low:
        return HTTPException(
            status_code=503,
            detail=f"Chưa có API key AI hợp lệ nên không thể {what}. {_SETTINGS_HINT}",
        )
    if "401" in err or "unauthenticated" in low or "permission_denied" in low or "403" in err:
        return HTTPException(
            status_code=503,
            detail=f"API key AI bị từ chối nên không thể {what}. {_SETTINGS_HINT}",
        )
    if "429" in err or "resource_exhausted" in low or "spending cap" in low or "quota" in low:
        return HTTPException(
            status_code=429,
            detail=f"Hết quota AI nên không thể {what}. Kiểm tra hạn mức của nhà cung cấp.",
        )
    if "503" in err or "unavailable" in low or "high demand" in low or "overloaded" in low:
        return HTTPException(
            status_code=503,
            detail=f"AI đang quá tải nên không thể {what}. Thử lại sau ít phút.",
        )
    if "timeout" in low or "timed out" in low or "deadline" in low:
        return HTTPException(
            status_code=504,
            detail=f"AI phản hồi quá chậm nên không thể {what}. Thử lại sau.",
        )
    if "location is not supported" in low or "failed_precondition" in low:
        return HTTPException(
            status_code=503,
            detail=(
                f"Nhà cung cấp AI chặn khu vực này nên không thể {what}. "
                "Đổi sang provider khác trong Cài đặt > AI."
            ),
        )
    # Genuinely unexpected: keep 500 but trim the blob so the UI stays readable.
    return HTTPException(status_code=500, detail=f"Lỗi khi {what}: {err[:200]}")
