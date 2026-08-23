# Đặc tả kỹ thuật: Kiến trúc Review Tự động (3-Tier LLM)
> **Nguồn:** 40.txt | **Vị trí:** Hạ tầng — DevOps Tự động hóa

---

## 1. Kiến trúc Tổng thể: Phân cấp LLM

```
VÒNG LẶP LIÊN TỤC:

  Worker LLM nhỏ (Claude Haiku)
  → Đọc từng file code / log / metric
  → Rẻ / nhanh / chạy 24/7
  → Lưu đề xuất thô vào DB

            ↓ (sau 1 chu trình)

  Aggregator (Claude Sonnet)
  → Gộp tất cả đề xuất thô
  → Tìm pattern / nhóm vấn đề
  → Loại bỏ trùng lặp

            ↓

  Judge LLM (Claude Opus)
  → Nhận bản tổng hợp
  → Phân tích sâu / kết luận
  → Ưu tiên hoá vấn đề
  → Gửi thông báo cho Founder

            ↓

  Founder nhận thông báo
  → Phê duyệt / từ chối
  → Xong — không cần làm gì thêm
```

---

## 2. Chi tiết Từng Tầng

### Tầng 1 — WORKER LLM (Haiku — Chạy liên tục)

```python
queue = [
    all_code_files,    # toàn bộ file .py
    all_log_files,     # log hệ thống
    all_metrics,       # monitoring data
    all_prompts,       # prompt templates
    all_schemas        # DB schema
]

for item in queue:
    response = claude_haiku(
        system="""
            Mày là code reviewer.
            Đọc đoạn này và chỉ ra:
            1. Rủi ro cụ thể (nếu có)
            2. Đề xuất cải thiện (nếu có)
            3. Mức độ: critical / warning / info
            Chỉ xuất JSON. Không giải thích dài.
        """,
        user=f"Đây là {item.type}:\n{item.content}"
    )
    save_to_db({
        "source": item.path,
        "type": item.type,
        "findings": response,
        "timestamp": now(),
        "cycle": current_cycle
    })
    sleep(0.5)  # tránh rate limit
```

### Tầng 2 — AGGREGATOR (Sonnet — Sau mỗi chu trình)

```python
def aggregate_cycle(cycle_id):
    raw_findings = db.query(
        "SELECT * FROM findings WHERE cycle = ?",
        cycle_id
    )
    summary = claude_sonnet(
        system="""
            Mày nhận được danh sách findings từ review toàn bộ hệ thống.
            Nhiệm vụ:
            1. Gộp các findings trùng lặp
            2. Nhóm theo chủ đề
            3. Tìm pattern — vấn đề nào xuất hiện ở nhiều chỗ
            4. Tạo bản tổng hợp ngắn gọn cho Judge LLM đọc
            Chỉ xuất JSON.
        """,
        user=format_findings(raw_findings)
    )
    return summary
```

### Tầng 3 — JUDGE LLM (Opus — Kết luận cuối)

```python
def judge_and_notify(summary):
    verdict = claude_opus(
        system="""
            Mày là senior architect review hệ thống AI production.
            Nhiệm vụ:
            1. Đánh giá mức độ nghiêm trọng thực sự
               (không phải mọi warning đều quan trọng)
            2. Ưu tiên hoá — cái nào làm trước
            3. Ước tính effort sửa
            4. Kết luận rõ ràng — không mơ hồ
            5. Chỉ escalate những gì thực sự cần Founder
            Xuất JSON với format chuẩn.
        """,
        user=summary
    )
    notify_founder(verdict)
```

---

## 3. Telegram Notification Mẫu

```
┌─────────────────────────────────────┐
│  🤖 NOVIVO GENESIS SYSTEM REVIEW            │
│  Chu trình #47 — 14/01/2025 03:00  │
├─────────────────────────────────────┤
│  🔴 CRITICAL (1):                   │
│  RAG query không có timeout         │
│  → Nếu Qdrant chậm, pipeline       │
│    bị block vô thời hạn            │
│  Effort sửa: 30 phút               │
│  [ XEM CHI TIẾT ] [ PHÊ DUYỆT ]   │
│                                     │
│  🟡 WARNING (3):                    │
│  → Token cost tăng 23% vs tuần tr. │
│  → 2 hàm duplicate logic           │
│  → Log file chưa có rotation       │
│  [ XEM CHI TIẾT ]                  │
│                                     │
│  🟢 INFO (8):                       │
│  Các cải tiến nhỏ không urgent     │
│  [ XEM KHI RẢNH ]                  │
│                                     │
│  Chu trình tiếp theo: 6 tiếng nữa  │
└─────────────────────────────────────┘
```

---

## 4. Lịch Chạy

| Agent | Tần suất | Thời gian |
|---|---|---|
| Worker (Haiku) | Liên tục | 2-6 tiếng / chu trình (tùy codebase size) |
| Aggregator (Sonnet) | Sau mỗi chu trình | ~5-10 phút |
| Judge (Opus) | Sau Aggregator | ~2-3 phút |
| Thông báo Founder | 6-8 tiếng/lần | Ngay lập tức nếu có Critical |

---

## 5. Tối ưu Chi phí

| Model | Vai trò | Giá | Tần suất |
|---|---|---|---|
| Haiku | Worker đọc liên tục | $0.25/1M token | Chạy nhiều nhất |
| Sonnet | Aggregator | $3/1M token | 1 lần/chu trình |
| Opus | Judge | $15/1M token | 3-4 lần/ngày |
| **Tổng** | | **~$2-5/ngày** | Hoàn toàn xứng đáng |

---

## 6. Vòng Lặp Tự học

```
Founder phê duyệt đề xuất:
  → Lưu: "Vấn đề X → Giải pháp Y → Kết quả Z"
  → Worker học: phát hiện vấn đề tương tự nhanh hơn

Founder từ chối đề xuất:
  → Lưu: "Đề xuất X không phù hợp vì..."
  → Worker học: không đề xuất thứ này trong context tương tự

→ Sau 3-6 tháng: tỷ lệ false alarm giảm dần
  Chỉ escalate những gì thực sự quan trọng
```

---

## 7. Tech Stack

```
Worker scheduling: APScheduler (Python)
Queue management:  Redis
Findings storage:  PostgreSQL
Code reading:      gitpython + watchdog
Log reading:       Python logging + file watcher
Metrics:           Prometheus + custom collectors
Notification:      Telegram Bot API
LLM calls:         Anthropic SDK Python

→ Tất cả chạy trong Docker container riêng biệt
→ Độc lập hoàn toàn với pipeline chính
→ Không ảnh hưởng production nếu bị lỗi
```
