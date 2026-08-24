"""
Seed script -- tải và nhập tài liệu công khai từ https://www.udacert.vn/col.jsp?id=111
vào thư viện kiến thức (trực tiếp vào DB, không qua HTTP API).

Chạy: python seed_udacert_docs.py
Không cần backend đang chạy.
"""
import io
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

import urllib.request

# ─── Danh sách file công khai UDACERT ──────────────────────────────────────
FILES = [
    {
        "name": "UDA-RL-01.docx.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg56eFwgYo8ZO3Nw.pdf?f=UDA-RL-01.docx.pdf&v=1749111783",
        "category": "chinh_sach_phap_ly",
        "title": "UDA-RL-01 - Quy định pháp lý",
    },
    {
        "name": "UDA-RL-02.docx.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg7aeFwgYokILf_Ac.pdf?f=UDA-RL-02.docx.pdf&v=1749111789",
        "category": "chinh_sach_phap_ly",
        "title": "UDA-RL-02 - Quy định pháp lý",
    },
    {
        "name": "UDA-RL-03.docx.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg7KeFwgYozJnP9AU.pdf?f=UDA-RL-03.docx.pdf&v=1749111788",
        "category": "chinh_sach_phap_ly",
        "title": "UDA-RL-03 - Quy định pháp lý",
    },
    {
        "name": "UDA-GHG-08-F1_Certification_Mark.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg1OSNxwYooN3i9QY.pdf?f=UDA-GHG-08-F1_Certification_Mark.pdf&v=1759736404",
        "category": "khi_nha_kinh",
        "title": "UDA-GHG-08-F1 - Nhãn chứng nhận GHG",
    },
    {
        "name": "UDA-GHG-08.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg1OSNxwYoqNKXSQ.pdf?f=UDA-GHG-08.pdf&v=1759736404",
        "category": "khi_nha_kinh",
        "title": "UDA-GHG-08 - Quy trình kiểm soát GHG",
    },
    {
        "name": "UDA-GHG-04-Planning_Procedure.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgqYG7yQYoi5GXjQc.docx?f=UDA-GHG-04-Planning_Procedure.docx&v=1764671657",
        "category": "khi_nha_kinh",
        "title": "UDA-GHG-04 - Thủ tục lập kế hoạch GHG",
    },
    {
        "name": "UDA-ZC-01.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgoYG7yQYooKHkpAQ.docx?f=UDA-ZC-01.docx&v=1764671649",
        "category": "tai_lieu_cong_khai",
        "title": "UDA-ZC-01 - Tài liệu Zero Carbon",
    },
    {
        "name": "UDA-GHG-01-F2-Statement_of_V_V.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgnYG7yQYoz-LV9gY.docx?f=UDA-GHG-01-F2-Statement_of_V_V.docx&v=1764671645",
        "category": "khi_nha_kinh",
        "title": "UDA-GHG-01-F2 - Tuyên bố xác nhận & thẩm định",
    },
    {
        "name": "Verification_UDACERT_website.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgnYG7yQYoxo3e2wY.docx?f=Verification_UDACERT_website.docx&v=1764671645",
        "category": "tai_lieu_cong_khai",
        "title": "Verification UDACERT - Xác thực website",
    },
    {
        "name": "UDA-CX-14.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgmoG7yQYo3b7fFA.docx?f=UDA-CX-14.docx&v=1764671642",
        "category": "tai_lieu_cong_khai",
        "title": "UDA-CX-14 - Tài liệu khiếu nại & kháng cáo",
    },
]


def download_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def extract_pdf(data: bytes) -> str:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(data))
    texts = []
    for page in reader.pages:
        t = page.extract_text()
        if t:
            texts.append(t)
    return "\n".join(texts).strip()


def extract_docx(data: bytes) -> str:
    from docx import Document
    doc = Document(io.BytesIO(data))
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                paragraphs.append(row_text)
    return "\n".join(paragraphs).strip()


