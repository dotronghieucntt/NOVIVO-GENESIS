# Đặc tả kỹ thuật: Đơn giản hóa API & Prompt Engineering
> **Nguồn:** 35.txt | **Vị trí:** Hạ tầng — Lớp Tối ưu hóa Prompt

---

## 1. Vấn đề Cốt lõi

```
Mày vừa thiết kế 24 module
Mỗi module có hàng trăm data points
Tổng cộng hàng nghìn thông tin

Nhưng Claude API:
  → Không có bộ nhớ
  → Mỗi lần gọi là bắt đầu lại từ đầu
  → Context window có giới hạn
  → Nhét hết vào = loạn / chậm / tốn tiền / kết quả tệ

Kết quả nếu không giải quyết:
  Hệ thống phức tạp nhất thế giới
  Nhưng AI đọc không hiểu
  Output ra vẫn tệ
```

---

## 2. Sự thật về Cách AI Hoạt động Hiệu quả nhất

```
AI không cần biết TẤT CẢ
AI chỉ cần biết ĐÚNG THỨ vào ĐÚNG LÚC

Giống như:
  Bác sĩ giỏi không nhớ hết y văn
  Nhưng biết tra đúng thứ khi cần

  Đầu bếp giỏi không nhớ hết công thức
  Nhưng biết lấy đúng nguyên liệu khi nấu
```

---

## 3. Nguyên tắc Vàng: Không Hơn 3

```
24 module phức tạp bên trong
→ Chỉ 3 thứ được đưa vào prompt mỗi lần

1. CONTEXT — Bối cảnh tối thiểu cần thiết
   "Universe X, tập 47, giai đoạn Trỗi Dậy"
   → Chỉ vài dòng

2. MEMORY — Ký ức liên quan nhất
   RAG kéo về đúng 3-5 chunk liên quan
   → Không hơn không kém

3. TASK — Nhiệm vụ cụ thể hôm nay
   "Sinh kịch bản có drama nội bộ"
   → 1 câu rõ ràng
```

---

## 4. Ba Tầng Xử lý Trước khi Gọi API

### Tầng 1 — Nén dữ liệu

```python
# Ví dụ thực tế: Nén Module Xã hội học
def compress_module(module, task):
    all_entries = db.query("SELECT * FROM xa_hoi_hoc")
    
    # Chỉ lấy entries liên quan đến task
    relevant = vector_search(
        query=task,
        collection="xa_hoi_hoc",
        top_k=3
    )
    return relevant  # 997 entries còn lại không tồn tại trong prompt này
```

### Tầng 2 — Tiền xử lý ngoài AI

```python
def prepare_prompt(universe_id, tap_so, task):
    # Python làm tất cả việc nặng TRƯỚC khi gọi API
    universe_state = get_universe_state(universe_id)
    relevant_lore = rag_query(universe_id, task, top_k=3)
    relevant_rules = get_active_rules(universe_id)
    failure_patterns = get_failure_patterns(task, top_k=2)
    
    # Kiểm tra context window
    total_tokens = estimate_tokens([
        universe_state, relevant_lore, 
        relevant_rules, failure_patterns
    ])
    
    if total_tokens > 8000:
        # Cắt bớt, ưu tiên theo độ liên quan
        compress_further()
    
    # Chỉ khi mọi thứ sẵn sàng mới gọi Claude API
    return claude_api(build_prompt(...))
```

### Tầng 3 — Prompt Ngắn như có thể

```
Không phải prompt dài = prompt tốt

Prompt tốt:
┌────────────────────────────────┐
│ Universe: Vũ trụ Kiến         │
│ Tập: 47                        │
│ Giai đoạn: Trỗi Dậy (60%)    │
│                                │
│ Lore liên quan:               │
│ [RAG kéo đúng 3 đoạn]        │
│                                │
│ Quy tắc áp dụng:             │
│ [2-3 rule liên quan nhất]     │
│                                │
│ Tránh (Failure patterns):     │
│ [1-2 pattern đã thất bại]    │
│                                │
│ Nhiệm vụ:                     │
│ Sinh kịch bản drama nội bộ   │
│ 60-70 giây                    │
└────────────────────────────────┘
Tổng: ~300 tokens — nhanh, rẻ, hiệu quả
```

---

## 5. Chiến lược Tái sử dụng (Caching)

```python
# Nếu context giống nhau trong 30 phút — cache lại
cache_key = f"{universe_id}_{tap_so}_{task_type}"
cached = redis.get(cache_key)

if cached:
    return cached  # Không tốn API call
else:
    result = call_claude_api(...)
    redis.setex(cache_key, 1800, result)  # Cache 30 phút
    return result
```

---

## 6. Kết quả Tối ưu hóa

| Chỉ số | Trước tối ưu | Sau tối ưu |
|---|---|---|
| Token trung bình/call | ~15,000 | ~800 |
| Thời gian response | 12-15 giây | 2-3 giây |
| Chi phí/ngày | ~$8 | ~$0.28 |
| Chất lượng output | 6/10 (AI bị loạn) | 9/10 (AI focus) |

---

## 7. Liên kết Module

```
Đơn giản hóa API & Prompt Engineering
  ← nhận từ   RAG (chunk đã được filter)
  ← nhận từ   Failure Library (negative constraints ngắn gọn)
  ← nhận từ   Knowledge Graph (state hiện tại của Universe)
  → cung cấp  Assembled prompt cho Claude API
  → report về  Observability Layer (token cost, response time)
```
