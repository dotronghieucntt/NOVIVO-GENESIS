# Đặc tả kỹ thuật: Hệ thống RAG & Phân tầng Bộ nhớ
> **Nguồn:** 2.txt | **Vị trí:** Hạ tầng — Lớp Truy xuất Tri thức

---

## 1. Vấn đề Cốt lõi

Khi Agent sinh kịch bản, nó cần biết **đồng thời** nhiều thứ:
- Luật viral (Bộ Luật Máu)
- Lore hiện tại của Vũ trụ đó (Sổ Sinh Tử)
- Style/tone đã được huấn luyện
- Metrics feedback gần nhất

Không thể nhét tất cả vào context window — quá dài, tốn token, AI bị loãng và hallucinate.

---

## 2. Giải pháp: RAG (Retrieval-Augmented Generation)

Thay vì nhét hết vào prompt, hệ thống **chỉ kéo ra những gì liên quan nhất** tại thời điểm cần:

```
Kịch bản cần sinh: "Tập 20 Vũ trụ Kiến"
        ↓
Vector Search tìm trong DB:
  → Top 3 rule liên quan nhất
  → Top 2 lore episode gần nhất
  → Top 2 training note về style Vũ trụ Kiến
        ↓
Nhét đúng những cục đó vào prompt → Sinh kịch bản
```

**Vector DB thực tế có thể dùng:** ChromaDB, Qdrant, Weaviate (đều chạy local được)

---

## 3. Phân tầng Bộ nhớ (3 Lớp)

| Lớp | Tên | Nội dung | Cách lưu |
|-----|-----|----------|----------|
| 🔥 Hot | Working Memory | Kịch bản đang làm, tập hiện tại | Trong context window (RAM) |
| 🌡️ Warm | Episodic Memory | 10 tập gần nhất của Vũ trụ đó | Vector DB, query nhanh |
| ❄️ Cold | Semantic Memory | Toàn bộ luật, lore, training | Vector DB + SQL, query khi cần |

---

## 4. Metadata Filtering — Tìm đúng, không tìm nhiều

Không search toàn bộ DB, mà **filter trước bằng tag** rồi mới vector search trong subset:

```python
results = vector_db.query(
    query_text="hook 3 giây cho vũ trụ côn trùng",
    filter={
        "universe": "kien",       # chỉ lấy data Vũ trụ Kiến
        "type": ["rule", "style", "lore"],
        "active": True
    },
    top_k=5  # chỉ lấy 5 chunk liên quan nhất
)
```

---

## 5. Hierarchical Summarization — Nén Lịch sử

Thay vì lưu nguyên 50 tập lore → **tự động tóm tắt định kỳ:**

```
Tập 1-10  →  "Summary khối 1" (500 tokens)
Tập 11-20 →  "Summary khối 2" (500 tokens)
Tập 21    →  Full detail (context hiện tại)
```

Khi sinh tập 22: kéo 2 summary + full tập 21 → đủ bối cảnh, không tốn context.

---

## 6. Luồng đầy đủ khi Agent sinh kịch bản

```
BƯỚC 1 — FILTER theo Universe tag
  "Hôm nay làm Vũ trụ Kiến tập 20"
  → Loại ngay data của Dọn nhà, Timelapse ra

BƯỚC 2 — VECTOR SEARCH trong subset đó
  → Kéo 3-5 rule viral liên quan nhất
  → Kéo summary lore tập 1-18
  → Kéo full lore tập 19 (tập liền trước)
  → Kéo 2-3 training note về style Vũ trụ Kiến
  → Kéo metrics tập 19 (tỷ lệ thoát, giây nào drop)

BƯỚC 3 — ASSEMBLE PROMPT
  System prompt ngắn gọn
  + Những cục vừa kéo về
  → Sinh kịch bản

BƯỚC 4 — SAU KHI SINH XONG
  → Lưu kịch bản mới vào DB
  → Gắn tag: universe=kien, episode=20, timestamp
  → Cập nhật state machine (Sổ Sinh Tử)
```

---

## 7. Tech Stack Đề xuất (Local-First)

| Vai trò | Tool | Lý do chọn |
|---------|------|------------|
| Vector DB | **Qdrant** | Chạy local, nhanh, filter metadata mạnh |
| Embedding | **nomic-embed** hoặc **mxbai-embed** | Chạy local qua Ollama, miễn phí |
| LLM sinh kịch bản | **Gemma local** (đã có Workstation 96GB) | Không tốn API cost |
| Metadata / State | **SQLite** hoặc **PostgreSQL** | Lưu trạng thái cứng từng Universe |
| Orchestration | **Python + LangChain** hoặc custom | Kiểm soát toàn bộ flow |

---

## 8. Liên kết Module

```
RAG / Memory Layer
    │
    ├── Đọc từ → Module 1: Quy tắc
    ├── Đọc từ → Module 2: Thư viện (Lore)
    ├── Đọc từ → Module 3: Dòng Thời Gian (State)
    ├── Đọc từ → Module 4: Xã hội Vạn vật
    ├── Đọc từ → Module 5: Công thức Viral
    └── Ghi vào → DB sau khi sinh kịch bản xong
```