def main():
    from database import SessionLocal
    from models.content import KnowledgeDocument
    from services.rag_service import add_document

    db = SessionLocal()
    ok = 0
    skip = 0
    fail = 0

    try:
        for f in FILES:
            name = f["name"]
            print(f"\n→ {name}")

            # Check if already exists
            existing = db.query(KnowledgeDocument).filter(KnowledgeDocument.title == f["title"]).first()
            if existing:
                print(f"  ⏭ Đã tồn tại (ID {existing.id}), bỏ qua")
                skip += 1
                continue

            try:
                print(f"  Tải xuống...", end=" ", flush=True)
                data = download_bytes(f["url"])
                print(f"{len(data)//1024}KB")

                print(f"  Trích xuất text...", end=" ", flush=True)
                if name.endswith(".pdf"):
                    text = extract_pdf(data)
                elif name.endswith(".docx"):
                    text = extract_docx(data)
                else:
                    text = data.decode("utf-8", errors="ignore")

                if not text or len(text) < 20:
                    print("⚠ Không có text, dùng tên file")
                    text = f"Tài liệu: {f['title']}\nFile: {name}\nNguồn: udacert.vn/col.jsp?id=111"
                else:
                    print(f"{len(text)} ký tự")

                # Cap to 8000 chars
                if len(text) > 8000:
                    text = text[:8000] + "\n...[nội dung bị cắt bớt]"

                # Save to DB
                doc = KnowledgeDocument(
                    title=f["title"],
                    category=f["category"],
                    content=text,
                    source_id=1,
                    is_embedded=0,
                )
                db.add(doc)
                db.flush()

                # Embed to ChromaDB (best-effort)
                try:
                    add_document(
                        doc_id=str(doc.id),
                        content=text,
                        metadata={"title": f["title"], "category": f["category"], "source": "udacert.vn"},
                    )
                    doc.is_embedded = 1
                    print(f"  ✓ Đã thêm + embed ChromaDB (ID: {doc.id})")
                except Exception as e:
                    print(f"  ✓ Đã thêm vào DB (ID: {doc.id}) | ChromaDB: {e}")

                db.commit()
                ok += 1

            except Exception as e:
                db.rollback()
                print(f"  ✗ Lỗi: {e}")
                fail += 1

    finally:
        db.close()

    print(f"\n{'─'*40}")
    print(f"Kết quả: {ok} thêm mới | {skip} đã có | {fail} lỗi")
    print(f"Tổng tài liệu đã xử lý: {ok + skip + fail}/{len(FILES)}")


if __name__ == "__main__":
    main()

import io
import json
import urllib.request
import urllib.parse
import urllib.error
import tempfile
import os

BASE = "http://127.0.0.1:8001"

# ─── Danh sách file công khai UDACERT ──────────────────────────────────────
FILES = [
    {
        "name": "UDA-RL-01.docx.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg56eFwgYo8ZO3Nw.pdf?f=UDA-RL-01.docx.pdf&v=1749111783",
        "category": "chinh_sach_phap_ly",
        "title": "UDA-RL-01 - Quy định pháp lý",
    },
    {
        "name": "UDA-RL-02.docx.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg7aeFwgYokILf_Ac.pdf?f=UDA-RL-02.docx.pdf&v=1749111789",
        "category": "chinh_sach_phap_ly",
        "title": "UDA-RL-02 - Quy định pháp lý",
    },
    {
        "name": "UDA-RL-03.docx.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg7KeFwgYozJnP9AU.pdf?f=UDA-RL-03.docx.pdf&v=1749111788",
        "category": "chinh_sach_phap_ly",
        "title": "UDA-RL-03 - Quy định pháp lý",
    },
    {
        "name": "UDA-GHG-08-F1_Certification_Mark.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg1OSNxwYooN3i9QY.pdf?f=UDA-GHG-08-F1_Certification_Mark.pdf&v=1759736404",
        "category": "khí_nha_kinh",
        "title": "UDA-GHG-08-F1 - Nhãn chứng nhận GHG",
    },
    {
        "name": "UDA-GHG-08.pdf",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABA9GAAg1OSNxwYoqNKXSQ.pdf?f=UDA-GHG-08.pdf&v=1759736404",
        "category": "khí_nha_kinh",
        "title": "UDA-GHG-08 - Quy trình kiểm soát GHG",
    },
    {
        "name": "UDA-GHG-04-Planning_Procedure.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgqYG7yQYoi5GXjQc.docx?f=UDA-GHG-04-Planning_Procedure.docx&v=1764671657",
        "category": "khí_nha_kinh",
        "title": "UDA-GHG-04 - Thủ tục lập kế hoạch GHG",
    },
    {
        "name": "UDA-ZC-01.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgoYG7yQYooKHkpAQ.docx?f=UDA-ZC-01.docx&v=1764671649",
        "category": "tai_lieu_cong_khai",
        "title": "UDA-ZC-01 - Tài liệu Zero Carbon",
    },
    {
        "name": "UDA-GHG-01-F2-Statement_of_V_V.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgnYG7yQYoz-LV9gY.docx?f=UDA-GHG-01-F2-Statement_of_V_V.docx&v=1764671645",
        "category": "khí_nha_kinh",
        "title": "UDA-GHG-01-F2 - Tuyên bố xác nhận & thẩm định",
    },
    {
        "name": "Verification_UDACERT_website.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgnYG7yQYoxo3e2wY.docx?f=Verification_UDACERT_website.docx&v=1764671645",
        "category": "tai_lieu_cong_khai",
        "title": "Verification UDACERT - Xác thực website",
    },
    {
        "name": "UDA-CX-14.docx",
        "url": "https://download.s21i.co99.net/32275858/0/0/ABUIABBBGAAgmoG7yQYo3b7fFA.docx?f=UDA-CX-14.docx&v=1764671642",
        "category": "tai_lieu_cong_khai",
        "title": "UDA-CX-14 - Tài liệu khiếu nại & kháng cáo",
    },
]


