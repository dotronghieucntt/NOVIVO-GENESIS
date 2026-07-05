"""
OpusMax discovery script — dò base URL + list model thật.

Chạy:
    cd backend && PYTHONIOENCODING=utf-8 ./venv/Scripts/python list_anthropic_models.py

OpusMax tự phát hiện format theo header:
  - x-api-key + anthropic-version  -> format Anthropic (dùng được SDK Anthropic)
  - còn lại                        -> format OpenAI

Script thử các base URL ứng viên, gọi GET /v1/models với cả 2 kiểu header
(Anthropic SDK + raw httpx), in ra base URL nào hoạt động + danh sách model.
"""

import os

OPUSMAX_KEY = os.getenv("ANTHROPIC_API_KEY", "")  # load từ .env — KHÔNG hardcode key thật

CANDIDATE_BASES = [
    "https://opusmax.shop",
    "https://api.opusmax.shop",
    "https://www.opusmax.shop",
    "https://relay.opusmax.shop",
    "https://gateway.opusmax.shop",
]

ANTHROPIC_VERSION = "2023-06-01"


def try_httpx(base: str) -> dict:
    """Gọi raw GET {base}/v1/models với header Anthropic."""
    import httpx
    url = base.rstrip("/") + "/v1/models"
    headers = {
        "x-api-key": OPUSMAX_KEY,
        "anthropic-version": ANTHROPIC_VERSION,
        "content-type": "application/json",
    }
    try:
        r = httpx.get(url, headers=headers, timeout=20)
        return {"status": r.status_code, "body": r.text[:1500]}
    except Exception as e:
        return {"status": None, "body": f"ERR: {e}"}


def try_sdk(base: str) -> dict:
    """Gọi SDK Anthropic với base_url override."""
    try:
        import anthropic
        client = anthropic.Anthropic(api_key=OPUSMAX_KEY, base_url=base)
        models = client.models.list()
        ids = []
        for m in models:
            mid = getattr(m, "id", None) or getattr(m, "name", None) or str(m)
            ids.append(mid)
        return {"status": 200, "models": ids}
    except Exception as e:
        return {"status": None, "models": [], "error": str(e)[:400]}


def main():
    print("=" * 70)
    print("OpusMax discovery — dò base URL + list model")
    print("key (demo):", OPUSMAX_KEY[:10] + "..." + OPUSMAX_KEY[-4:])
    print("=" * 70)

    found_any = False
    for base in CANDIDATE_BASES:
        print(f"\n--- {base} ---")
        # 1) raw httpx (header Anthropic)
        h = try_httpx(base)
        print(f"  httpx GET /v1/models (anthropic headers) -> status={h['status']}")
        if h["status"] == 200:
            print("  body:", h["body"][:600])
            found_any = True
        elif h["status"]:
            print("  body:", h["body"][:300])

        # 2) SDK Anthropic
        s = try_sdk(base)
        print(f"  SDK anthropic.models.list() -> status={s['status']}")
        if s.get("models"):
            print("  MODELS:")
            for mid in s["models"]:
                print("    -", mid)
            found_any = True
        elif s.get("error"):
            print("  error:", s["error"])

    if not found_any:
        print("\n!! Không base URL nào trong danh sách hoạt động.")
        print("   Kiểm tra lại tài liệu OpusMax hoặc network.")


if __name__ == "__main__":
    main()
