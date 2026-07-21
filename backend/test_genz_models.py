"""
Test script — liệt kê model mà Genz proxy (gwai.cloud) hỗ trợ.

Chạy:
    venv\\Scripts\\python.exe test_genz_models.py
    venv\\Scripts\\python.exe test_genz_models.py --key sk-ant-...     # key khác
    venv\\Scripts\\python.exe test_genz_models.py --mode max           # test model max
    venv\\Scripts\\python.exe test_genz_models.py --ping               # ping từng model

Genz chặn User-Agent mặc định của Anthropic SDK → phải override UA.
"""
import argparse
import sys

# Windows console mặc định cp1252 → lỗi in chữ Việt. Ép stdout UTF-8.
try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

import anthropic

KEY = "sk-ant-api03-jXlUfiPMkStx09hBpiH9ePqVjdS4PNljs0BMQe2U8WfQTVBSClShkYodadksmM0XYIlJ2vdJTzakYewwERtnpQ"
BASE_URL = "https://1gw.gwai.cloud"
HEADERS = {"User-Agent": "NOVIVO GENESIS/1.0"}


def build_client(key: str) -> anthropic.Anthropic:
    return anthropic.Anthropic(api_key=key, base_url=BASE_URL, max_retries=0, timeout=30,
                               default_headers=HEADERS)


def list_models(client: anthropic.Anthropic):
    print(f"\n=== GET {BASE_URL}/v1/models ===")
    try:
        page = client.models.list()
        models = []
        for m in page:
            mid = getattr(m, "id", None) or getattr(m, "name", None) or str(m)
            models.append({
                "id": mid,
                "display_name": getattr(m, "display_name", None) or mid,
                "created_at": str(getattr(m, "created_at", "") or ""),
            })
        print(f"Proxy trả về {len(models)} model:")
        for m in models:
            print(f"  - {m['id']:35} {m['display_name']}")
        return [m["id"] for m in models]
    except Exception as e:
        print(f"Không lấy được /v1/models: {type(e).__name__}: {str(e)[:200]}")
        return []


def ping_models(client: anthropic.Anthropic, mode: str):
    # Theo docx Genz — default/max khác model ID (sonnet max = 4-7)
    models = {
        "default": ["claude-haiku-4-5", "claude-sonnet-4-6", "claude-opus-4-7"],
        "max":     ["claude-haiku-4-5-max", "claude-sonnet-4-7-max", "claude-opus-4-7-max"],
    }.get(mode, [])
    print(f"\n=== Ping từng model (mode={mode}) ===")
    for m in models:
        try:
            r = client.messages.create(model=m, max_tokens=8, messages=[{"role": "user", "content": "ping"}])
            txt = ""
            for b in r.content:
                if getattr(b, "type", None) == "text" and getattr(b, "text", None):
                    txt = b.text
                    break
            print(f"  [SỐNG]   {m:32} -> {txt[:30]!r}")
        except anthropic.AuthenticationError as e:
            print(f"  [401]    {m:32} -> {str(e)[:80]}")
        except Exception as e:
            status = getattr(e, "status_code", "?")
            print(f"  [{status}]    {m:32} -> {str(e)[:100]}")


def ping_all_listed(client: anthropic.Anthropic, listed_ids: list):
    """Ping TẤT CẢ model trả về bởi /v1/models — biết working set thực tế của key."""
    print(f"\n=== Ping tất cả {len(listed_ids)} model từ /v1/models ===")
    alive, dead = [], []
    for m in listed_ids:
        try:
            client.messages.create(model=m, max_tokens=8, messages=[{"role": "user", "content": "ping"}])
            print(f"  [SỐNG]   {m}")
            alive.append(m)
        except anthropic.AuthenticationError as e:
            print(f"  [401]    {m} -> {str(e)[:60]}")
            dead.append(m)
        except Exception as e:
            status = getattr(e, "status_code", "?")
            print(f"  [{status}]    {m} -> {str(e)[:80]}")
            dead.append(m)
    print(f"\nTổng kết: {len(alive)} sống / {len(dead)} không dùng được (với key này)")
    return alive


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", default=KEY, help="Genz API key (mặc định: key demo)")
    ap.add_argument("--mode", choices=["default", "max"], default="default")
    ap.add_argument("--ping", action="store_true", help="ping từng model (theo mode) để kiểm tra sống/chết")
    ap.add_argument("--all", action="store_true", help="ping TẤT CẢ model từ /v1/models — biết working set thực tế")
    args = ap.parse_args()

    print(f"Genz proxy: {BASE_URL}")
    print(f"Key: {args.key[:12]}...{args.key[-4:]}  (mode={args.mode})")

    client = build_client(args.key)
    listed = list_models(client)
    if args.all and listed:
        ping_all_listed(client, listed)
    if args.ping:
        ping_models(client, args.mode)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