# ─── Helpers ────────────────────────────────────────────────────────────────

def download_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def extract_pdf(data: bytes) -> str:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(data))
    texts = []
    for page in reader.pages:
        t = page.extract_text()
        if t:
            texts.append(t)
    return "\n".join(texts).strip()


def extract_docx(data: bytes) -> str:
    from docx import Document
    doc = Document(io.BytesIO(data))
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    # Also grab tables
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                paragraphs.append(row_text)
    return "\n".join(paragraphs).strip()


def get_token() -> str:
    data = urllib.parse.urlencode({"username": "admin", "password": "Admin@123"}).encode()
    req = urllib.request.Request(
        f"{BASE}/api/auth/token",
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())["access_token"]


def add_doc(token: str, title: str, category: str, content: str) -> dict:
    payload = json.dumps({"title": title, "category": category, "content": content}).encode()
    req = urllib.request.Request(
        f"{BASE}/api/admin/knowledge",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        if e.code == 400:
            return {"skipped": True, "reason": body[:120]}
        raise


# ─── Main ────────────────────────────────────────────────────────────────────

def main():
    print("Đăng nhập...")
    try:
        token = get_token()
        print("  ✓ Token OK")
    except Exception as e:
        print(f"  ✗ Không đăng nhập được: {e}")
        print("  Hãy đảm bảo backend đang chạy trên http://127.0.0.1:8001")
        return

    ok = 0
    skip = 0
    fail = 0

    for f in FILES:
        name = f["name"]
        print(f"\n→ {name}")
        try:
            # Download
            print(f"  Tải xuống...", end=" ", flush=True)
            data = download_bytes(f["url"])
            print(f"{len(data)//1024}KB")

            # Extract text
            print(f"  Trích xuất text...", end=" ", flush=True)
            if name.endswith(".pdf"):
                text = extract_pdf(data)
            elif name.endswith(".docx"):
                text = extract_docx(data)
            else:
                text = data.decode("utf-8", errors="ignore")

            if not text or len(text) < 20:
                print(f"⚠ Không trích xuất được text (có thể là ảnh/scan). Dùng tên file làm nội dung.")
                text = f"Tài liệu: {f['title']}\nFile: {name}\nNguồn: udacert.vn/col.jsp?id=111"
            else:
                print(f"{len(text)} ký tự")

            # Cap to 8000 chars to avoid token limits
            if len(text) > 8000:
                text = text[:8000] + "\n...[nội dung bị cắt bớt]"

            # Seed
            result = add_doc(token, f["title"], f["category"], text)
            if result.get("skipped"):
                print(f"  ⏭ Đã tồn tại, bỏ qua")
                skip += 1
            else:
                print(f"  ✓ Đã thêm vào thư viện (ID: {result.get('id', '?')})")
                ok += 1

        except Exception as e:
            print(f"  ✗ Lỗi: {e}")
            fail += 1

    print(f"\n{'─'*40}")
    print(f"Kết quả: {ok} thêm mới | {skip} đã có | {fail} lỗi")
    print(f"Tổng tài liệu đã xử lý: {ok + skip + fail}/{len(FILES)}")


if __name__ == "__main__":
    main()
